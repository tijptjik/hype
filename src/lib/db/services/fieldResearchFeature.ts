// SVELTEKIT
import { error } from '@sveltejs/kit'
// DRIZZLE
import { eq, sql } from 'drizzle-orm'
import { sqliteTable, text } from 'drizzle-orm/sqlite-core'
// SCHEMA
import { fieldResearchRecord, fieldResearchSession } from '../schema/fieldResearch'
// DOMAIN
import { researchProjectAccess } from '#lib/fieldResearch/access.js'
import {
  type ResearchConfiguration,
  researchConfigurationSchema,
  researchConfigurationVersion,
  researchLayerOverridesSchema,
  resolveResearchConfiguration,
} from '#lib/fieldResearch/configuration.js'
import { validResearchPropertyDefault } from '#lib/fieldResearch/configurationMigration.js'
import { requireFeatureType } from '#lib/features/intents.js'
import {
  renderDisplayTemplate,
  type TemplateScalar,
} from '#lib/templates/displayTemplate.js'
import {
  isRangeProperty,
  normalizeRangeValue,
  rangeText,
} from '#lib/properties/range.js'
import {
  propertyValueRegistry,
  normalizeDate,
  normalizeLinkValue,
  displayLinkValue,
} from '#lib/properties/value.js'
import { encodePropertySelection } from '#lib/properties/selection.js'
// SERVICES
import {
  resolveRecorderPlacement,
  type RecorderPlacementStorage,
} from './recorderPlacement'
import type { RecorderPlacement } from '#lib/fieldResearch/recorder.js'
import { recorderAssociation } from './recorderAssociation'
import { prepareFeatureCreationContent } from './featureCreationRevision'
import { readCurrentFeatureRevision } from './featureLifecycle'
import { recorderCaptureTitle } from './recorderSessions'
import { prepareNewLifecycleFeature } from './featureLifecycleIdentity'
import { readFeatureIntentPolicy } from './featureIntentPolicy'
import { listResolvedProjectProperties } from './property'
import { executeRevisionBatch } from './revisionBatch'
// TYPES
import type { Database } from '#lib/types.js'
import type { NewFeatureProperty } from '../zod/schema/feature.types'

type Context = Parameters<typeof researchProjectAccess>[0] & { db: Database }
// Older databases can accept ordinary captures before migration 0277 is applied.
const legacyReceipt = sqliteTable('fieldResearchRecord', {
  id: text('id').primaryKey(),
  sessionId: text('sessionId').notNull(),
  featureId: text('featureId'),
  locationId: text('locationId'),
  spatialRealm: text('spatialRealm'),
  pin: text('pin', { mode: 'json' }).$type<RecorderPlacement['pin']>(),
})
type CaptureContext = {
  projectId: string
  organisationId: string
  revision: number
  recordSequence: number
  configurationVersion: number
  configuration: string | null
  code: string | null
  layerId: string | null
  overrides: string | null
}

// TABLE OF CONTENTS
// 1. Translate session defaults into Feature properties and a title
// 2. Commit a provisional Feature and its session receipt

/** Translate effective settings using the same property representations as the Feature editor.
 * @param db Request database. @param projectId Authoritative project. @param settings Resolved layer configuration.
 * @param sequence Next session ordinal. @returns Materialized properties and initial title.
 */
async function prepareRecordingFields(
  db: Database,
  projectId: string,
  settings: ResearchConfiguration,
  sequence: number,
): Promise<{ properties: NewFeatureProperty[]; title: string }> {
  const values: Record<string, TemplateScalar> = {
    'session.sequence': sequence,
    'session.code': settings.code,
  }
  const properties: NewFeatureProperty[] = []
  const defaults = Object.entries(settings.properties).filter(
    ([, setting]) => setting.isRecordable && setting.defaultValue != null,
  )
  if (defaults.length) {
    const catalogue = new Map(
      (await listResolvedProjectProperties(db, projectId)).map(row => [row.id, row]),
    )
    for (const [propertyId, setting] of defaults) {
      const value = setting.defaultValue
      const property = catalogue.get(propertyId)
      if (!property || !validResearchPropertyDefault(property, value))
        error(
          409,
          'Review the session default for property ' +
            propertyId +
            ' before recording.',
        )
      if (value == null) continue
      const choice =
        Boolean(property.values?.length) ||
        (property.type === 'classifier' && property.dataType !== 'boolean')
      const label = (id: string) => {
        const option = property.values?.find(item => item.id === id)
        return option?.i18n?.en?.value || option?.value || id
      }
      values['properties.' + propertyId] = Array.isArray(value)
        ? value.map(label).join(', ')
        : choice
          ? label(String(value))
          : value
      if (Array.isArray(value)) {
        if (value.length)
          properties.push({ propertyId, valueJson: encodePropertySelection(value) })
      } else if (choice) properties.push({ propertyId, propertyValueId: String(value) })
      else if (isRangeProperty(property)) {
        properties.push({
          propertyId,
          valueJson: normalizeRangeValue(property, String(value)),
        })
        values['properties.' + propertyId] = rangeText(property, String(value))
      } else if (property.dataType === 'list' || property.dataType === 'date') {
        const normalized =
          property.dataType === 'date'
            ? normalizeDate(String(value), property.dateResolution)
            : propertyValueRegistry.list.normalize(String(value))
        if (normalized) properties.push({ propertyId, value: normalized })
      } else if (property.dataType === 'link') {
        properties.push({
          propertyId,
          valueJson: normalizeLinkValue(property, String(value)),
        })
        const display = displayLinkValue(property, String(value), ['en'])
        values['properties.' + propertyId] =
          display.kind === 'links'
            ? display.links.map(link => link.label).join(', ')
            : ''
      } else if (property.isTranslatable && property.type !== 'classifier')
        properties.push({
          propertyId,
          i18n: { en: { value: String(value), valueGen: false } },
        })
      else properties.push({ propertyId, value: String(value) })
    }
  }
  const title = renderDisplayTemplate(settings.titleTemplate, values, {
    ignoreCase: true,
  }).trim()
  if (!title)
    error(409, 'The configured title template produced an empty Feature title.')
  return { properties, title }
}

/** Read a copyable revision through its active receipt and the contributor's session access.
 * @param ctx Contributor context. @param sessionId Destination session. @param sourceId Source receipt.
 * @returns Complete accepted content, placement and a guard against a concurrent source edit.
 */
async function duplicateSource(ctx: Context, sessionId: string, sourceId: string) {
  const scope = sql`FROM fieldResearchRecord r JOIN fieldResearchSession s ON s.id=r.sessionId
    JOIN feature f ON f.id=r.featureId AND f.projectId=s.projectId AND f.organisationId=s.organisationId
    JOIN layer l ON l.id=f.layerId AND l.isArchived=0
    WHERE r.id=${sourceId} AND r.sessionId=${sessionId} AND r.archivedAt IS NULL AND f.isArchived=0
      AND s.isArchived=0 AND s.status!='completed' AND ${researchProjectAccess(ctx, sql`s.projectId`)}`
  const source = await ctx.db.get<{
    featureId: string
    layerId: string
    captureTitle: string | null
    isDraft: number
    isPendingReview: number
    modifiedAt: string
    spatialRealm: RecorderPlacement['spatialRealm']
    locationId: string | null
    pin: string | null
  }>(sql`SELECT f.id featureId,coalesce(l.historicalSourceLayerId,l.id) layerId, ${recorderCaptureTitle} captureTitle,
    f.isDraft,f.isPendingReview,f.modifiedAt,r.spatialRealm,r.locationId,r.pin ${scope}`)
  if (!source) error(404, 'Source record unavailable')
  const current = await readCurrentFeatureRevision(ctx.db, {
    featureId: source.featureId,
    guard: sql`EXISTS(SELECT 1 ${scope})`,
  })
  if (!current || current.retired) error(409, 'Source revision unavailable')
  const guard = sql`EXISTS(SELECT 1 ${scope} AND f.id=${source.featureId} AND f.currentRevisionId=${current.revisionId}
    AND f.modifiedAt=${source.modifiedAt} AND f.isDraft=${source.isDraft} AND f.isPendingReview=${source.isPendingReview}
    AND r.locationId IS ${source.locationId} AND r.spatialRealm IS ${source.spatialRealm} AND r.pin IS ${source.pin})`
  return {
    ...source,
    content: current.content,
    guard,
    placement: {
      locationId: source.locationId,
      spatialRealm: source.spatialRealm,
      pin: source.pin ? (JSON.parse(source.pin) as RecorderPlacement['pin']) : null,
    },
  }
}

/** Render the new capture identifier from the copied properties and fresh session ordinal.
 * @param source Authorized source revision. @param settings Layer configuration. @param sequence New capture number.
 * @returns Initial capture identifier, independent of a manually edited title.
 */
function duplicateIdentifier(
  source: Awaited<ReturnType<typeof duplicateSource>>,
  settings: ResearchConfiguration,
  sequence: number,
): string {
  const values: Record<string, TemplateScalar> = {
    'session.code': settings.code,
    'session.sequence': sequence,
  }
  for (const [id, property] of Object.entries(source.content.properties)) {
    const { selection, translations } = property
    const definition = selection.definition
    const options =
      definition?.selectedOptions ??
      (definition?.selectedOption ? [definition.selectedOption] : [])
    values['properties.' + id] = options.length
      ? options
          .map(option => option.translations.en?.value || option.value || option.id)
          .join(', ')
      : (translations.en?.value ??
        selection.value ??
        selection.valueJson ??
        selection.propertyValueId ??
        '')
  }
  const title = renderDisplayTemplate(settings.titleTemplate, values, {
    ignoreCase: true,
  }).trim()
  if (!title)
    error(409, 'The configured title template produced an empty Feature title.')
  return title
}

/** Create an unpublished Feature and session receipt in one transaction. Device IDs are retry keys.
 * @param ctx Signed-in contributor. @param sessionId Session identity. @param id Stable device request.
 * @param requestedLayer Configured recording layer. @param placement Optional device placement. @param bucket Indoor release storage. @param sourceId Existing record to duplicate in the same session. @returns Persisted record ID.
 */
export async function createRecorderRecord(
  ctx: Context,
  sessionId: string,
  id: string,
  requestedLayer?: string,
  placement?: RecorderPlacement,
  bucket?: RecorderPlacementStorage,
  sourceId?: string,
): Promise<string> {
  const access = researchProjectAccess(ctx, sql`s.projectId`)
  const receipt = () =>
    ctx.db.get<{ featureId: string | null }>(
      sql`SELECT r.featureId FROM fieldResearchRecord r JOIN fieldResearchSession s ON s.id=r.sessionId WHERE r.id=${id} AND s.id=${sessionId} AND s.isArchived=0 AND ${access}`,
    )
  const existing = await receipt()
  if (existing?.featureId) return id
  const migrated = await ctx.db.get(
    sql`SELECT 1 FROM pragma_table_info('fieldResearchRecord') WHERE name='captureTitle'`,
  )
  if (sourceId && !migrated)
    error(409, 'Update the Recorder database before duplicating records.')
  const source = sourceId ? await duplicateSource(ctx, sessionId, sourceId) : null
  if (source) {
    requestedLayer = source.layerId
    placement = source.placement
  }
  const session =
    await ctx.db.get<CaptureContext>(sql`SELECT s.projectId,s.organisationId,s.revision,s.recordSequence,s.configurationVersion,s.code,s.configuration,l.id layerId,sl.overrides
    FROM fieldResearchSession s JOIN project p ON p.id=s.projectId AND p.organisationId=s.organisationId AND p.isArchived=0
    JOIN organisation o ON o.id=s.organisationId AND o.isArchived=0
    LEFT JOIN fieldResearchSessionLayer sl ON sl.sessionId=s.id AND sl.layerId=coalesce(${requestedLayer ?? null},s.layerId)
    LEFT JOIN layer l ON l.id=sl.layerId AND l.projectId=p.id AND l.organisationId=o.id AND l.isArchived=0 AND l.historicalSourceLayerId IS NULL
    WHERE s.id=${sessionId} AND s.isArchived=0 AND s.status!='completed' AND ${access}`)
  if (!session) error(403, 'Recording unavailable for this session.')
  if (session.configurationVersion !== researchConfigurationVersion)
    error(409, 'Migrate the session configuration in Field Sessions before recording.')
  if (!session.configuration || !session.code || !session.layerId || !session.overrides)
    error(
      409,
      'Save the session settings and choose a configured layer before recording.',
    )
  const resolved = source
    ? { point: null, placement }
    : await resolveRecorderPlacement(ctx, sessionId, placement, bucket)
  const { point } = resolved
  placement = resolved.placement
  const settings = resolveResearchConfiguration(
    researchConfigurationSchema.parse({
      ...JSON.parse(session.configuration),
      code: session.code,
    }),
    researchLayerOverridesSchema.parse(JSON.parse(session.overrides)),
  )
  const policy = await readFeatureIntentPolicy(ctx.db, {
    type: 'layer',
    id: session.layerId,
  })
  const type = requireFeatureType(
    policy.types,
    source?.content.profile.featureType ?? settings.defaults.featureType,
  )
  const sequence = session.recordSequence + 1
  const { properties, title } = source
    ? { properties: [], title: duplicateIdentifier(source, settings, sequence) }
    : await prepareRecordingFields(ctx.db, session.projectId, settings, sequence)
  const scope = {
    organisationId: session.organisationId,
    projectId: session.projectId,
    layerId: session.layerId,
  }
  const featureId = crypto.randomUUID()
  const kind = type.kind ?? (type.id === 'business' ? 'place' : 'object')
  const { content, checks } = source
    ? { content: source.content, checks: [] }
    : await prepareFeatureCreationContent(ctx.db, {
        id: featureId,
        data: {
          ...scope,
          ...settings.defaults,
          id: featureId,
          contributorId: ctx.user.id,
          kind,
          associationRelation:
            type.relation ?? (kind === 'place' ? 'represents' : 'locatedAt'),
          geometry: point
            ? { type: 'Point', coordinates: point }
            : { type: 'GeometryCollection', geometries: [] },
          addressMeta: {},
          isPublished: false,
          isArchived: false,
          visitableAsOf: settings.defaults.isVisitable
            ? new Date().toISOString().slice(0, 10)
            : null,
        },
        properties,
        i18n: { en: { title, baseName: title, titleGen: false, description: '' } },
      })
  if (!source)
    content.placement.location = await recorderAssociation(
      ctx.db,
      session.organisationId,
      placement,
      content.placement.geometry,
      type,
      content.profile.targetContext,
    )
  const translation = content.translations.en
  if (source && translation && translation.title.value === source.captureTitle)
    translation.title = { value: title, generated: false }
  // Fence the ordinal, configuration, destination, policy and retry key before creating either row.
  const guard = sql`(${source?.guard ?? sql`1`}) AND EXISTS(SELECT 1 FROM fieldResearchSession s JOIN project p ON p.id=s.projectId AND p.organisationId=s.organisationId JOIN organisation o ON o.id=p.organisationId JOIN layer l ON l.id=${scope.layerId} AND l.projectId=p.id AND l.organisationId=o.id
    WHERE s.id=${sessionId} AND s.revision=${session.revision} AND s.recordSequence=${session.recordSequence} AND s.configurationVersion=${researchConfigurationVersion} AND s.isArchived=0 AND s.status!='completed' AND p.isArchived=0 AND o.isArchived=0 AND l.isArchived=0 AND l.historicalSourceLayerId IS NULL AND ${access})
    AND NOT EXISTS(SELECT 1 FROM json_each(${JSON.stringify(policy.lineage)}) entry WHERE coalesce((SELECT version FROM featureIntentPolicy WHERE scopeType=json_extract(entry.value,'$.scope.type') AND scopeId=json_extract(entry.value,'$.scope.id')),0)!=json_extract(entry.value,'$.version'))
    AND NOT EXISTS(SELECT 1 FROM fieldResearchRecord WHERE id=${id} AND (sessionId!=${sessionId} OR featureId IS NOT NULL OR archivedAt IS NOT NULL))
    AND NOT EXISTS(SELECT 1 FROM fieldResearchDeletedRecord WHERE id=${id})`
  const plan = await prepareNewLifecycleFeature(ctx.db, {
    featureId,
    scope,
    content,
    guard,
    actorId: ctx.user.id,
    contributorId: ctx.user.id,
    recorderSessionId: sessionId,
    isDraft: source ? Boolean(source.isDraft) : settings.defaults.isDraft,
    isPendingReview: source
      ? Boolean(source.isPendingReview)
      : settings.defaults.isPendingReview,
    reason: source ? 'Field research record duplicated' : 'Field research capture',
  })
  const committed = await executeRevisionBatch(ctx.db, guard, [
    ...checks,
    ...plan.statements,
    existing
      ? ctx.db
          .update(fieldResearchRecord)
          .set({
            featureId,
            ...(migrated ? { captureTitle: title } : {}),
            ...placement,
          })
          .where(eq(fieldResearchRecord.id, id))
      : !migrated
        ? ctx.db
            .insert(legacyReceipt)
            .values({ id, sessionId, featureId, ...placement })
        : ctx.db
            .insert(fieldResearchRecord)
            .values({ id, sessionId, featureId, captureTitle: title, ...placement }),
    ctx.db
      .update(fieldResearchSession)
      .set({ recordSequence: sequence, updatedAt: new Date().toISOString() })
      .where(eq(fieldResearchSession.id, sessionId)),
  ])
  if (!committed && !(await receipt())?.featureId)
    error(409, 'The session changed. Retry the capture.')
  return id
}
