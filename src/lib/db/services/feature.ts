// FEATURE INTENT
import { assertFeatureIntentPublication } from './featureIntentPolicy'
// NANOID
import { nanoid } from 'nanoid'
// DRIZZLE
import {
  and,
  eq,
  exists,
  gt,
  or,
  sql,
  type InferInsertModel,
  type SQL,
} from 'drizzle-orm'
// DB
import { applyFeatureGalleryPins } from './featureGalleryRead'
import {
  firstOrNull,
  resolveRequiredProbe,
  toOrderByWithLocalizedFields,
  toRelatedRecords,
  transformI18nSafely,
} from '..'
import { delManyRelated, insert, insertManyRelated } from '../crud'
import {
  feature,
  featureI18n,
  organisation,
  featureProperty,
  property,
  featurePropertyI18n,
} from '../schema'
import { featureAuthoringSQL } from './featureAuthoringProjection'
import { featurePresentationPolicySQL } from './featurePresentationPolicy'
import { getFeatureHubFilter } from './hub'
import { retryBusyRead } from './sqlite'
import { featureLocationBrandsSQL } from './locationBrandProjection'
import {
  featureLocationNamesSQL,
  acceptedLocationKindSQL,
} from './locationNameProjection'
import { featureLocationLifecycleSQL } from './locationLifecycleProjection'
import { featureIndoorUnitSQL, projectMappedMarkers } from './featureIndoorProjection'
import { validateFeaturePhoneProperties } from './feature-property-validation'
// MAP
import { createFeatureSpatialIndex } from '#lib/map/featureSpatial.js'
// I18N
import { contentMapToStorage } from '#lib/i18n/contentRecords.js'
import { prepareFeatureFormRelations } from './locationRelations'
// PUBLICATION
import { buildScopedFeatureImagePublication } from './publication.js'
import { executeRevisionBatch, prepareRevisionCheck } from './revisionBatch.js'
import { buildFeatureCommandScopeGuard } from './featureCommandScope.js'
import {
  routeFeatureRevisionPublication,
  featureLegacyPublicationGuard,
} from './featureRevisionPublication'
import { featureRevisionCreationEnabled } from './featureCreationRevision'
import { routeFeatureRevisionArchive } from './featureRevisionArchive'
// TYPES
import type {
  Database,
  Id,
  ListResponse,
  Locale,
  LocaleKey,
  QueryParams,
} from '#lib/types.js'
import type { HubOptsExtended } from '#lib/db/zod/schema/hub.types.js'
import type { Layer } from '#lib/db/zod/schema/layer.types.js'
import type {
  Feature,
  FeatureDB,
  FeatureCommandProbe,
  FeatureDBNew,
  FeatureDBPartial,
  FeatureI18nNew,
  FeatureI18nPartial,
  FeatureProperty,
  NewFeatureProperty,
} from '#lib/db/zod/schema/feature.types.js'

// ═══════════════════════
// TABLE OF CONTENTS
// ═══════════════════════
// 1.1 CRUD :: CREATE
//    - createFeature
//    - createI18n
//
// 1.2 CRUD :: CREATE (RELATED)
//    - createProperties
//    - upsertFeaturePropertyI18n (internal)
//
// 2.1 CRUD :: READ
//    - listFeatures
//    - getFeature
//
// 2.2 CRUD :: READ (PROBES)
//    - probeFeatureQuery
//    - probeFeatureForUpdate
//    - probeFeatureForCommand
//    - resolveFeatureCommandProbe
//
// 2.3 CRUD :: READ (MERGING)
//    - mergeFeatureProperties
//
// 3.1 CRUD :: UPDATE
//    - updateFeatureByIdWithConcurrency
//    - updateFeaturePublishedStateById
//    - updateFeatureArchivedStateById
//
// 3.2 CRUD :: UPDATE (RELATED)
//    - updateI18n
//    - updateProperties
//
// 4. CRUD :: DELETE
//    - No hard delete helpers in this module (intentional)

// ═══════════════════════
// 1.1 CRUD :: CREATE
// ═══════════════════════

/**
 * Creates a new feature row.
 * @param db - The database instance.
 * @param data - The validated core feature payload to persist.
 * @returns The inserted feature row.
 * @remarks
 * Relation rows are created separately so remote handlers can control sequencing,
 * error handling, and authorization around each mutation step.
 */
export const createFeature = async (
  db: Database,
  data: FeatureDBNew,
): Promise<FeatureDB> => {
  if (await featureRevisionCreationEnabled(db))
    throw new Error('Use atomic Feature form creation with session attribution')
  return (await insert(db, feature, {
    ...data,
    spatialIndex: createFeatureSpatialIndex(data.geometry),
    addressMeta: data.addressMeta ?? {},
    isPublished: data.isPublished ?? false,
  })) as FeatureDB
}

/**
 * Creates feature i18n rows for every submitted locale.
 * @param db - The database instance.
 * @param i18n - Locale-keyed feature translations.
 * @param featureId - The parent feature id.
 * @returns The persisted i18n rows.
 * @remarks
 * The remote form owns locale-to-record shaping, so this helper only expands the
 * locale map into related insert records.
 */
export const createI18n = async (
  db: Database,
  i18n: Record<string, FeatureI18nNew>,
  featureId: Id,
) => {
  await assertLegacyFeatureRelations(db, featureId)
  const normalizedI18n = contentMapToStorage(
    i18n as Record<string, FeatureI18nNew>,
  ) as Record<string, FeatureI18nNew>
  return await insertManyRelated(
    db,
    featureI18n,
    toRelatedRecords(
      normalizedI18n,
      'featureId',
      featureId,
      'locale',
    ) as InferInsertModel<typeof featureI18n>[],
    'featureId',
    featureId,
  )
}

// ═══════════════════════
// 1.2 CRUD :: CREATE (RELATED)
// ═══════════════════════

/**
 * Upserts locale-scoped translatable values for a single feature-property row.
 * @param db - The database instance.
 * @param featureId - The parent feature id.
 * @param propertyId - The property id within the composite feature-property key.
 * @param i18n - Locale-keyed property-value translations.
 * @returns Persisted feature-property i18n rows for the target property.
 * @remarks
 * This stays internal because callers should mutate feature-property i18n through
 * `createProperties(...)` or `updateProperties(...)`, not as a standalone workflow.
 */
const upsertFeaturePropertyI18n = async (
  db: Database,
  featureId: Id,
  propertyId: Id,
  i18n: Record<LocaleKey, { value?: string | null; valueGen?: boolean | null }>,
) => {
  const i18nRecords = Object.entries(contentMapToStorage(i18n)).map(
    ([locale, data]) => ({
      featureId,
      propertyId,
      locale,
      value: data.value ?? null,
      valueGen: Boolean(data.valueGen),
    }),
  )

  for (const record of i18nRecords) {
    await db
      .insert(featurePropertyI18n)
      .values(record)
      .onConflictDoUpdate({
        target: [
          featurePropertyI18n.featureId,
          featurePropertyI18n.propertyId,
          featurePropertyI18n.locale,
        ],
        set: {
          value: record.value,
          valueGen: record.valueGen,
        },
      })
  }

  return await db.query.featurePropertyI18n.findMany({
    where: and(
      eq(featurePropertyI18n.featureId, featureId),
      eq(featurePropertyI18n.propertyId, propertyId),
    ),
  })
}

/**
 * Normalizes invalid direct-value payloads that accidentally arrived in `propertyValueId`.
 * @param propertyValueId - Candidate property value id from the caller payload.
 * @param value - Direct property value from the caller payload.
 * @returns Sanitized property linkage fields for persistence.
 */
function normalizeFeaturePropertyLink(
  propertyValueId: string | null | undefined,
  value: string | null | undefined,
): {
  propertyValueId: string | null
  value: string | null
} {
  const normalizedPropertyValueId =
    propertyValueId && propertyValueId !== '' ? propertyValueId : null
  const normalizedValue = value ?? null

  if (normalizedPropertyValueId === 'true' || normalizedPropertyValueId === 'false') {
    return {
      propertyValueId: null,
      value: normalizedValue ?? normalizedPropertyValueId,
    }
  }

  return {
    propertyValueId: normalizedPropertyValueId,
    value: normalizedValue,
  }
}

/**
 * Logs feature-property persistence diagnostics with a stable prefix for filtering.
 * @param stage - DB persistence stage being inspected.
 * @param payload - Debug payload for the current property operation.
 * @returns Nothing.
 */
function logFeaturePropertyPersistenceDebug(
  stage: string,
  payload: Record<string, unknown>,
): void {
  console.info(`[IMPORT_PROPERTY_DEBUG] db:${stage}`, payload)
}

/**
 * Creates feature-property rows and any submitted translatable value rows.
 * @param db - The database instance.
 * @param featureId - The parent feature id.
 * @param properties - The submitted feature-property payloads.
 * @returns The hydrated persisted feature-property rows.
 * @remarks
 * Feature-property rows use a composite key of `(featureId, propertyId)`, so inserts
 * are implemented as upserts to keep create flows idempotent.
 */
export const createProperties = async (
  db: Database,
  featureId: Id,
  properties: NewFeatureProperty[],
) => {
  await assertLegacyFeatureRelations(db, featureId)
  properties = await validateFeaturePhoneProperties(db, properties)
  if (properties.length > 0) {
    for (const propertyRow of properties) {
      const normalizedLink = normalizeFeaturePropertyLink(
        propertyRow.propertyValueId ?? null,
        propertyRow.value ?? null,
      )
      const propertyToInsert = {
        featureId,
        propertyId: propertyRow.propertyId,
        value: normalizedLink.value,
        valueJson: propertyRow.valueJson ?? null,
        propertyValueId: normalizedLink.propertyValueId,
      }

      logFeaturePropertyPersistenceDebug('create:upsert-property', {
        featureId,
        propertyId: propertyRow.propertyId,
        inputPropertyValueId: propertyRow.propertyValueId ?? null,
        inputValue: propertyRow.value ?? null,
        normalizedPropertyValueId: normalizedLink.propertyValueId,
        normalizedValue: normalizedLink.value,
        i18nLocales: propertyRow.i18n ? Object.keys(propertyRow.i18n) : [],
      })

      await db
        .insert(featureProperty)
        .values(propertyToInsert)
        .onConflictDoUpdate({
          target: [featureProperty.featureId, featureProperty.propertyId],
          set: {
            value: propertyToInsert.value,
            valueJson: propertyToInsert.valueJson,
            propertyValueId: propertyToInsert.propertyValueId,
          },
        })

      if (propertyRow.i18n) {
        await upsertFeaturePropertyI18n(
          db,
          featureId,
          propertyRow.propertyId,
          propertyRow.i18n as Record<
            LocaleKey,
            { value?: string | null; valueGen?: boolean | null }
          >,
        )
      }
    }
  }

  return await db.query.featureProperty.findMany({
    where: eq(featureProperty.featureId, featureId),
    with: {
      i18n: true,
      property: {
        with: {
          i18n: true,
          values: { with: { i18n: true } },
        },
      },
      propertyValue: {
        with: { i18n: true },
      },
    },
  })
}

// ═══════════════════════
// 2.1 CRUD :: READ
// ═══════════════════════

/**
 * Lists features with optional relation hydration and paginated metadata.
 * @param db - The database instance.
 * @param withRelations - Optional Drizzle relation graph to hydrate.
 * @param conditions - SQL conditions already normalized by API services.
 * @param opts - Hub request scope used to apply hub-level filtering.
 * @param pagination - Optional bounded page or cursor.
 * @param sorting - Stable field and direction for ordering.
 * @param query - Text filters, locale, ID-only projection and already-authorized saved preview intent.
 * @returns A paginated feature row result.
 */
export const listFeatures = async <TRow extends Record<string, unknown> = FeatureDB>(
  db: Database,
  withRelations: Record<string, boolean | object> = {},
  conditions: SQL<unknown>[] = [],
  opts: HubOptsExtended,
  pagination?: {
    limit?: number | null
    offset?: number | null
    afterId?: string
    afterValue?: string | number | null
  },
  sorting?: { sortBy?: string | null; sortOrder?: 'asc' | 'desc' | null },
  query?: {
    q?: string | null
    filtersToApply?: QueryParams
    locale?: Locale
    /** Return only traversal identities; never hydrate relation graphs or projections. */
    idsOnly?: boolean
    /** Saved preview intent authorized by the API before this read. */
    publicationPreview?: boolean
  },
): Promise<ListResponse<TRow>> => {
  const startedAt = Date.now()
  const allConditions = [...conditions]
  const hubFilter = getFeatureHubFilter(db, opts)

  if (hubFilter) {
    allConditions.push(hubFilter)
  }

  if (query?.q) {
    const search = query.q.toLowerCase()
    const i18nSearchConditions: SQL<unknown>[] = [
      sql`lower("featureI18n"."title") like ${`%${search}%`}`,
      sql`("featureI18n"."description" IS NOT NULL AND lower("featureI18n"."description") like ${`%${search}%`})`,
      sql`("featureI18n"."displayAddress" IS NOT NULL AND lower("featureI18n"."displayAddress") like ${`%${search}%`})`,
    ]
    const combinedConditions = or(...i18nSearchConditions)
    if (combinedConditions) {
      allConditions.push(
        exists(
          db
            .select({ featureId: featureI18n.featureId })
            .from(featureI18n)
            .where(and(eq(featureI18n.featureId, feature.id), combinedConditions)),
        ),
      )
    }
  }

  const sortBy = sorting?.sortBy || 'modifiedAt'
  const sortOrder = sorting?.sortOrder || 'desc'
  // Keep cursor predicates page-local so totals always describe the complete query.
  const pageConditions = [...allConditions]
  if (pagination?.afterId && pagination.afterValue === undefined)
    pageConditions.push(gt(feature.id, pagination.afterId))
  const orderBy = toOrderByWithLocalizedFields({
    conditions: pageConditions,
    cursor:
      pagination?.afterId && pagination.afterValue !== undefined
        ? { id: pagination.afterId, value: pagination.afterValue }
        : undefined,
    db,
    locale: query?.locale,
    sortBy,
    sortOrder,
    fallbackColumn: feature.modifiedAt,
    baseTable: feature,
    localizedSortColumns: {
      title: featureI18n.title,
      description: featureI18n.description,
      displayAddress: featureI18n.displayAddress,
    },
    i18nTable: featureI18n,
    parentIdColumn: feature.id,
    foreignKeyColumn: featureI18n.featureId,
    localeColumn: featureI18n.locale,
  })
  const whereClause = pageConditions.length > 0 ? and(...pageConditions) : undefined
  const countWhereClause = allConditions.length > 0 ? and(...allConditions) : undefined
  const pageLimit = pagination?.limit ?? undefined

  const pageRows = (await retryBusyRead(() =>
    db.query.feature.findMany({
      columns: query?.idsOnly ? { id: true } : undefined,
      with: query?.idsOnly ? {} : withRelations,
      extras: query?.idsOnly
        ? undefined
        : {
            locationBrands: featureLocationBrandsSQL().as('locationBrands'),
            locationNames: featureLocationNamesSQL().as('locationNames'),
            locationKind: acceptedLocationKindSQL().as('locationKind'),
            authoring: featureAuthoringSQL().as('authoring'),
            locationLifecycle: featureLocationLifecycleSQL().as('locationLifecycle'),
            indoorUnitId: featureIndoorUnitSQL().as('indoorUnitId'),
          },
      where: whereClause,
      limit: pageLimit === undefined ? undefined : pageLimit + 1,
      offset: pagination?.offset ?? undefined,
      orderBy,
    }),
  )) as unknown as TRow[]
  await projectMappedMarkers(db, pageRows)
  const data = await applyFeatureGalleryPins(
    db,
    pageLimit === undefined ? pageRows : pageRows.slice(0, pageLimit),
    {
      publishedOnly: !opts.isAdminRequest,
      publicationPreview: query?.publicationPreview,
    },
  )
  const countQuery = db.select({ count: sql<number>`count(*)` }).from(feature)
  const totalRows = await retryBusyRead(() =>
    countWhereClause ? countQuery.where(countWhereClause) : countQuery,
  )
  const totalCount = Number(totalRows[0]?.count || 0)
  const offset = pagination?.offset ?? 0
  const hasMore = pageLimit === undefined ? false : pageRows.length > pageLimit

  return {
    data,
    limit: pagination?.limit ?? undefined,
    offset,
    totalCount,
    hasMore,
    nextOffset: hasMore ? offset + data.length : null,
    sortBy,
    sortOrder,
    appliedFilters: query?.filtersToApply,
    q: query?.q ?? undefined,
    durationMs: Date.now() - startedAt,
  }
}

/**
 * Loads a single feature with optional relation hydration.
 * @param db - The database instance.
 * @param withRelations - Optional Drizzle relation graph to hydrate.
 * @param conditions - SQL conditions already normalized by API services.
 * @param opts - Hub request scope used to apply hub-level filtering.
 * @param galleryOptions - Saved preview intent, authorized by the API before this read.
 * @returns The matching feature row or `undefined`.
 * @remarks
 * The loaded row intentionally keeps raw relation arrays. Response/profile shaping
 * happens in the API service layer.
 */
export const getFeature = async <TRow extends Record<string, unknown> = FeatureDB>(
  db: Database,
  withRelations: Record<string, boolean | object> = {},
  conditions: SQL<unknown>[] = [],
  opts: HubOptsExtended,
  galleryOptions: { publicationPreview?: boolean } = {},
): Promise<TRow | undefined> => {
  const allConditions = [...conditions]
  const hubFilter = getFeatureHubFilter(db, opts)

  if (hubFilter) {
    allConditions.push(hubFilter)
  }

  const row = (await retryBusyRead(() =>
    db.query.feature.findFirst({
      with: withRelations,
      extras: {
        presentationPolicy: featurePresentationPolicySQL().as('presentationPolicy'),
        locationBrands: featureLocationBrandsSQL().as('locationBrands'),
        locationNames: featureLocationNamesSQL().as('locationNames'),
        locationKind: acceptedLocationKindSQL().as('locationKind'),
        authoring: featureAuthoringSQL().as('authoring'),
        locationLifecycle: featureLocationLifecycleSQL().as('locationLifecycle'),
        indoorUnitId: featureIndoorUnitSQL().as('indoorUnitId'),
      },
      where: allConditions.length > 0 ? and(...allConditions) : undefined,
    }),
  )) as unknown as TRow | undefined
  if (row) await projectMappedMarkers(db, [row])
  return row
    ? (
        await applyFeatureGalleryPins(db, [row], {
          publishedOnly: !opts.isAdminRequest,
          publicationPreview: galleryOptions.publicationPreview,
        })
      )[0]
    : undefined
}

// ═══════════════════════
// 2.2 CRUD :: READ (PROBES)
// ═══════════════════════

/**
 * Loads the minimal persisted feature state required for guarded read authorization.
 * @param db - The database instance.
 * @param params - Lookup params containing a feature reference.
 * @returns The minimal authorization probe or `null`.
 * @remarks
 * Probe reads stay intentionally small so authorization can run before a full relation
 * graph is loaded.
 */
export const probeFeatureQuery = async (
  db: Database,
  params: { ref?: string; refKey?: string | null },
) => {
  if (!params.ref) return null
  const featureRef = params.ref

  return firstOrNull(
    await retryBusyRead(() =>
      db
        .select({
          id: feature.id,
          organisationId: feature.organisationId,
          projectId: feature.projectId,
          layerId: feature.layerId,
          resourceHubId: organisation.hubId,
          isDraft: feature.isDraft,
          isPublished: feature.isPublished,
          isArchived: feature.isArchived,
        })
        .from(feature)
        .innerJoin(organisation, eq(feature.organisationId, organisation.id))
        .where(eq(feature.id, featureRef))
        .limit(1),
    ),
  )
}

/**
 * Loads the minimal persisted feature state required for guarded updates.
 * @param db - The database instance.
 * @param featureId - The feature id to probe.
 * @returns The minimal update probe or `null`.
 * @remarks
 * This adds concurrency and field-level state needed by form submissions without
 * loading the full admin relation graph.
 */
export const probeFeatureForUpdate = async (db: Database, featureId: Id) => {
  return firstOrNull(
    await retryBusyRead(() =>
      db
        .select({
          id: feature.id,
          organisationId: feature.organisationId,
          projectId: feature.projectId,
          layerId: feature.layerId,
          featureType: feature.featureType,
          kind: feature.kind,
          targetContext: feature.targetContext,
          associationRelation: feature.associationRelation,

          contributorId: feature.contributorId,
          geometry: feature.geometry,
          addressMeta: feature.addressMeta,
          isPublished: feature.isPublished,
          isArchived: feature.isArchived,
          isIntangible: feature.isIntangible,
          isVisitable: feature.isVisitable,
          isPendingReview: feature.isPendingReview,
          modifiedAt: feature.modifiedAt,
          resourceHubId: organisation.hubId,
        })
        .from(feature)
        .innerJoin(organisation, eq(feature.organisationId, organisation.id))
        .where(eq(feature.id, featureId))
        .limit(1),
    ),
  )
}

/**
 * Loads the minimal persisted feature state required for guarded commands.
 * @param db - The database instance.
 * @param featureId - The feature id to probe.
 * @returns The minimal command probe or `null`.
 */
export const probeFeatureForCommand = async (db: Database, featureId: Id) => {
  const record = await probeFeatureQuery(db, {
    ref: featureId,
    refKey: 'id',
  })
  if (!record) return null

  return {
    id: record.id,
    organisationId: record.organisationId,
    projectId: record.projectId,
    layerId: record.layerId,
    resourceHubId: record.resourceHubId,
  }
}

/**
 * Resolves a command probe or delegates to a caller-provided not-found handler.
 * @param db - The database instance.
 * @param featureId - The feature id to resolve.
 * @param onNotFound - Callback invoked when the feature cannot be probed.
 * @returns The resolved command probe or the callback result.
 */
export const resolveFeatureCommandProbe = async <T>(
  db: Database,
  featureId: Id,
  onNotFound: () => T,
) => {
  const probed = await probeFeatureForCommand(db, featureId)
  return resolveRequiredProbe(probed, onNotFound)
}

// ═══════════════════════
// 2.3 CRUD :: READ (MERGING)
// ═══════════════════════

/**
 * Merges feature-property rows with currently visible layer-property definitions.
 * @param featureData - The feature entity to extend.
 * @param layerData - The layer relation graph providing visibility rules.
 * @returns The feature with its visible property set normalized.
 * @remarks
 * Legacy consumers still expect invisible layer properties to be removed and missing
 * visible ones to be synthesized. That compatibility behavior is kept here until the
 * old loaders are fully deleted.
 */
export const mergeFeatureProperties = (
  featureData: Feature,
  layerData: Layer,
): Feature => {
  if (!featureData.properties) {
    featureData.properties = []
  }

  const visibleLayerProperties = new Map()
  layerData.properties?.forEach(layerProperty => {
    if (layerProperty.isVisible || layerProperty.property?.audience === 'internal') {
      visibleLayerProperties.set(layerProperty.propertyId, layerProperty)
    }
  })

  featureData.properties = featureData.properties.filter(featureProperty =>
    visibleLayerProperties.has(featureProperty.propertyId),
  )

  const existingPropertyIds = new Set(
    featureData.properties.map(propertyRow => propertyRow.propertyId),
  )

  visibleLayerProperties.forEach((layerProperty, propertyId) => {
    if (existingPropertyIds.has(propertyId)) return

    const propertyDefinition = layerProperty.property
    if (propertyDefinition && typeof propertyDefinition.i18n !== 'object') {
      propertyDefinition.i18n = transformI18nSafely(propertyDefinition.i18n)
    }

    featureData.properties.push({
      id: nanoid(12),
      featureId: featureData.id,
      propertyId,
      value: null,
      propertyValueId: null,
      property: propertyDefinition,
      propertyValue: undefined,
    } as FeatureProperty)
  })

  return featureData
}

// ═══════════════════════
// 3.1 CRUD :: UPDATE
// ═══════════════════════

/**
 * Updates a feature only when the caller's concurrency token still matches.
 * @param db - The database instance.
 * @param params - The target feature id, current `modifiedAt`, and update payload.
 * @returns The updated feature row or `undefined` when the write is stale.
 * @remarks
 * Feature form writes must use optimistic concurrency so the remote layer can reject
 * stale admin edits without guessing whether another mutation already won.
 */
export const updateFeatureByIdWithConcurrency = async (
  db: Database,
  params: {
    id: Id
    updatedAt: string
    data: FeatureDBPartial
  },
): Promise<FeatureDB | undefined> => {
  // Content writes cannot race revision enrollment; ancestry-only reassignment remains a live control.
  const identityOnly = Object.keys(params.data).every(key =>
    ['layerId', 'projectId', 'organisationId'].includes(key),
  )
  const revisionGuard = identityOnly
    ? sql`1`
    : await featureLegacyPublicationGuard(db, params.id)
  const [updated] = await db
    .update(feature)
    // Persist geometry and its derived memberships together; triggers update lookup rows.
    .set({
      ...params.data,
      ...(params.data.geometry === undefined
        ? {}
        : { spatialIndex: createFeatureSpatialIndex(params.data.geometry) }),
    })
    .where(
      and(
        eq(feature.id, params.id),
        eq(feature.modifiedAt, params.updatedAt),
        revisionGuard,
      ),
    )
    .returning()

  return updated as FeatureDB | undefined
}

/**
 * Toggles persisted feature publish state and updates publisher metadata.
 * @remarks Publishing commits Feature state and eligible image-policy writes atomically.
 * Both states recheck authorized ancestry; role grants are not re-read in the transaction.
 * @param db - The database instance.
 * @param params - The target feature id, next publish state, and optional publisher id.
 * @param params.expectedScope - Persisted ancestry used to authorize the command.
 * @returns The updated row, or `undefined` for missing, moved or skipped targets.
 */
export const updateFeaturePublishedStateById = async (
  db: Database,
  params: {
    id: Id
    expectedScope: Omit<FeatureCommandProbe, 'id'>
    state: boolean
    publisherId?: Id | null
  },
): Promise<FeatureDB | undefined> => {
  if (params.state) await assertFeatureIntentPublication(db, params.id)
  const revision = await routeFeatureRevisionPublication(db, {
    featureId: params.id,
    actorId: params.publisherId ?? 'system:feature-publication',
    state: params.state,
    guard: buildFeatureCommandScopeGuard(db, params.id, params.expectedScope),
  })
  if (revision !== 'legacy')
    return revision === 'updated'
      ? ((await db.select().from(feature).where(eq(feature.id, params.id)).get()) as
          | FeatureDB
          | undefined)
      : undefined
  const updateState = db
    .update(feature)
    .set({
      isPublished: params.state,
      publishedAt: params.state ? new Date().toISOString() : null,
      publisherId: params.state ? (params.publisherId ?? null) : null,
    })
    .where(eq(feature.id, params.id))
    .returning()

  // Recheck authorized ancestry for both states; assert the write before image policy runs.
  const results = await executeRevisionBatch(
    db,
    and(
      buildFeatureCommandScopeGuard(db, params.id, params.expectedScope),
      await featureLegacyPublicationGuard(db, params.id),
    )!,
    [
      updateState,
      prepareRevisionCheck(db, sql`changes() = 1`),
      ...(params.state
        ? await buildScopedFeatureImagePublication(
            db,
            { kind: 'feature', id: params.id },
            params.publisherId,
          )
        : []),
    ],
  )
  return results ? (results[0] as FeatureDB[])[0] : undefined
}

/**
 * Toggles persisted feature archived state.
 * @param db - The database instance.
 * @param params - The target feature id and next archived state.
 * @param params.expectedScope Persisted ancestry used to authorize the command.
 * @param params.actorId Actor attributed to the archive or restore revision.
 * @returns Updated Feature, or undefined for a missing, moved or skipped target.
 * @remarks Lifecycle storage records an attributed revision. Scope is rechecked in the transaction; role grants are not re-read.
 */
export const updateFeatureArchivedStateById = async (
  db: Database,
  params: {
    id: Id
    expectedScope: Omit<FeatureCommandProbe, 'id'>
    state: boolean
    actorId: string
  },
): Promise<FeatureDB | undefined> => {
  // Enrolled Features require attributed history before their projection can change.
  const routed = await routeFeatureRevisionArchive(db, {
    featureId: params.id,
    actorId: params.actorId,
    state: params.state,
    guard: buildFeatureCommandScopeGuard(db, params.id, params.expectedScope),
  })
  if (routed !== 'legacy') {
    if (routed === 'stale') return undefined
    return (await db.select().from(feature).where(eq(feature.id, params.id)).get()) as
      | FeatureDB
      | undefined
  }
  const [updated] = await db
    .update(feature)
    .set({
      isArchived: params.state,
    })
    .where(
      and(
        eq(feature.id, params.id),
        buildFeatureCommandScopeGuard(db, params.id, params.expectedScope),
      ),
    )
    .returning()

  return updated as FeatureDB | undefined
}

// ═══════════════════════
// 3.2 CRUD :: UPDATE (RELATED)
// ═══════════════════════

/**
 * Upserts submitted feature locales while retaining omitted translations.
 * @param db - The database instance.
 * @param i18n - Locale-keyed feature translations.
 * @param featureId - The parent feature id.
 * @returns The persisted i18n rows.
 * @remarks
 * Omitted locale entries and fields are retained for older clients. Explicit empty
 * strings clear values without discarding verification metadata in other locales.
 */
export const updateI18n = async (
  db: Database,
  i18n: Record<string, FeatureI18nPartial>,
  featureId: Id,
) => {
  const guard = await featureLegacyPublicationGuard(db, featureId)
  const queries = prepareFeatureFormRelations(db, featureId, guard, i18n)
  if (queries.length && !(await executeRevisionBatch(db, guard, queries)))
    throw new Error('Feature translations require a revision draft')
  return db.select().from(featureI18n).where(eq(featureI18n.featureId, featureId))
}

/**
 * Refuses obsolete direct relation helpers for identities owned by the revision workflow.
 * @param db Request database.
 * @param featureId Target identity.
 * @returns Nothing when the legacy writer is eligible.
 * @remarks Migration 0186 also fences enrollment racing a legacy write. New callers must use
 * complete form drafts or an attributed accepted-capture transaction, never these helpers.
 */
async function assertLegacyFeatureRelations(
  db: Database,
  featureId: string,
): Promise<void> {
  const guard = await featureLegacyPublicationGuard(db, featureId)
  if (!(await db.get(sql`SELECT 1 AS eligible WHERE ${guard}`)))
    throw new Error('Feature relations require a revision draft')
}

/**
 * Synchronizes feature-property rows against the submitted property set.
 * @param db - The database instance.
 * @param properties - The submitted feature-property payloads.
 * @param featureId - The parent feature id.
 * @returns The hydrated persisted feature-property rows.
 * @remarks
 * Any property omitted from submission is deleted so the persisted relation set stays
 * identical to the form payload.
 */
export const updateProperties = async (
  db: Database,
  properties: Array<NewFeatureProperty | FeatureProperty>,
  featureId: Id,
) => {
  await assertLegacyFeatureRelations(db, featureId)
  properties = await validateFeaturePhoneProperties(db, properties)
  const existingProperties = await db
    .select({ propertyId: featureProperty.propertyId })
    .from(featureProperty)
    .where(eq(featureProperty.featureId, featureId))

  const existingPropertyIds = new Set(
    existingProperties.map(propertyRow => propertyRow.propertyId),
  )
  const incomingPropertyIds = new Set(
    properties.map(propertyRow => propertyRow.propertyId),
  )
  const internal = await db.query.property.findMany({
    where: eq(property.audience, 'internal'),
  })
  const internalIds = new Set(internal.map(row => row.id))
  const propertyIdsToDelete = [...existingPropertyIds].filter(
    propertyId => !incomingPropertyIds.has(propertyId) && !internalIds.has(propertyId),
  )

  if (propertyIdsToDelete.length > 0) {
    await delManyRelated(
      db,
      featurePropertyI18n,
      featurePropertyI18n.featureId,
      featureId,
      featurePropertyI18n.propertyId,
      propertyIdsToDelete,
    )

    await delManyRelated(
      db,
      featureProperty,
      featureProperty.featureId,
      featureId,
      featureProperty.propertyId,
      propertyIdsToDelete,
    )
  }

  for (const propertyRow of properties) {
    const normalizedLink = normalizeFeaturePropertyLink(
      propertyRow.propertyValueId ?? null,
      propertyRow.value ?? null,
    )
    const propertyToUpsert = {
      featureId,
      propertyId: propertyRow.propertyId,
      value: normalizedLink.value,
      valueJson: propertyRow.valueJson ?? null,
      propertyValueId: normalizedLink.propertyValueId,
    }

    logFeaturePropertyPersistenceDebug('update:upsert-property', {
      featureId,
      propertyId: propertyRow.propertyId,
      inputPropertyValueId: propertyRow.propertyValueId ?? null,
      inputValue: propertyRow.value ?? null,
      normalizedPropertyValueId: normalizedLink.propertyValueId,
      normalizedValue: normalizedLink.value,
      i18nLocales: propertyRow.i18n ? Object.keys(propertyRow.i18n) : [],
    })

    await db
      .insert(featureProperty)
      .values(propertyToUpsert)
      .onConflictDoUpdate({
        target: [featureProperty.featureId, featureProperty.propertyId],
        set: {
          value: propertyToUpsert.value,
          valueJson: propertyToUpsert.valueJson,
          propertyValueId: propertyToUpsert.propertyValueId,
        },
      })

    if (propertyRow.i18n) {
      await upsertFeaturePropertyI18n(
        db,
        featureId,
        propertyRow.propertyId,
        propertyRow.i18n as Record<
          LocaleKey,
          { value?: string | null; valueGen?: boolean | null }
        >,
      )
    } else {
      await db
        .delete(featurePropertyI18n)
        .where(
          and(
            eq(featurePropertyI18n.featureId, featureId),
            eq(featurePropertyI18n.propertyId, propertyRow.propertyId),
          ),
        )
    }
  }

  return await db.query.featureProperty.findMany({
    where: eq(featureProperty.featureId, featureId),
    with: {
      i18n: true,
      property: {
        with: {
          i18n: true,
          values: { with: { i18n: true } },
        },
      },
      propertyValue: {
        with: { i18n: true },
      },
    },
  })
}

// ═══════════════════════
// 4. CRUD :: DELETE
// ═══════════════════════
// No hard delete helpers in this module by design.
