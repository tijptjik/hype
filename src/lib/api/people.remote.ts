// SVELTE
import { error } from '@sveltejs/kit'
// VALIDATION
import { z } from 'zod'
// API
import { guardedQuery, guardedCommand } from './server/guarded'
import {
  canAccessAdminPanel,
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
  if (
    user.isAnonymous ||
    !ctx.isAdminRequest ||
    !canAccessAdminPanel({ superAdmin: user.superAdmin, userRoles })
  )
    error(403, 'Admin access required')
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
 JOIN (SELECT coalesce(c.parentId,c.id) eventId,x.featureId FROM eventFeature x JOIN event c ON c.id=x.eventId WHERE c.projectId=?1 AND c.status!='cancelled' UNION SELECT s.programmeId,j.value FROM eventSchedule s,json_each(s.content,'$.featureIds') j) ef ON ef.eventId=e.id
 JOIN feature f ON f.id=ef.featureId AND f.projectId=e.projectId
 JOIN featureI18n i ON i.featureId=f.id AND i.locale='en'
 WHERE e.projectId=?1 AND e.parentId IS NULL AND NOT f.isArchived AND e.status!='cancelled'
 UNION SELECT 'layer-'||l.id,f.id,i.title,li.name FROM layer l JOIN feature f ON f.layerId=l.id AND f.projectId=l.projectId
 JOIN featureI18n i ON i.featureId=f.id AND i.locale='en' JOIN layerI18n li ON li.layerId=l.id AND li.locale='en'
 WHERE l.projectId=?1 AND NOT l.isArchived AND NOT f.isArchived AND EXISTS(SELECT 1 FROM personAppearance a WHERE a.edition='layer-'||l.id AND a.projectId=l.projectId)`

// Only approved gallery entries and private portraits belonging to this managed project are selectable.
const gallery = `SELECT DISTINCT pin.imageRevisionId id,i.title FROM feature f
 JOIN layer l ON l.id=f.layerId AND l.projectId=f.projectId
 JOIN featureI18n i ON i.featureId=f.id AND i.locale='en'
 JOIN featureRevision r ON r.id=f.currentRevisionId AND r.featureId=f.id
 JOIN featureRevisionImage pin ON pin.featureRevisionId=r.id
 JOIN featureImage fi ON fi.featureId=f.id AND fi.imageId=pin.imageId AND fi.isPublished
 JOIN image im ON im.id=fi.imageId AND NOT im.isArchived
 JOIN imageRevision ir ON ir.id=pin.imageRevisionId AND ir.imageId=im.id
 JOIN json_each(r.content,'$.gallery.entries') j ON j.key=im.id
 WHERE f.projectId=?1 AND f.isPublished AND NOT f.isDraft AND NOT f.isArchived AND l.isPublished AND NOT l.isArchived
 AND json_extract(j.value,'$.imageRevisionId')=ir.id AND json_extract(j.value,'$.isPublished')=1
 UNION SELECT pi.imageRevisionId,json_extract(p.profile,'$.name.en') FROM personImage pi
 JOIN person p ON p.id=pi.personId AND p.projectId=pi.projectId
 JOIN imageRevision ir ON ir.id=pi.imageRevisionId JOIN image im ON im.id=ir.imageId AND NOT im.isArchived
 WHERE pi.projectId=?1`

const ids = z.array(id)
/** List people once across manageable projects. Narrow a project by matching appearances.
 * @param input Active shared organisation, project and layer selections
 * @returns Authorized profiles and matching roles, including unassigned profiles at project level
 */
export const peopleIndex = guardedQuery(
  z.object({ meta, prisms: z.object({ organisation: ids, project: ids, layer: ids }) }),
  async ({ prisms }, ctx) => {
    const { db, projects } = await access(ctx)
    // Selecting a child narrows its parent without excluding selected siblings in other organisations.
    const rows = await db
      .prepare(`WITH
    allowed AS (SELECT value id FROM json_each(?1)),
    selected AS (SELECT value id FROM json_each(?2)),
    layers AS (SELECT id,projectId FROM layer WHERE id IN(SELECT value FROM json_each(?3)) AND NOT isArchived),
    narrowed AS (SELECT projectId id FROM layers UNION SELECT id FROM selected),
    scope AS (SELECT p.id,p.id IN(SELECT projectId FROM layers) narrow
      FROM project p JOIN allowed USING(id)
      WHERE ?5 OR p.id IN narrowed OR (p.organisationId IN(SELECT value FROM json_each(?4))
      AND NOT EXISTS(SELECT 1 FROM project sibling WHERE sibling.organisationId=p.organisationId AND sibling.id IN narrowed))),
    roles AS (SELECT DISTINCT a.personId,a.role FROM personAppearance a JOIN scope s ON s.id=a.projectId
      JOIN feature f ON f.id=a.featureId AND f.projectId=a.projectId
      WHERE NOT s.narrow OR f.layerId IN(SELECT id FROM layers))
    SELECT p.id,p.projectId,p.version,p.profile,c.code,
    (SELECT json_group_array(role) FROM roles WHERE personId=p.id) roles
    FROM person p JOIN scope s ON s.id=p.projectId LEFT JOIN personCode c ON c.personId=p.id
    WHERE NOT s.narrow OR EXISTS(SELECT 1 FROM roles WHERE personId=p.id)`)
      .bind(
        JSON.stringify(projects.map(p => p.id)),
        JSON.stringify(prisms.project),
        JSON.stringify(prisms.layer),
        JSON.stringify(prisms.organisation),
        Number(!Object.values(prisms).some(values => values.length)),
      )
      .all<{
        id: string
        projectId: string
        code: string | null
        version: number
        profile: string
        roles: string
      }>()
    const portraits = rows.results.map(row => profile.parse(JSON.parse(row.profile)))
    const approved = new Set<string>()
    if (portraits.some(p => p.portrait)) {
      const pins = await db
        .prepare(
          'SELECT id FROM (' +
            gallery
              .replace(
                'f.projectId=?1',
                'f.projectId IN (SELECT value FROM json_each(?1))',
              )
              .replace(
                'pi.projectId=?1',
                'pi.projectId IN (SELECT value FROM json_each(?1))',
              ) +
            ') WHERE id IN (SELECT value FROM json_each(?2))',
        )
        .bind(
          JSON.stringify(projects.map(p => p.id)),
          JSON.stringify(portraits.map(p => p.portrait)),
        )
        .all<{ id: string }>()
      for (const pin of pins.results) approved.add(pin.id)
    }
    return rows.results.map((row, index) => ({
      ...row,
      roles: z.array(role).parse(JSON.parse(row.roles)),
      profile: portraits[index],
      approved: approved.has(portraits[index].portrait),
    }))
  },
)

/** Reject media from other projects or withdrawn gallery entries.
 * @param db Authorized database
 * @param projectId Managed project
 * @param images Requested revisions
 * @returns Nothing after checking the selection
 */
async function checkImages(
  db: Awaited<ReturnType<typeof access>>['db'],
  projectId: string,
  images: string[],
): Promise<void> {
  const ids = [...new Set(images.filter(Boolean))]
  if (!ids.length) return
  const count = await db
    .prepare(
      `SELECT count(DISTINCT id) n FROM (${gallery}) WHERE id IN(SELECT value FROM json_each(?2))`,
    )
    .bind(projectId, JSON.stringify(ids))
    .first<number>('n')
  if (count !== ids.length) error(400, 'Choose available project images')
}

/** Load private directory data and event roles for authorized project managers.
 * @param input Project scope
 * @returns Profiles and assignments
 */
export const directory = guardedQuery(scope, async ({ projectId }, ctx) => {
  const { db } = await access(ctx, projectId)
  const images = await db
    .prepare(gallery)
    .bind(projectId)
    .all<{ id: string; title: string }>()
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
    images: [...new Map(images.results.map(image => [image.id, image])).values()],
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
    await checkImages(db, input.projectId, [
      ...input.profile.images,
      input.profile.portrait,
    ])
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
    await checkImages(db, input.projectId, [input.overrides.portrait ?? ''])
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
