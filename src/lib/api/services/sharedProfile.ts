// SVELTE
import { error } from '@sveltejs/kit'
// DRIZZLE
import { sql } from 'drizzle-orm'
import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'
// SERVICES
import { executeRevisionBatch } from '#lib/db/services/revisionBatch.js'
import { preparePersonImages } from '#lib/db/services/appearancePortrait.js'
import { reviewText } from './appearanceReview'
import { grantedPortrait, type access } from './peopleAccess'
// DOMAIN
import { canEditPerson } from '#lib/people/policy.js'
import { profile, type Profile } from '#lib/people/model.js'
// TYPES
import type { GuardedBaseContext } from '../guarded.types'

const personTable = sqliteTable('person', {
  id: text().primaryKey(),
  projectId: text().notNull(),
  actorId: text().notNull(),
  version: integer().notNull(),
  profile: text().notNull(),
})

/** Commit authorized shared values, portrait ownership and attributed history as one batch.
 * @param ctx Guarded actor. @param scope Server-resolved project and custody authority. @param input Validated values and revision.
 * @returns Saved identity. @remarks Only creation accepts a contributing project. Updates follow stored custody.
 */
export async function writeSharedProfile(
  ctx: GuardedBaseContext,
  scope: Awaited<ReturnType<typeof access>>,
  input: {
    id?: string
    version: number
    projectId?: string
    profile: Profile
    upload?: string
  },
): Promise<string> {
  const { db, projects, actor } = scope
  const key = input.id ?? crypto.randomUUID()
  // Neither the requesting project nor a submitted organisation can reassign custody.
  const prior = input.id
    ? await db
        .prepare(`SELECT p.profile,p.projectId,c.organisationId,c.openEdit,${grantedPortrait} granted
          FROM person p JOIN personPolicy c ON c.personId=p.id WHERE p.id=? AND p.version=?`)
        .bind(key, input.version)
        .first<{
          profile: string
          projectId: string
          organisationId: string
          openEdit: number
          granted: number
        }>()
    : null
  if (input.id && !prior) error(409, 'Profile changed. Reload before saving.')
  const projectId = prior?.projectId ?? input.projectId
  const origin = projects.find(p => p.id === projectId)
  if (!projectId || (!prior && !origin)) error(403, 'Contributing project required')
  const previous = prior ? profile.parse(JSON.parse(prior.profile)) : undefined
  if (prior && (!canEditPerson(actor, prior) || (!previous?.published && !origin)))
    error(403, 'Profile editing is restricted')
  // The editor only accepts fresh uploads or the current portrait. It never grants
  // a project gallery revision, private attachment or email through a submitted ID.
  if (input.profile.portrait && input.profile.portrait !== previous?.portrait)
    error(400, 'Upload a new portrait')
  if (previous && !origin && !prior?.granted && !input.upload)
    input.profile.portrait = previous.portrait
  input.profile.images = previous?.images ?? []
  // Private email is absent from the editor. Preserve the version-checked value.
  input.profile.email = previous?.email ?? ''
  // Never change existing privacy flags through a content edit.
  input.profile.published = previous?.published ?? true
  await reviewText(
    input.profile,
    input.profile,
    previous,
    ctx.userId,
    ctx.event.locals.platform?.env.AUTH_SECRET,
  )
  const owner = {
    personId: key,
    overrides: { ...input.profile, upload: input.upload },
  }
  const images = await preparePersonImages(
    ctx.db,
    ctx.event.locals.platform,
    [owner],
    projectId,
    ctx.userId,
    'Shared profile',
  )
  input.profile.portrait = owner.overrides.portrait
  const data = JSON.stringify(input.profile)
  if (data.length > 120000) error(400, 'Profile too large')
  const fields = {
    profile: data,
    actorId: ctx.userId,
    version: input.id ? input.version + 1 : 1,
  }
  // Recheck live policy in the write transaction, including a lock applied during upload.
  const privileged =
    actor.platform || (prior && actor.custodians.has(prior.organisationId))
  const guard = prior
    ? sql`EXISTS(SELECT 1 FROM person p JOIN personPolicy c ON c.personId=p.id
        WHERE p.id=${key} AND p.projectId=${projectId} AND p.version=${input.version}
        AND c.organisationId=${prior.organisationId}
        AND (${Number(privileged)}=1 OR c.openEdit=1))`
    : sql`NOT EXISTS(SELECT 1 FROM person WHERE id=${key})
        AND EXISTS(SELECT 1 FROM project WHERE id=${projectId}
          AND organisationId=${origin!.organisationId} AND NOT isArchived)`
  // Create the parent before image ownership and roll back every reference on conflicts.
  const write = input.id
    ? ctx.db
        .update(personTable)
        .set(fields)
        .where(sql`id=${key} AND projectId=${projectId}`)
    : ctx.db.insert(personTable).values({ ...fields, id: key, projectId })
  if (!(await executeRevisionBatch(ctx.db, guard, [write, ...images])))
    error(409, 'Profile changed. Reload before saving.')
  return key
}
