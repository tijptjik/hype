// SVELTEKIT
import { error } from '@sveltejs/kit'
// DRIZZLE
import { eq, sql, type SQL } from 'drizzle-orm'
// DOMAIN
import { researchProjectAccess } from '#lib/fieldResearch/access.js'
import { saveFeatureEdit } from './featureLifecycle'
import { property, propertyI18n } from '../schema/property'
import { toPropertyResponseFromRaw } from '#lib/api/services/property.js'
import { recorderFieldContent } from './recorderEditor'
// TYPES
import type { Database } from '#lib/types.js'

type Context = Parameters<typeof researchProjectAccess>[0] & { db: Database }

// TABLE OF CONTENTS
// 1. Project and record scope
// 2. Session and record reads
// 3. Single-field revision writes

/** Resolve the active project and current grants for each session.
 * @param ctx Authenticated request. @returns Scoped session and project joins.
 */
function sessionScope(ctx: Context): SQL {
  if (ctx.user.isAnonymous) error(403, 'Sign in to assess field sessions.')
  return sql`FROM fieldResearchSession s
    JOIN project p ON p.id=s.projectId AND p.organisationId=s.organisationId AND p.isArchived=0
      AND json_type(p.capabilities,'$.assessFieldSessions')='true'
    JOIN organisation o ON o.id=p.organisationId AND o.isArchived=0
      AND json_type(o.capabilities,'$.assessFieldSessions')='object'
      AND s.isArchived=0 AND (${researchProjectAccess(ctx, sql`p.id`)} OR EXISTS (
        SELECT 1 FROM projectRole grantRow WHERE grantRow.projectId=p.id AND grantRow.userId=${ctx.user.id}
          AND grantRow.role IN ('member','translator','maintainer','owner')
          AND json_type(grantRow.capabilities,'$.assessFieldSessions')='true'))`
}

const configuredField = sql`property field ON field.id=json_extract(p.capabilities,'$.assessmentPropertyId')
      AND field.scope='project' AND field.projectId=p.id AND field.dataType='boolean'
      AND field.component='ToggleField' AND field.isTranslatable=0
      AND NOT EXISTS(SELECT 1 FROM propertyValue opt WHERE opt.propertyId=field.id)`

const configuredAnnotation = sql`property annotation ON annotation.id=json_extract(p.capabilities,'$.assessmentAnnotationPropertyId')
      AND annotation.scope='project' AND annotation.projectId=p.id AND annotation.dataType='text'
      AND annotation.type!='classifier' AND annotation.isTranslatable=0
      AND NOT EXISTS(SELECT 1 FROM propertyValue opt WHERE opt.propertyId=annotation.id)`

/** Restrict decisions to live captures whose Feature still belongs to the session's project and supports the field.
 * @param ctx Authenticated request. @returns Record and current Feature joins for reads and writes.
 */
function recordScope(ctx: Context): SQL {
  return sql`${sessionScope(ctx)}
    JOIN fieldResearchRecord r ON r.sessionId=s.id AND r.archivedAt IS NULL
    JOIN feature f ON f.id=r.featureId AND f.projectId=p.id AND f.organisationId=o.id AND f.isArchived=0
    JOIN layer l ON l.id=f.layerId AND l.projectId=p.id AND l.organisationId=o.id AND l.isArchived=0
    LEFT JOIN ${configuredField} AND EXISTS(SELECT 1 FROM layerProperty lp WHERE lp.layerId=l.id AND lp.propertyId=field.id)`
}

const label = sql`COALESCE((SELECT label FROM propertyI18n WHERE propertyId=field.id
  ORDER BY locale='en' DESC,locale LIMIT 1),field.key)`

const projectName = sql`COALESCE((SELECT name FROM projectI18n WHERE projectId=p.id
  ORDER BY locale='en' DESC,locale LIMIT 1),p.code)`

/** List only projects with sessions the actor can open.
 * @param ctx Authenticated request.
 * @returns Project identities and labels for the assessment filter.
 */
export function listAssessmentProjects(ctx: Context) {
  return ctx.db.all<{ id: string; name: string }>(
    sql`SELECT DISTINCT p.id,${projectName} name ${sessionScope(ctx)} ORDER BY name COLLATE NOCASE,p.id`,
  )
}

/** Browse assessment sessions, including empty sessions.
 * @param ctx Authenticated request.
 * @param options Project, case-insensitive search and zero-based page.
 * @returns Up to twenty sessions and whether another page is available.
 */
export async function listAssessmentSessions(
  ctx: Context,
  options: { projectId?: string; search?: string; page?: number } = {},
) {
  const size = 20
  const search = options.search?.trim()
  const rows = await ctx.db.all<{
    id: string
    name: string
    projectId: string
    projectName: string
    projectImage: string | null
  }>(sql`SELECT s.id,s.name,p.id projectId,${projectName} projectName,
    (SELECT json_object('imageRevisionId',h.imageRevisionId,'publicId',i.publicId,
      'version',i.version,'cdn',i.cdn,'env',i.env)
      FROM image i LEFT JOIN resourceLogoImageHead h ON h.imageId=i.id
      WHERE i.id=p.imageId AND i.isArchived=0) projectImage
    ${sessionScope(ctx)} WHERE 1
    ${options.projectId ? sql`AND p.id=${options.projectId}` : sql``}
    ${search ? sql`AND (instr(lower(s.name),lower(${search})) OR instr(lower(${projectName}),lower(${search})))` : sql``}
    ORDER BY projectName COLLATE NOCASE,p.id,s.name COLLATE NOCASE,s.id
    LIMIT ${size + 1} OFFSET ${(options.page ?? 0) * size}`)
  return {
    sessions: rows.slice(0, size).map(({ projectImage, ...session }) => ({
      ...session,
      projectImage: projectImage
        ? (JSON.parse(projectImage) as {
            imageRevisionId: string | null
            publicId: string
            version: number | null
            cdn: string
            env: string
          })
        : null,
    })),
    hasMore: rows.length > size,
  }
}

/** @param ctx Authenticated request. @param sessionId Requested session. @param before Exclusive record cursor.
 * @returns Current field label and the next page of captures.
 */
export async function listAssessmentRecords(
  ctx: Context,
  sessionId: string,
  before?: number,
) {
  const session = await ctx.db.get<{
    name: string
    fieldLabel: string | null
    bindingVersion: string
  }>(
    sql`SELECT s.name,${label} fieldLabel,p.modifiedAt bindingVersion ${sessionScope(ctx)} LEFT JOIN ${configuredField} WHERE s.id=${sessionId}`,
  )
  if (!session) error(404, 'Assessment session unavailable.')
  const rows = await ctx.db.all<{
    id: string
    cursor: number
    title: string
    address: string | null
    photo: string | null
    eligible: number
    stored: string | null
    annotation: string | null
    canAnnotate: number
    version: number
    revisionId: string
  }>(sql`SELECT r.id,r.rowid cursor,f.revisionVersion version,f.currentRevisionId revisionId,
    COALESCE((SELECT title FROM featureI18n WHERE featureId=f.id AND trim(title)!=''
      ORDER BY locale='en' DESC,locale LIMIT 1),r.id) title,
    COALESCE(nullif(json_extract(r.pin,'$.unitAddress'),''),
      (SELECT displayAddress FROM featureI18n WHERE featureId=f.id AND trim(displayAddress)!='' ORDER BY locale='en' DESC,locale LIMIT 1)) address,
    (SELECT g.imageRevisionId FROM featureRevisionImage g JOIN image i ON i.id=g.imageId AND i.isArchived=0
      WHERE g.featureRevisionId=f.currentRevisionId ORDER BY (g.intent='canonical') DESC,g.position LIMIT 1) photo,
    field.id IS NOT NULL eligible,fp.value stored, annotation.id IS NOT NULL canAnnotate, ap.value annotation ${recordScope(ctx)}
    LEFT JOIN ${configuredAnnotation} AND EXISTS(SELECT 1 FROM layerProperty lp WHERE lp.layerId=l.id AND lp.propertyId=annotation.id)
    LEFT JOIN featureProperty ap ON ap.featureId=f.id AND ap.propertyId=annotation.id
    LEFT JOIN featureProperty fp ON fp.featureId=f.id AND fp.propertyId=field.id
    WHERE s.id=${sessionId} AND p.modifiedAt=${session.bindingVersion} ${before ? sql`AND r.rowid<${before}` : sql``}
    ORDER BY r.rowid DESC LIMIT 51`)
  const records = rows.slice(0, 50).map(({ stored, eligible, ...record }) => ({
    ...record,
    canAssess: Boolean(eligible),
    canAnnotate: Boolean(record.canAnnotate),
    decision: stored === 'true' ? true : stored === 'false' ? false : null,
  }))
  return {
    ...session,
    records,
    next: rows.length > 50 ? (records.at(-1)?.cursor ?? null) : null,
  }
}

/** @param ctx Authenticated request. @param input Inspected record, binding and revision plus the nullable decision.
 * @returns Accepted revision. @remarks The binding version detects a changed target without accepting a client-selected property.
 */
export async function assessRecord(
  ctx: Context,
  input: {
    sessionId: string
    id: string
    bindingVersion: string
    revisionId: string
    version: number
    decision: boolean | null
  },
): Promise<string> {
  const scope = sql`${recordScope(ctx)} WHERE field.id IS NOT NULL AND s.id=${input.sessionId} AND r.id=${input.id} AND p.modifiedAt=${input.bindingVersion}`
  const target = await ctx.db.get<{
    featureId: string
    fieldId: string
    fieldModified: string
  }>(
    sql`SELECT f.id featureId,field.id fieldId,field.modifiedAt fieldModified ${scope}`,
  )
  if (!target) error(404, 'Assessment unavailable. Refresh the session.')
  const [definition, translations] = await Promise.all([
    ctx.db.select().from(property).where(eq(property.id, target.fieldId)).get(),
    ctx.db
      .select()
      .from(propertyI18n)
      .where(eq(propertyI18n.propertyId, target.fieldId)),
  ])
  if (!definition) error(409, 'Assessment property changed.')
  const field = toPropertyResponseFromRaw({
    ...definition,
    i18n: translations,
    values: [],
  })
  // Recheck membership, the binding, the field contract and record ownership inside the revision batch.
  const guard = sql`EXISTS(SELECT 1 ${scope} AND f.id=${target.featureId} AND field.id=${target.fieldId} AND field.modifiedAt=${target.fieldModified})`
  const revision = await saveFeatureEdit(ctx.db, {
    featureId: target.featureId,
    actorId: ctx.user.id,
    expectedRevisionId: input.revisionId,
    expectedVersion: input.version,
    reason: 'Field session assessment',
    guard,
    validate: () => [],
    derive: content => {
      const encoded = recorderFieldContent(
        field,
        input.decision,
        content.properties[field.id],
      )
      if (encoded) content.properties[field.id] = encoded
      else delete content.properties[field.id]
      return content
    },
  })
  if (!revision) error(409, 'Record changed. Refresh the session before assessing it.')
  return revision
}

/** Save a plain-text annotation as a revision of the captured Feature.
 * @param ctx Authenticated request.
 * @param input Inspected record, project binding, revision and annotation (null clears it).
 * @returns Accepted revision identity.
 * @remarks The configured field and access are rechecked atomically with the revision.
 */
export async function annotateRecord(
  ctx: Context,
  input: {
    sessionId: string
    id: string
    bindingVersion: string
    revisionId: string
    version: number
    annotation: string | null
  },
): Promise<string> {
  const scope = sql`${recordScope(ctx)} JOIN ${configuredAnnotation}
    AND EXISTS(SELECT 1 FROM layerProperty lp WHERE lp.layerId=l.id AND lp.propertyId=annotation.id)
    WHERE s.id=${input.sessionId} AND r.id=${input.id} AND p.modifiedAt=${input.bindingVersion}`
  const target = await ctx.db.get<{
    featureId: string
    fieldId: string
    fieldModified: string
  }>(
    sql`SELECT f.id featureId,annotation.id fieldId,annotation.modifiedAt fieldModified ${scope}`,
  )
  if (!target) error(404, 'Annotation unavailable. Refresh the session.')
  const [definition, translations] = await Promise.all([
    ctx.db.select().from(property).where(eq(property.id, target.fieldId)).get(),
    ctx.db
      .select()
      .from(propertyI18n)
      .where(eq(propertyI18n.propertyId, target.fieldId)),
  ])
  if (!definition) error(409, 'Annotation property changed.')
  const field = toPropertyResponseFromRaw({
    ...definition,
    i18n: translations,
    values: [],
  })
  // Recheck access, the configured property and its definition in the revision batch.
  const guard = sql`EXISTS(SELECT 1 ${scope} AND f.id=${target.featureId} AND annotation.id=${target.fieldId} AND annotation.modifiedAt=${target.fieldModified})`
  const revision = await saveFeatureEdit(ctx.db, {
    featureId: target.featureId,
    actorId: ctx.user.id,
    expectedRevisionId: input.revisionId,
    expectedVersion: input.version,
    reason: 'Field session annotation',
    guard,
    validate: () => [],
    derive: content => {
      const encoded = recorderFieldContent(
        field,
        input.annotation,
        content.properties[field.id],
      )
      if (encoded) content.properties[field.id] = encoded
      else delete content.properties[field.id]
      return content
    },
  })
  if (!revision) error(409, 'Record changed. Refresh the session before annotating it.')
  return revision
}
