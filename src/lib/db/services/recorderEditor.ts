// SVELTEKIT
import { error } from '@sveltejs/kit'
// DRIZZLE
import { eq, sql } from 'drizzle-orm'
// DOMAIN
import {
  researchProjectAccess,
  researchProjectReadAccess,
} from '#lib/fieldResearch/access.js'
import {
  researchConfigurationSchema,
  researchLayerOverridesSchema,
  resolveResearchConfiguration,
} from '#lib/fieldResearch/configuration.js'
import { validResearchPropertyDefault } from '#lib/fieldResearch/configurationMigration.js'
import { requireFeatureType } from '#lib/features/intents.js'
import {
  encodePropertySelection,
  selectedPropertyValueIds,
} from '#lib/properties/selection.js'
import { isRangeProperty, normalizeRangeValue } from '#lib/properties/range.js'
import {
  normalizeLinkValue,
  normalizeDate,
  propertyValueRegistry,
} from '#lib/properties/value.js'
// SCHEMA
import { feature } from '../schema/feature'
import { fieldResearchRecord, fieldResearchSession } from '../schema/fieldResearch'
// SERVICES
import {
  resolveRecorderPlacement,
  type RecorderPlacementStorage,
} from './recorderPlacement'
import { assertRecorderLocationKind, recorderAssociation } from './recorderAssociation'
import { readCurrentFeatureRevision, prepareFeatureEdit } from './featureLifecycle'
import { prepareFeatureEditorialProjection } from './featureRevisionProjection'
import { readFeatureIntentPolicy } from './featureIntentPolicy'
import { listResolvedProjectProperties } from './property'
import { removeAcceptedFeatureImage } from './featureGalleryCommands'
import { executeRevisionBatch } from './revisionBatch'
// TYPES
import type { Database } from '#lib/types.js'
import type {
  RecorderEditor,
  RecorderFilterCatalogue,
  RecorderFilterRow,
  RecorderEdit,
  RecorderFieldValue,
} from '#lib/fieldResearch/recorderEditor.js'
import type { Property } from '../zod/schema/property.types'
import {
  FeatureRevisionContentSchema,
  type FeatureRevisionContent,
} from '#lib/revisions/featureContent.js'

type Context = Parameters<typeof researchProjectAccess>[0] & { db: Database }
type Receipt = {
  annotation: string | null
  featureId: string
  sessionId: string
  projectId: string
  layerId: string
  actualLayerId: string
  code: string
  configuration: string
  overrides: string
  isDraft: number
  isPendingReview: number
  modifiedAt: string
  archived: number
  completed: number
  sessionRevision: number
}

// TABLE OF CONTENTS
// 1. Authorized record and field projection
// 2. Validated atomic record editing

/** Read the current shared record through its session scope.
 * @param ctx Authenticated contributor. @param id Record identity. @returns Scoped receipt, revision and write guard.
 */
async function recordContext(
  ctx: Context,
  id: string,
  includeArchived = false,
  readOnly = false,
) {
  const access = readOnly
    ? researchProjectReadAccess(ctx, sql`s.projectId`)
    : researchProjectAccess(ctx, sql`s.projectId`)
  const receipt =
    await ctx.db.get<Receipt>(sql`SELECT r.annotation,r.archivedAt IS NOT NULL archived,r.featureId,r.sessionId,s.projectId,coalesce(l.historicalSourceLayerId,l.id) layerId,f.layerId actualLayerId,s.code,s.configuration,sl.overrides,f.isDraft,f.isPendingReview,f.modifiedAt,s.status='completed' completed,s.revision sessionRevision
    FROM fieldResearchRecord r JOIN fieldResearchSession s ON s.id=r.sessionId
    JOIN feature f ON f.id=r.featureId AND f.projectId=s.projectId AND f.organisationId=s.organisationId
    JOIN project p ON p.id=s.projectId AND p.isArchived=0
    JOIN organisation o ON o.id=s.organisationId AND o.isArchived=0
    JOIN layer l ON l.id=f.layerId AND l.projectId=s.projectId AND l.isArchived=0
    JOIN fieldResearchSessionLayer sl ON sl.sessionId=s.id AND sl.layerId=coalesce(l.historicalSourceLayerId,l.id)
    WHERE r.id=${id} AND (r.archivedAt IS NULL OR (${includeArchived ? 1 : 0}=1 AND ${researchProjectAccess(ctx, sql`s.projectId`)})) AND s.isArchived=0 AND f.isArchived=0 AND ${access}`)
  if (!receipt) error(404, 'Record unavailable')
  const guard = sql`EXISTS(SELECT 1 FROM fieldResearchRecord r JOIN fieldResearchSession s ON s.id=r.sessionId JOIN project p ON p.id=s.projectId AND p.isArchived=0 JOIN organisation o ON o.id=s.organisationId AND o.isArchived=0 JOIN fieldResearchSessionLayer sl ON sl.sessionId=s.id AND sl.layerId=${receipt.layerId}
    WHERE r.id=${id} AND (r.archivedAt IS NOT NULL)=${receipt.archived} AND r.featureId=${receipt.featureId} AND s.id=${receipt.sessionId} AND s.isArchived=0 AND s.revision=${receipt.sessionRevision} AND ${access})`
  const current = await readCurrentFeatureRevision(ctx.db, {
    featureId: receipt.featureId,
    guard,
  })
  if (!current) error(404, 'Record revision unavailable')
  return { receipt, guard, current }
}

/** Resolve the editor catalogue and intent policy for a scoped record.
 * @param ctx Authenticated contributor. @param id Record identity. @returns Editor context.
 */
async function editorContext(
  ctx: Context,
  id: string,
  includeArchived = false,
  readOnly = false,
) {
  const record = await recordContext(ctx, id, includeArchived, readOnly)
  const { receipt } = record
  const settings = resolveResearchConfiguration(
    researchConfigurationSchema.parse({
      ...JSON.parse(receipt.configuration),
      code: receipt.code,
    }),
    researchLayerOverridesSchema.parse(JSON.parse(receipt.overrides)),
  )
  const fields = (
    await listResolvedProjectProperties(ctx.db, receipt.projectId)
  ).filter(p => settings.properties[p.id]?.isRecordable)
  const policy = await readFeatureIntentPolicy(ctx.db, {
    type: 'layer',
    id: receipt.layerId,
  })
  return { ...record, fields, policy }
}

/** @param receipt Session state. @param current Feature revision. @returns Whether Recorder may edit this record. */
function editableRecord(
  receipt: Pick<Receipt, 'completed'>,
  current: {
    state: { isPublished: boolean }
    retired: boolean
    content: FeatureRevisionContent
  },
): boolean {
  return (
    !receipt.completed &&
    !current.state.isPublished &&
    !current.retired &&
    (!current.content.placement.location ||
      current.content.placement.location.associationVersion.startsWith('recorder:'))
  )
}

/** Authorize a new photo against the same session and Feature rules as a field edit.
 * @param ctx Authenticated contributor. @param id Record identity. @returns Scoped Feature upload command.
 */
export async function recorderPhotoScope(ctx: Context, id: string) {
  const { receipt, current, guard } = await recordContext(ctx, id)
  if (!editableRecord(receipt, current))
    error(403, 'This record is read-only in Recorder')
  // Recheck session and Feature membership inside the revision transaction.
  return {
    featureId: receipt.featureId,
    expectedRevisionId: current.revisionId,
    expectedVersion: current.version,
    guard: sql`(${guard}) AND EXISTS(SELECT 1 FROM fieldResearchSession s
      JOIN feature f ON f.projectId=s.projectId AND f.organisationId=s.organisationId
      JOIN layer l ON l.id=f.layerId AND l.projectId=s.projectId AND l.isArchived=0
      WHERE s.id=${receipt.sessionId} AND s.status!='completed' AND f.id=${receipt.featureId}
        AND f.layerId=${receipt.actualLayerId} AND f.isArchived=0 AND f.isPublished=0)`,
  }
}

/** Remove one pinned gallery membership from an editable field record.
 * @param ctx Authenticated contributor. @param input Observed record version and exact image revision.
 * @returns The refreshed editor after the attributed gallery edit.
 */
export async function deleteRecorderPhoto(
  ctx: Context,
  input: { id: string; revisionId: string; version: number; photoRevision: string },
): Promise<RecorderEditor> {
  const scope = await recorderPhotoScope(ctx, input.id)
  if (
    scope.expectedRevisionId !== input.revisionId ||
    scope.expectedVersion !== input.version
  )
    error(409, 'This record changed. Reopen it before saving.')
  const pin = await ctx.db.get<{
    imageId: string
  }>(sql`SELECT imageId FROM featureRevisionImage
    WHERE featureRevisionId=${input.revisionId} AND imageRevisionId=${input.photoRevision}`)
  if (!pin) error(404, 'Photo is not in this record')
  // Pin the contributor's scope and the observed gallery version inside the removal transaction.
  const removed = await removeAcceptedFeatureImage(ctx.db, {
    featureId: scope.featureId,
    imageId: pin.imageId,
    actorId: ctx.user.id,
    guard: sql`(${scope.guard}) AND EXISTS(SELECT 1 FROM feature WHERE id=${scope.featureId}
      AND currentRevisionId=${input.revisionId} AND revisionVersion=${input.version})`,
  })
  if (removed !== 'removed') error(409, 'This record changed. Reopen it before saving.')
  return readRecorderEditor(ctx, input.id)
}

/** Decode a field without conflating false, zero and unset.
 * @param field Server definition. @param stored Revision field. @returns Editable scalar or option IDs.
 */
function fieldValue(
  field: Property,
  stored?: FeatureRevisionContent['properties'][string],
): RecorderFieldValue {
  if (!stored) return null
  if (field.cardinality === 'many' && field.type === 'classifier')
    return selectedPropertyValueIds(stored.selection)
  if (stored.selection.propertyValueId) return stored.selection.propertyValueId
  const value =
    stored.selection.valueJson ??
    stored.selection.value ??
    stored.translations.en?.value
  if (value == null) return null
  if (field.dataType === 'boolean' || field.component === 'ToggleField')
    return value === 'true'
  if (field.dataType === 'number') return Number(value)
  return value
}

/** Project saved filter values using the same field rules as the editor.
 * @param id Capture identity. @param receipt Feature flags. @param content Current revision. @param fields Configured properties.
 * @returns Values for one record.
 */
function filterRow(
  id: string,
  receipt: Pick<Receipt, 'isDraft' | 'isPendingReview'>,
  content: FeatureRevisionContent,
  fields: Property[],
): RecorderFilterRow {
  const translation = content.translations.en ?? Object.values(content.translations)[0]
  return {
    id,
    title: translation?.title.value ?? 'Record',
    description: translation?.description.value ?? '',
    status: {
      featureType: content.profile.featureType ?? 'object',
      isVisitable: content.profile.visitability.isVisitable,
      isIntangible: content.profile.isIntangible,
      isDraft: Boolean(receipt.isDraft),
      isPendingReview: Boolean(receipt.isPendingReview),
    },
    values: Object.fromEntries(
      fields.map(field => [field.id, fieldValue(field, content.properties[field.id])]),
    ),
  }
}

/** @param fields Configured properties. @returns Compact Recorder field definitions. */
function recorderFields(fields: Property[]): RecorderEditor['fields'] {
  return fields.map(field => ({
    id: field.id,
    key: field.key,
    type: field.type,
    component: field.component,
    dataType:
      field.component === 'ToggleField' && !field.values?.length
        ? 'boolean'
        : (field.dataType ?? 'text'),
    cardinality: field.cardinality ?? 'one',
    dateResolution: field.dateResolution ?? 'day',
    timeMaxHour: field.timeMaxHour ?? 24,
    min: field.min,
    max: field.max,
    i18n: field.i18n ?? {},
    values: (field.values ?? [])
      .toSorted((a, b) => a.rank - b.rank || a.id.localeCompare(b.id))
      .map(option => ({
        icon: option.icon ?? null,
        id: option.id,
        value: option.value ?? option.id,
        i18n: option.i18n ?? {},
      })),
  }))
}

/** @param id Capture ID. @param receipt Scoped record. @param current Current saved revision.
 * @param fields Recordable properties. @returns Editor values without the shared layer catalogue.
 */
function editorSnapshot(
  id: string,
  receipt: Pick<
    Receipt,
    | 'annotation'
    | 'completed'
    | 'archived'
    | 'modifiedAt'
    | 'isDraft'
    | 'isPendingReview'
  >,
  current: Parameters<typeof editableRecord>[1] & {
    revisionId: string
    version: number
  },
  fields: Property[],
): Omit<RecorderEditor, 'types' | 'fields'> {
  return {
    annotation: receipt.annotation ?? '',
    ...filterRow(id, receipt, current.content, fields),
    revisionId: current.revisionId,
    version: current.version,
    modifiedAt: receipt.modifiedAt,
    manageable: editableRecord(receipt, current),
    editable: !receipt.archived && editableRecord(receipt, current),
    photoRevisions: current.content.gallery.order.map(
      imageId => current.content.gallery.entries[imageId].imageRevisionId,
    ),
  }
}

/** Read editable status and all configured fields from the saved Feature revision.
 * @param ctx Authenticated contributor. @param id Shared record. @returns Editor payload.
 */
export async function readRecorderEditor(
  ctx: Context,
  id: string,
): Promise<RecorderEditor> {
  const { receipt, current, fields, policy } = await editorContext(ctx, id, true, true)
  const writable = await ctx.db.get(
    sql`SELECT 1 FROM fieldResearchSession s WHERE s.id=${receipt.sessionId} AND ${researchProjectAccess(ctx, sql`s.projectId`)}`,
  )
  return {
    ...editorSnapshot(id, receipt, current, fields),
    ...(writable ? {} : { editable: false, manageable: false }),
    types: policy.types
      .filter(t => t.enabled !== false)
      .map(t => ({ id: t.id, label: t.label, kind: t.kind })),
    fields: recorderFields(fields),
  }
}

/** Read the session filter catalogue with shared layer definitions and cacheable editor snapshots.
 * @param ctx Authenticated contributor. @param sessionId Shared session identity.
 * @returns Each configured field and type once, together with saved filter values.
 */
export async function readRecorderFilters(
  ctx: Context,
  sessionId: string,
): Promise<RecorderFilterCatalogue> {
  const access = researchProjectReadAccess(ctx, sql`s.projectId`)
  // Apply the same organisation, project and assigned-layer scope used by the editor.
  const rows = await ctx.db.all<
    Pick<
      Receipt,
      | 'annotation'
      | 'projectId'
      | 'layerId'
      | 'code'
      | 'configuration'
      | 'overrides'
      | 'isDraft'
      | 'isPendingReview'
      | 'modifiedAt'
      | 'archived'
      | 'completed'
    > & {
      id: string
      content: string
      revisionId: string
      version: number
      published: number
      retired: number
      canContribute: number
    }
  >(sql`
    SELECT r.id,r.annotation,s.projectId,sl.layerId,s.code,s.configuration,sl.overrides,${researchProjectAccess(ctx, sql`s.projectId`)} canContribute,
      f.isDraft,f.isPendingReview,rev.content,f.modifiedAt,r.archivedAt IS NOT NULL archived,s.status='completed' completed,
      f.currentRevisionId revisionId,f.revisionVersion version,f.isPublished published,
      EXISTS (SELECT 1 FROM featureIdentityOperationMember i WHERE i.featureId=f.id AND i.role='input'
        AND NOT EXISTS (SELECT 1 FROM featureIdentityOperationMember o WHERE o.operationId=i.operationId AND o.featureId=f.id AND o.role='output')) retired
    FROM fieldResearchRecord r JOIN fieldResearchSession s ON s.id=r.sessionId
    JOIN feature f ON f.id=r.featureId AND f.projectId=s.projectId AND f.organisationId=s.organisationId
    JOIN project p ON p.id=s.projectId AND p.isArchived=0
    JOIN organisation o ON o.id=s.organisationId AND o.isArchived=0
    JOIN layer l ON l.id=f.layerId AND l.projectId=s.projectId AND l.isArchived=0
    JOIN fieldResearchSessionLayer sl ON sl.sessionId=s.id AND sl.layerId=coalesce(l.historicalSourceLayerId,l.id)
    JOIN featureRevision rev ON rev.id=f.currentRevisionId AND rev.featureId=f.id
    WHERE s.id=${sessionId} AND s.isArchived=0 AND f.isArchived=0 AND (r.archivedAt IS NULL OR ${researchProjectAccess(ctx, sql`s.projectId`)}) AND ${access}
    ORDER BY r.rowid`)
  if (!rows.length) return { layers: {}, records: [] }
  const properties = await listResolvedProjectProperties(ctx.db, rows[0].projectId)
  const layers = new Map<string, Property[]>()
  const catalogues: RecorderFilterCatalogue['layers'] = Object.create(null)
  const records: RecorderFilterCatalogue['records'] = []
  // Resolve configuration and feature types once for each represented layer.
  for (const row of rows) {
    let configured = layers.get(row.layerId)
    if (!configured) {
      const settings = resolveResearchConfiguration(
        researchConfigurationSchema.parse({
          ...JSON.parse(row.configuration),
          code: row.code,
        }),
        researchLayerOverridesSchema.parse(JSON.parse(row.overrides)),
      )
      configured = properties.filter(
        property => settings.properties[property.id]?.isRecordable,
      )
      layers.set(row.layerId, configured)
      const policy = await readFeatureIntentPolicy(ctx.db, {
        type: 'layer',
        id: row.layerId,
      })
      catalogues[row.layerId] = {
        fields: recorderFields(configured),
        types: policy.types
          .filter(t => t.enabled !== false)
          .map(t => ({ id: t.id, label: t.label, kind: t.kind })),
      }
    }
    const current = {
      content: FeatureRevisionContentSchema.parse(JSON.parse(row.content)),
      version: row.version,
      revisionId: row.revisionId,
      state: { isPublished: Boolean(row.published) },
      retired: Boolean(row.retired),
    }
    records.push({
      ...editorSnapshot(row.id, row, current, configured),
      ...(row.canContribute ? {} : { editable: false, manageable: false }),
      layerId: row.layerId,
    })
  }
  return { records, layers: catalogues }
}

/** Validate and encode one field while retaining other translations.
 * @param field Trusted catalogue definition. @param value Submitted value. @param previous Existing revision field.
 * @returns Revision field or null when cleared.
 */
export function recorderFieldContent(
  field: Property,
  value: RecorderFieldValue,
  previous?: FeatureRevisionContent['properties'][string],
): FeatureRevisionContent['properties'][string] | null {
  const boolean =
    field.dataType === 'boolean' ||
    (field.component === 'ToggleField' && !field.values?.length)
  if (
    !validResearchPropertyDefault(
      boolean ? { ...field, dataType: 'boolean' } : field,
      value,
    )
  )
    error(400, 'Invalid value for ' + field.key)
  if (
    typeof value === 'number' &&
    ((field.min != null && value < field.min) ||
      (field.max != null && value > field.max))
  )
    error(400, 'Value outside limits for ' + field.key)
  if (value == null || value === '' || (Array.isArray(value) && !value.length))
    return null
  const selection = {
    propertyValueId: null as string | null,
    value: null as string | null,
    valueJson: null as string | null,
  }
  const translations = { ...previous?.translations }
  if (Array.isArray(value)) selection.valueJson = encodePropertySelection(value)
  else if (
    !boolean &&
    (field.values?.length ||
      (field.type === 'classifier' && field.dataType !== 'boolean'))
  )
    selection.propertyValueId = String(value)
  else if (isRangeProperty(field))
    selection.valueJson = normalizeRangeValue(field, String(value))
  else if (field.dataType === 'list')
    selection.value = propertyValueRegistry.list.normalize(String(value))
  else if (field.dataType === 'date')
    selection.value = normalizeDate(String(value), field.dateResolution)
  else if (field.dataType === 'link')
    selection.valueJson = normalizeLinkValue(field, String(value))
  else if (
    field.isTranslatable &&
    field.type !== 'classifier' &&
    field.dataType === 'text'
  )
    translations.en = { value: String(value), generated: false }
  else selection.value = String(value)
  const option = (id: string) => {
    const item = field.values?.find(item => item.id === id)
    if (!item) error(400, 'Selected option is unavailable')
    return {
      id,
      value: item.value,
      translations: Object.fromEntries(
        Object.entries(item.i18n ?? {}).map(([locale, row]) => [
          locale,
          { value: row.value ?? '', generated: row.valueGen ?? false },
        ]),
      ),
    }
  }
  return {
    selection: {
      ...selection,
      definition: {
        key: field.key,
        type: field.type,
        component: field.component,
        dataType: field.dataType ?? 'text',
        dateResolution: field.dateResolution ?? 'day',
        timeMaxHour: field.timeMaxHour ?? 24,
        cardinality: field.cardinality ?? 'one',
        presentation: field.presentation ?? 'text',
        min: field.min ?? null,
        max: field.max ?? null,
        audience: field.audience ?? 'public',
        isTranslatable: field.isTranslatable,
        labels: Object.fromEntries(
          Object.entries(field.i18n ?? {}).map(([locale, row]) => [
            locale,
            { value: row.label ?? '', generated: row.labelGen ?? false },
          ]),
        ),
        selectedOption: selection.propertyValueId
          ? option(selection.propertyValueId)
          : null,
        ...(Array.isArray(value) ? { selectedOptions: value.map(option) } : {}),
      },
    },
    translations,
  }
}

/** Save unpublished session work with revision, role, catalogue and policy fences.
 * @param ctx Authenticated contributor. @param input Record identity, inspected version and explicit edits.
 * @param bucket Published map and model storage for validating revised placement.
 * @returns Refreshed editor. @remarks Clearing Draft never publishes the Feature. Published records use the main editorial workflow.
 */
export async function saveRecorderEditor(
  ctx: Context,
  input: RecorderEdit,
  bucket?: RecorderPlacementStorage,
): Promise<RecorderEditor> {
  const {
    receipt,
    current,
    fields,
    policy,
    guard: scope,
  } = await editorContext(ctx, input.id)
  if (!editableRecord(receipt, current))
    error(403, 'This record is read-only in Recorder')
  if (receipt.modifiedAt !== input.modifiedAt)
    error(409, 'This record changed. Reopen it before saving.')
  const { point, placement } = input.placement
    ? await resolveRecorderPlacement(ctx, receipt.sessionId, input.placement, bucket)
    : { point: null, placement: undefined }
  const type = requireFeatureType(policy.types, input.status.featureType)
  const previousLink = current.content.placement.location
  if (previousLink && !placement && type.id !== current.content.profile.featureType) {
    const location = await ctx.db.get<{ kind: string }>(
      sql`SELECT matchingType kind FROM location WHERE id=${previousLink.locationId}`,
    )
    assertRecorderLocationKind(
      location?.kind,
      type,
      current.content.profile.targetContext,
    )
  }
  const catalogue = new Map(fields.map(field => [field.id, field]))
  for (const id of Object.keys(input.values))
    if (!catalogue.has(id)) error(400, 'Field is not included in this session')
  // Hold both workflow flags and the session configuration stable during the content revision.
  const guard = sql`(${scope}) AND EXISTS(SELECT 1 FROM feature WHERE id=${receipt.featureId} AND modifiedAt=${input.modifiedAt} AND isPublished=0 AND isArchived=0 AND layerId=${receipt.actualLayerId})
    AND EXISTS(SELECT 1 FROM fieldResearchSession WHERE id=${receipt.sessionId} AND status!='completed')
    AND NOT EXISTS(SELECT 1 FROM json_each(${JSON.stringify(policy.lineage)}) entry WHERE coalesce((SELECT version FROM featureIntentPolicy WHERE scopeType=json_extract(entry.value,'$.scope.type') AND scopeId=json_extract(entry.value,'$.scope.id')),0)!=json_extract(entry.value,'$.version'))`
  // Compare the observed annotation inside the transaction, including for mixed edits.
  const annotation = input.annotationEdit
  const editGuard = annotation
    ? sql`(${guard}) AND EXISTS(SELECT 1 FROM fieldResearchRecord WHERE id=${input.id}
        AND coalesce(annotation,'')=${annotation.previous})`
    : guard
  const recordWrites = [
    ...(annotation
      ? [
          ctx.db
            .update(fieldResearchRecord)
            .set({ annotation: annotation.value || null })
            .where(eq(fieldResearchRecord.id, input.id)),
        ]
      : []),
    ctx.db
      .update(fieldResearchSession)
      .set({ updatedAt: new Date().toISOString() })
      .where(eq(fieldResearchSession.id, receipt.sessionId)),
  ]
  // An annotation-only save belongs entirely to the receipt and session.
  if (
    annotation &&
    !input.placement &&
    input.title === undefined &&
    input.description === undefined
  ) {
    const saved = filterRow(input.id, receipt, current.content, fields)
    const statusUnchanged = Object.entries(input.status).every(
      ([key, value]) => saved.status[key as keyof RecorderEdit['status']] === value,
    )
    if (
      statusUnchanged &&
      Object.entries(input.values).every(
        ([id, value]) => JSON.stringify(value) === JSON.stringify(saved.values[id]),
      )
    ) {
      const fence = sql`(${editGuard}) AND EXISTS(SELECT 1 FROM feature WHERE id=${receipt.featureId}
        AND currentRevisionId=${input.revisionId} AND revisionVersion=${input.version})`
      if (!(await executeRevisionBatch(ctx.db, fence, recordWrites)))
        error(409, 'This record changed. Reopen it before saving.')
      return readRecorderEditor(ctx, input.id)
    }
  }
  const plan = await prepareFeatureEdit(ctx.db, {
    featureId: receipt.featureId,
    expectedRevisionId: input.revisionId,
    expectedVersion: input.version,
    actorId: ctx.user.id,
    guard: editGuard,
    reason: 'Field research record edited',
    validate: () => [],
    derive: async previous => {
      // Edit the same locale shown on the device and preserve untouched generation flags.
      const translation =
        previous.translations.en ?? Object.values(previous.translations)[0]
      if (input.title !== undefined || input.description !== undefined) {
        if (!translation) error(409, 'Record translation unavailable')
        if (input.title !== undefined && input.title !== translation.title.value)
          translation.title = { value: input.title, generated: false }
        if (
          input.description !== undefined &&
          input.description !== (translation.description.value ?? '')
        )
          translation.description = {
            value: input.description || null,
            generated: false,
          }
      }
      if (placement) {
        previous.placement.geometry = point
          ? { type: 'Point', coordinates: point }
          : { type: 'GeometryCollection', geometries: [] }
        const link = await recorderAssociation(
          ctx.db,
          current.state.organisationId,
          placement,
          previous.placement.geometry,
          type,
          previous.profile.targetContext,
        )
        // Retain the accepted evidence and version for a repeated placement.
        if (
          link?.locationId !== previous.placement.location?.locationId ||
          JSON.stringify(link?.acceptedGeometry) !==
            JSON.stringify(previous.placement.location?.acceptedGeometry)
        )
          previous.placement.location = link
      }
      previous.profile.featureType = type.id
      previous.profile.kind = type.kind ?? (type.id === 'business' ? 'place' : 'object')
      previous.profile.associationRelation =
        type.relation ??
        (previous.profile.kind === 'place' ? 'represents' : 'locatedAt')
      previous.profile.isIntangible = input.status.isIntangible
      if (previous.profile.visitability.isVisitable !== input.status.isVisitable)
        previous.profile.visitability.asOf = input.status.isVisitable
          ? new Date().toISOString().slice(0, 10)
          : null
      previous.profile.visitability.isVisitable = input.status.isVisitable
      for (const [id, value] of Object.entries(input.values)) {
        const encoded = recorderFieldContent(
          catalogue.get(id)!,
          value,
          previous.properties[id],
        )
        if (encoded) previous.properties[id] = encoded
        else delete previous.properties[id]
      }
      return previous
    },
    prepareProjection: ({ previous, content, source }) => {
      const projection = prepareFeatureEditorialProjection(ctx.db, {
        featureId: receipt.featureId,
        previous,
        content,
        source,
        reclassifyRecorderCapture: type.id !== previous.profile.featureType,
        identity: { actorId: ctx.user.id, preserveDraft: input.status.isDraft },
      })
      if (placement) {
        projection.statements.push(
          ctx.db
            .update(fieldResearchRecord)
            .set(placement)
            .where(eq(fieldResearchRecord.id, input.id)),
        )
      }
      projection.statements.push(
        ctx.db
          .update(feature)
          .set({
            isDraft: input.status.isDraft,
            isPendingReview: input.status.isPendingReview,
            modifiedAt: new Date(
              Math.max(Date.now(), Date.parse(input.modifiedAt) + 1),
            ).toISOString(),
          })
          .where(eq(feature.id, receipt.featureId)),
      )
      return projection
    },
  })
  if (
    !plan ||
    !(await executeRevisionBatch(ctx.db, plan.guard, [
      ...plan.statements,
      ...recordWrites,
    ]))
  )
    error(409, 'This record changed. Reopen it before saving.')
  return readRecorderEditor(ctx, input.id)
}

/** Archive, restore or permanently remove a capture under the same permission rules as editing.
 * @param ctx Authenticated contributor. @param input Observed record and requested action.
 * @returns Nothing after the atomic change.
 * @remarks Deletion removes the receipt and archives its unpublished Feature. Immutable Feature history stays available to Hype audit tools.
 */
export async function manageRecorderRecord(
  ctx: Context,
  input: {
    id: string
    action: 'archive' | 'restore' | 'delete'
    revisionId: string
    version: number
  },
): Promise<void> {
  const { receipt, current, guard } = await recordContext(ctx, input.id, true)
  if (!editableRecord(receipt, current))
    error(403, 'This record is read-only in Recorder')
  if (current.revisionId !== input.revisionId || current.version !== input.version)
    error(409, 'The record changed. Refresh and try again.')
  const fence = sql`(${guard}) AND EXISTS(SELECT 1 FROM feature f JOIN fieldResearchSession s ON s.id=${receipt.sessionId}
    WHERE f.id=${receipt.featureId} AND f.currentRevisionId=${input.revisionId} AND f.isArchived=0 AND f.isPublished=0
    AND f.layerId=${receipt.actualLayerId} AND s.status!='completed')`
  const now = new Date().toISOString()
  const plan =
    input.action === 'delete'
      ? await prepareFeatureEdit(ctx.db, {
          featureId: receipt.featureId,
          expectedRevisionId: input.revisionId,
          expectedVersion: input.version,
          actorId: ctx.user.id,
          guard: fence,
          state: { isArchived: true, isPublished: false },
          reason: 'Recorder capture deleted',
          validate: () => [],
          derive: content => content,
        })
      : null
  if (input.action === 'delete' && !plan)
    error(409, 'The record changed. Refresh and try again.')
  // Commit the Feature state, receipt removal and session timestamp together.
  const changed = await executeRevisionBatch(ctx.db, plan?.guard ?? fence, [
    ...(plan?.statements ?? []),
    input.action === 'delete'
      ? ctx.db.delete(fieldResearchRecord).where(eq(fieldResearchRecord.id, input.id))
      : ctx.db
          .update(fieldResearchRecord)
          .set({
            archivedAt: input.action === 'archive' ? now : null,
            archivedBy: input.action === 'archive' ? ctx.user.id : null,
          })
          .where(eq(fieldResearchRecord.id, input.id)),
    ctx.db
      .update(fieldResearchSession)
      .set({ updatedAt: now })
      .where(eq(fieldResearchSession.id, receipt.sessionId)),
  ])
  if (!changed) error(409, 'The record changed. Refresh and try again.')
}
