// SVELTE
import { error } from '@sveltejs/kit'
// VALIDATION
import { z } from 'zod'
// API
import { guardedQuery, guardedCommand } from './server/guarded'
import {
  authorizeProjectReadForProbe,
  authorizeProjectUpdateForSubmission,
} from './services/authz'
// DOMAIN
import { profile, appearance, role } from '../people/model'
// TYPES
import type { GuardedBaseContext } from './guarded.types'
import type { Role } from '../people/model'

// TOC • management scope • directory • profile and appearance writes
const id = z.string().min(1).max(160)
const meta = z.object({ isAdminRequest: z.literal(true) })
const scope = z.object({ projectId: id, meta })
const version = z.int().nonnegative()

/** Resolve projects using the same server-side permission as event management.
 * @param ctx Guarded identity
 * @returns Authorized projects only
 */
async function access(ctx: GuardedBaseContext, projectId?: string) {
  const { user, userRoles } = ctx
  if (user.isAnonymous || !ctx.isAdminRequest) error(403, 'Admin access required')
  const db = ctx.event.locals.platform?.env.DB
  if (!db) error(503, 'Database unavailable')
  const rows = await db
    .prepare(
      `SELECT p.id,p.code,p.organisationId,o.hubId,p.isPublished,p.isArchived FROM project p JOIN organisation o ON o.id=p.organisationId WHERE NOT p.isArchived AND NOT o.isArchived ORDER BY p.code`,
    )
    .all<{
      id: string
      code: string
      organisationId: string
      hubId: string | null
      isPublished: number
      isArchived: number
    }>()
  const projects = rows.results
    .filter(row => {
      const probe = {
        ...row,
        isPublished: !!row.isPublished,
        isArchived: !!row.isArchived,
      }
      return (
        authorizeProjectReadForProbe({ user, userRoles, probe }).allowed &&
        authorizeProjectUpdateForSubmission({
          user,
          userRoles,
          resource: probe,
          submittedData: { settings: true },
        }).allowed
      )
    })
    .map(({ id, code }) => ({ id, code }))
  if (projectId && !projects.some(p => p.id === projectId))
    error(403, 'Project management required')
  return { db, projects }
}

/** List manageable projects.
 * @param input Admin context
 * @returns IDs and project codes
 */
export const peopleProjects = guardedQuery(
  z.object({ meta }),
  async (_, ctx) => (await access(ctx)).projects,
)

// A programme assignment applies to all its readings, never to other events at the same stop.
const destinations = `SELECT DISTINCT e.id edition,f.id featureId, i.title, e.start FROM event e
 JOIN (SELECT eventId,featureId FROM eventFeature UNION SELECT s.programmeId,j.value FROM eventSchedule s,json_each(s.content,'$.featureIds') j) ef ON ef.eventId=e.id
 JOIN feature f ON f.id=ef.featureId AND f.projectId=e.projectId
 JOIN featureI18n i ON i.featureId=f.id AND i.locale='en'
 WHERE e.projectId=?1 AND e.parentId IS NULL AND NOT f.isArchived AND e.status!='cancelled'
 UNION SELECT 'layer-'||l.id,f.id,i.title,li.name FROM layer l JOIN feature f ON f.layerId=l.id AND f.projectId=l.projectId
 JOIN featureI18n i ON i.featureId=f.id AND i.locale='en' JOIN layerI18n li ON li.layerId=l.id AND li.locale='en'
 WHERE l.projectId=?1 AND NOT l.isArchived AND NOT f.isArchived AND EXISTS(SELECT 1 FROM personAppearance a WHERE a.edition='layer-'||l.id AND a.projectId=l.projectId)`

/** Load private directory data and event roles for authorized project managers.
 * @param input Project scope
 * @returns Profiles and assignments
 */
export const directory = guardedQuery(scope, async ({ projectId }, ctx) => {
  const { db } = await access(ctx, projectId)
  const people = await db
    .prepare('SELECT id,profile,version FROM person WHERE projectId=? ORDER BY id')
    .bind(projectId)
    .all<{ id: string; profile: string; version: number }>()
  const credits = await db
    .prepare(
      'SELECT edition,featureId,role,personId,version,overrides FROM personAppearance WHERE projectId=?',
    )
    .bind(projectId)
    .all<{
      edition: string
      featureId: string
      role: Role
      personId: string | null
      version: number
      overrides: string
    }>()
  const stops = await db
    .prepare(destinations + ' ORDER BY 4 DESC,3')
    .bind(projectId)
    .all<{ edition: string; featureId: string; title: string; start: string }>()
  return {
    people: people.results.map(p => ({
      ...p,
      profile: profile.parse(JSON.parse(p.profile)),
    })),
    credits: credits.results.map(c => ({
      ...c,
      overrides: appearance.parse(JSON.parse(c.overrides)),
    })),
    stops: stops.results,
  }
})

/** Create or edit a profile using optimistic concurrency.
 * @param input Validated profile and expected version
 * @returns Stable Person identity
 */
export const savePerson = guardedCommand(
  scope.extend({ id: id.optional(), version, profile }),
  async (input, ctx) => {
    const { db } = await access(ctx, input.projectId)
    const key = input.id ?? crypto.randomUUID()
    const data = JSON.stringify(input.profile)
    if (data.length > 60000) error(400, 'Profile too large')
    const result = input.id
      ? await db
          .prepare(
            'UPDATE person SET profile=?,actorId=?,version=version+1 WHERE id=? AND projectId=? AND version=?',
          )
          .bind(data, ctx.userId, key, input.projectId, input.version)
          .run()
      : await db
          .prepare('INSERT INTO person VALUES(?,?,1,?,?)')
          .bind(key, input.projectId, data, ctx.userId)
          .run()
    if (!result.meta.changes) error(409, 'Profile changed. Reload before saving.')
    return key
  },
)

/** Save or withdraw a credit only on a verified event member in this project.
 * @param input Event stop, role, profile and override settings
 * @returns True after the guarded write
 */
export const saveAppearance = guardedCommand(
  scope.extend({
    edition: id,
    featureId: id,
    role,
    personId: id.nullable(),
    version,
    overrides: appearance,
  }),
  async (input, ctx) => {
    const { db } = await access(ctx, input.projectId)
    const data = JSON.stringify(input.overrides)
    if (data.length > 60000) error(400, 'Credit too large')
    const result = await db
      .prepare(`INSERT INTO personAppearance(projectId,edition,featureId,role,personId,version,overrides,actorId)
 SELECT ?1,?2,?3,?4,?5,1,?6,?7 WHERE EXISTS(SELECT 1 FROM (${destinations}) WHERE edition=?2 AND featureId=?3)
 AND (?5 IS NULL OR EXISTS(SELECT 1 FROM person WHERE projectId=?1 AND id=?5))
 AND coalesce((SELECT version FROM personAppearance WHERE projectId=?1 AND edition=?2 AND featureId=?3 AND role=?4),0)=?8
 ON CONFLICT(edition,featureId,role) DO UPDATE SET personId=excluded.personId,version=personAppearance.version+1,
 overrides=excluded.overrides,actorId=excluded.actorId WHERE personAppearance.projectId=?1 AND personAppearance.version=?8`)
      .bind(
        input.projectId,
        input.edition,
        input.featureId,
        input.role,
        input.personId,
        data,
        ctx.userId,
        input.version,
      )
      .run()
    if (!result.meta.changes)
      error(409, 'Role unavailable or changed. Reload before saving.')
    return true
  },
)
