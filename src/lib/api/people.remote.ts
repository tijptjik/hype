// SVELTE
import { error } from '@sveltejs/kit'
// VALIDATION
import { z } from 'zod'
// SERVICES
import { writeSharedProfile } from './services/sharedProfile'
// API
import { guardedQuery, guardedCommand } from './server/guarded'
import {
  access,
  checkImages,
  managedGallery,
  grantedPortrait,
} from './services/peopleAccess'
// DOMAIN
import { canEditPerson } from '#lib/people/policy.js'
import { profile, appearance, role, fieldKey, members } from '../people/model'

// TOC • management scope • directory • profile and appearance writes
const id = z.string().min(1).max(160)
const meta = z.object({ isAdminRequest: z.literal(true) })
const scope = z.object({ projectId: id, meta })
const version = z.int().nonnegative()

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

const ids = z.array(id)
/** List global profiles once, limiting role information to manageable projects. Narrow a project by matching appearances.
 * @param input Active shared organisation, project and layer selections
 * @returns Authorized profiles and matching roles, including unassigned profiles at project level
 */
export const peopleIndex = guardedQuery(
  z.object({ meta, prisms: z.object({ organisation: ids, project: ids, layer: ids }) }),
  async ({ prisms }, ctx) => {
    const { db, projects, actor } = await access(ctx)
    if (!actor.manages && !actor.platform && !actor.custodians.size) return []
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
    roles AS (SELECT DISTINCT a.personId,a.role FROM currentAppearance a JOIN scope s ON s.id=a.projectId
      LEFT JOIN feature f ON f.id=a.featureId AND f.projectId=a.projectId
      WHERE NOT s.narrow OR f.layerId IN(SELECT id FROM layers))
    SELECT p.id,p.version,json_remove(p.profile,'$.email','$.images','$.review') profile,c.code,
    ${grantedPortrait} granted,
    (SELECT json_group_array(role) FROM roles WHERE personId=p.id) roles
    FROM person p JOIN personPolicy custody ON custody.personId=p.id
    LEFT JOIN personCode c ON c.personId=p.id
    WHERE (p.projectId IN allowed OR (json_extract(p.profile,'$.published')=1 AND
      (?6 OR custody.organisationId IN (SELECT value FROM json_each(?7)))))
    AND (?5 OR EXISTS(SELECT 1 FROM scope WHERE id=p.projectId AND NOT narrow)
      OR EXISTS(SELECT 1 FROM roles WHERE personId=p.id))`)
      .bind(
        JSON.stringify(projects.map(p => p.id)),
        JSON.stringify(prisms.project),
        JSON.stringify(prisms.layer),
        JSON.stringify(prisms.organisation),
        Number(!Object.values(prisms).some(values => values.length)),
        Number(actor.manages || actor.platform),
        JSON.stringify([...actor.custodians]),
      )
      .all<{
        id: string
        granted: number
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
            managedGallery +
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
      roles: z.array(fieldKey).parse(JSON.parse(row.roles)),
      profile: {
        ...portraits[index],
        portrait:
          row.granted || approved.has(portraits[index].portrait)
            ? portraits[index].portrait
            : '',
      },
      approved: !!row.granted || approved.has(portraits[index].portrait),
    }))
  },
)

/** Load global identities independently of the index filters and project-scoped credits.
 * @param input Authorized picker project or a single profile identity
 * @returns Sanitized profiles, selectable images and permitted appearances
 */
export const directory = guardedQuery(
  z.object({
    meta,
    projectId: id.optional(),
    personId: id.optional(),
    appearanceOnly: z.boolean().optional(),
  }),
  async ({ projectId, personId, appearanceOnly }, ctx) => {
    const { db, projects, actor } = await access(ctx, projectId)
    if (!projectId && !personId) error(400, 'Choose a profile or project')
    if (!actor.manages && !actor.platform && !actor.custodians.size)
      error(403, 'People access required')
    // Never load another project's assignments or private gallery through a picker.
    const scopeIds = JSON.stringify(projectId ? [projectId] : projects.map(p => p.id))
    const images = await db
      .prepare(managedGallery + ' ORDER BY position,id')
      .bind(scopeIds)
      .all<{
        id: string
        title: string
        featureId: string | null
        storageNamespace: string | null
      }>()
    const people = await db
      .prepare(`
      SELECT p.id,p.version,c.organisationId,c.openEdit,${grantedPortrait} granted,
        (SELECT json_group_object(locale,name) FROM organisationI18n
          WHERE organisationId=c.organisationId AND trim(name)!='') contributor,
        json_remove(p.profile,'$.email','$.images') profile
      FROM person p JOIN personPolicy c ON c.personId=p.id
      WHERE (?2 IS NULL OR p.id=?2) AND (p.projectId IN (SELECT value FROM json_each(?1))
        OR (json_extract(p.profile,'$.published')=1 AND
          (?3 OR c.organisationId IN (SELECT value FROM json_each(?4)))))
      ORDER BY p.id`)
      .bind(
        scopeIds,
        personId ?? null,
        Number(actor.manages || actor.platform),
        JSON.stringify([...actor.custodians]),
      )
      .all<{
        id: string
        version: number
        organisationId: string
        openEdit: number
        granted: number
        contributor: string
        profile: string
      }>()
    // Feature and event pickers require neither private contact details nor unrelated assignments.
    // Resolve the actual edition or individual reading, including historical layer lineups.
    const credits =
      appearanceOnly || !personId || !people.results.length
        ? { results: [] }
        : await db
            .prepare(`
      SELECT a.personId,pr.code project, f.id featureId, coalesce(nullif(i.title,''),'Untitled feature') title,
        coalesce(p.label,upper(substr(a.role,1,1))||replace(substr(a.role,2),'_',' ')) role,
        e.id eventId, l.id layerId, coalesce(nullif(json_extract(e.content,'$.translations.en.title'),''),
          nullif(li.name,''),'Programme') context, e.start,
        nullif(a.eventId,'') specificEvent, li.name layer,
        json_extract(e.content,'$.translations.en.image') eventImage
      FROM currentAppearance a JOIN project pr ON pr.id=a.projectId
      LEFT JOIN feature f ON f.id=a.featureId AND f.projectId=a.projectId AND NOT f.isArchived
      LEFT JOIN featureI18n i ON i.featureId=f.id AND i.locale='en'
      LEFT JOIN layer l ON l.id=f.layerId AND l.projectId=a.projectId AND NOT l.isArchived
      LEFT JOIN layerI18n li ON li.layerId=l.id AND li.locale='en'
      LEFT JOIN event e ON e.id=coalesce(nullif(a.eventId,''),a.edition) AND e.projectId=a.projectId
      LEFT JOIN peopleField p ON p.projectId=a.projectId AND p.role=a.role
      WHERE a.projectId IN (SELECT value FROM json_each(?1)) AND a.personId=?2 AND (f.id IS NOT NULL OR e.id IS NOT NULL)
      ORDER BY e.start DESC,context DESC,title,role
    `)
            .bind(scopeIds, personId)
            .all<{
              project: string
              personId: string
              featureId: string | null
              title: string
              role: string
              eventId: string | null
              layerId: string | null
              specificEvent: string | null
              layer: string | null
              eventImage: string | null
              context: string
              start: string | null
            }>()
    // Keep the first approved gallery image per feature, excluding private portraits.
    const covers = new Map<string, { id: string; production: boolean }>()
    const approved = new Map<string, { id: string; title: string }>()
    for (const { id, title, featureId, storageNamespace } of images.results) {
      approved.set(id, { id, title })
      if (featureId && !covers.has(featureId))
        covers.set(featureId, { id, production: storageNamespace === 'production' })
    }
    // Keep unpublished files and review receipts out of cross-project pickers.
    const entries = people.results.map(row => {
      const value = profile.parse(JSON.parse(row.profile))
      const canEdit = canEditPerson(actor, row)
      if (!personId || !canEdit || appearanceOnly) delete value.review
      if (value.portrait && !approved.has(value.portrait)) {
        if (row.granted) approved.set(value.portrait, { id: value.portrait, title: '' })
        else value.portrait = ''
      }
      return {
        id: row.id,
        version: row.version,
        profile: value,
        canEdit,
        openEdit: !!row.openEdit,
        contributor: JSON.parse(row.contributor) as Record<string, string>,
      }
    })
    return {
      images: [...approved.values()],
      people: entries,
      credits: credits.results.map(credit => ({
        ...credit,
        cover: covers.get(credit.featureId ?? '') ?? null,
      })),
    }
  },
)

/** Create or edit a profile using optimistic concurrency.
 * @param input Validated profile and expected version
 * @returns Stable Person identity
 */
export const savePerson = guardedCommand(
  z.object({
    meta,
    projectId: id.optional(),
    id: id.optional(),
    version,
    profile,
    upload: appearance.shape.upload,
  }),
  async (input, ctx) => {
    const scope = await access(ctx, input.id ? undefined : input.projectId)
    return writeSharedProfile(ctx, scope, input)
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
    if (input.overrides.upload || input.overrides.review)
      error(400, 'Use the feature editor')
    const data = JSON.stringify(input.overrides)
    if (data.length > 60000) error(400, 'Credit too large')
    const result = await db
      .prepare(`INSERT INTO personAppearance(projectId,edition,featureId,role,personId,version,overrides,actorId)
 SELECT ?1,?2,?3,?4,?5,1,?6,?7 WHERE EXISTS(SELECT 1 FROM (${destinations}) WHERE edition=?2 AND featureId=?3)
 AND (?5 IS NULL OR EXISTS(SELECT 1 FROM person WHERE (projectId=?1 OR json_extract(profile,'$.published')=1) AND id=?5))
 AND NOT EXISTS(SELECT 1 FROM peopleLineup WHERE projectId=?1 AND edition=?2 AND featureId=?3 AND role=?4 AND eventId='')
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

// Project field definitions and layer membership.
const fieldScope = scope.extend({ layerId: z.string().default('') })
/** Read the role catalogue with layer selections.
 * @param input Managed project and optional layer
 * @returns Configured fields
 */
export const peopleFields = guardedQuery(fieldScope, async (input, ctx) => {
  const { db } = await access(ctx, input.projectId)
  return (
    await db
      .prepare(
        `SELECT p.role,p.label,p.multiple,l.role IS NOT NULL enabled FROM peopleField p LEFT JOIN layerPeopleField l ON l.projectId=p.projectId AND l.role=p.role AND l.layerId=?2 WHERE p.projectId=?1 ORDER BY p.label`,
      )
      .bind(input.projectId, input.layerId)
      .all<{ role: string; label: string; multiple: number; enabled: number }>()
  ).results
})
/** Create a permanent project role.
 * @param input Label, stable key and cardinality
 * @returns Whether the key was available
 */
export const createPeopleField = guardedCommand(
  scope.extend({
    role: fieldKey,
    label: z.string().trim().min(1).max(80),
    multiple: z.boolean(),
  }),
  async (input, ctx) => {
    const { db } = await access(ctx, input.projectId)
    const result = await db
      .prepare('INSERT OR IGNORE INTO peopleField VALUES(?,?,?,?,?)')
      .bind(
        input.projectId,
        input.role,
        input.label,
        Number(input.multiple),
        ctx.userId,
      )
      .run()
    if (!result.meta.changes) error(409, 'Role key already exists')
    return true
  },
)
/** Toggle a role without deleting assignments or their history.
 * @param input Managed layer and field
 * @returns Whether membership changed
 */
export const selectPeopleField = guardedCommand(
  scope.extend({ layerId: id, role: fieldKey, enabled: z.boolean() }),
  async (input, ctx) => {
    const { db } = await access(ctx, input.projectId)
    const result = await db
      .prepare(
        input.enabled
          ? `INSERT OR IGNORE INTO layerPeopleField SELECT projectId,id,?3,?4 FROM layer WHERE projectId=?1 AND id=?2 AND NOT isArchived`
          : 'DELETE FROM layerPeopleField WHERE projectId=?1 AND layerId=?2 AND role=?3',
      )
      .bind(
        input.projectId,
        input.layerId,
        input.role,
        ...(input.enabled ? [ctx.userId] : []),
      )
      .run()
    return !!result.meta.changes
  },
)

// Layer selection applies only to feature-scoped assignments. Standalone events use the project catalogue.
const targets = `SELECT t.*,p.role,p.label,p.multiple FROM peopleTarget t JOIN peopleField p ON p.projectId=t.projectId
 WHERE t.projectId=?1 AND (t.featureId='' OR EXISTS(SELECT 1 FROM layerPeopleField l WHERE l.projectId=t.projectId AND l.layerId=t.layerId AND l.role=p.role))`
/** Load editable lineups scoped to one feature or persisted event.
 * @param input Resource identity
 * @returns Assignments and inherited defaults
 */
export const peopleEditor = guardedQuery(
  scope.extend({ featureId: z.string(), eventId: z.string() }),
  async (input, ctx) => {
    const { db } = await access(ctx, input.projectId)
    const rows = await db
      .prepare(`SELECT t.featureId,t.edition,t.eventId,t.role,t.label,t.multiple,coalesce(a.version,0) version,a.members,d.members inherited
 FROM (${targets}) t LEFT JOIN currentLineup a USING(projectId,edition,featureId,eventId,role)
 LEFT JOIN currentLineup d ON d.projectId=t.projectId AND d.featureId=t.featureId AND d.edition=t.edition AND d.role=t.role AND d.eventId='' AND t.eventId!=''
 WHERE t.eventId=?2 AND (?2!='' OR t.featureId=?3)
 AND (t.featureId!='' OR a.version IS NOT NULL OR NOT EXISTS(
 SELECT 1 FROM peopleTarget attached JOIN layerPeopleField enabled ON enabled.layerId=attached.layerId AND enabled.projectId=attached.projectId
 WHERE attached.eventId=t.eventId AND attached.featureId!='' AND enabled.role=t.role))
 AND (t.edition!='layer-'||t.layerId OR a.version IS NOT NULL OR NOT EXISTS(
 SELECT 1 FROM peopleTarget other WHERE other.featureId=t.featureId AND other.edition!=t.edition))
 ORDER BY t.featureId DESC,t.edition,t.label`)
      .bind(input.projectId, input.eventId, input.featureId)
      .all<{
        featureId: string
        edition: string
        eventId: string
        role: string
        label: string
        multiple: number
        version: number
        members: string | null
        inherited: string | null
      }>()
    return rows.results.map(row => ({
      ...row,
      members: row.members ? members.parse(JSON.parse(row.members)) : null,
      inherited: members.parse(JSON.parse(row.inherited ?? '[]')),
    }))
  },
)
/** Append an immutable ordered revision after checking scope, identity and cardinality.
 * @param input Expected version and sparse appearance edits
 * @returns New version
 */
export const saveLineup = guardedCommand(
  scope.extend({
    edition: id,
    featureId: z.string(),
    eventId: z.string(),
    role: fieldKey,
    version,
    members: members.nullable(),
  }),
  async (input, ctx) => {
    const { db } = await access(ctx, input.projectId)
    if (input.members === null && (!input.eventId || !input.featureId))
      error(400, 'Only readings can restore an inherited lineup')
    const rows = input.members ?? []
    if (rows.some(row => row.overrides.upload || row.overrides.review))
      error(400, 'Use the feature editor for translation review and portrait uploads')
    const data = input.members === null ? null : JSON.stringify(rows)
    if (
      (data?.length ?? 0) > 90000 ||
      new Set(rows.map(r => r.personId)).size !== rows.length
    )
      error(400, 'Check lineup size and duplicate people')
    await checkImages(
      db,
      input.projectId,
      rows.map(r => r.overrides.portrait ?? ''),
    )
    // Verify the same version and project membership inside the insert.
    const result = await db
      .prepare(`INSERT INTO peopleLineup(projectId,edition,featureId,eventId,role,version,members,actorId)
 SELECT ?1,?2,?3,?4,?5,?6+1,?7,?8 FROM (${targets}) t LEFT JOIN currentLineup a USING(projectId,edition,featureId,eventId,role)
 WHERE t.edition=?2 AND t.featureId=?3 AND t.eventId=?4 AND t.role=?5 AND coalesce(a.version,0)=?6
 AND (t.multiple OR json_array_length(?7)<=1 OR ?7 IS NULL)
 AND NOT EXISTS(SELECT 1 FROM json_each(?7) j WHERE NOT EXISTS(SELECT 1 FROM person WHERE (projectId=?1 OR json_extract(profile,'$.published')=1) AND id=json_extract(j.value,'$.personId'))
 AND NOT (json_extract(j.value,'$.personId') IS NULL AND EXISTS(SELECT 1 FROM personAppearance x WHERE x.projectId=?1 AND x.featureId=?3 AND x.edition=?2 AND x.role=?5 AND x.personId IS NULL)))`)
      .bind(
        input.projectId,
        input.edition,
        input.featureId,
        input.eventId,
        input.role,
        input.version,
        data,
        ctx.userId,
      )
      .run()
    if (!result.meta.changes)
      error(409, 'Lineup changed or unavailable. Reload before saving.')
    return input.version + 1
  },
)

/** List immutable lineup versions, including pre-migration appearance edits.
 * @param input Managed project, role and exact scope
 * @returns Version metadata and profile references for the local history panel
 */
export const lineupHistory = guardedQuery(
  scope.extend({
    edition: id,
    featureId: z.string(),
    eventId: z.string(),
    role: fieldKey,
  }),
  async (input, ctx) => {
    const { db } = await access(ctx, input.projectId)
    // Keep profile email, photos and other private values out of history summaries.
    const rows = await db
      .prepare(`SELECT version,createdAt,members IS NULL inherited,
 (SELECT json_group_array(json_extract(j.value,'$.personId')) FROM json_each(members) j) ids
 FROM peopleLineup WHERE projectId=?1 AND edition=?2 AND featureId=?3 AND eventId=?4 AND role=?5
 UNION ALL SELECT version,createdAt,0,json_array(personId) FROM personHistory
 WHERE projectId=?1 AND resource=?2||':'||?3 AND ?4='' AND role=?5 ORDER BY version DESC LIMIT 50`)
      .bind(input.projectId, input.edition, input.featureId, input.eventId, input.role)
      .all<{ version: number; createdAt: string; inherited: number; ids: string }>()
    return rows.results.map(row => ({
      ...row,
      ids: z.array(z.string().nullable()).parse(JSON.parse(row.ids)),
    }))
  },
)
