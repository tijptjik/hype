import { automaticMetadataForForm } from '#lib/i18n/automaticSchema.js'
// CONTENT LOCALE ADAPTERS
import { adaptContentMap, canonicalContentTag } from '#lib/i18n/contentRecords.js'
import { browser } from '$app/env'
import { goto } from '$app/navigation'
// PROPERTY CONTRACT
import { isRangeProperty } from '#lib/properties/range.js'
import { hasDurableAccount, requestAccountUpgrade } from '#lib/auth/upgrade.js'
import type { Point } from 'geojson'
import type { ResourceViewCtx } from '#lib/context/resourceView.svelte.js'
import type { OmniCtx } from '#lib/context/omni.svelte.js'
import type { FeatureFieldSectionItem } from '#lib/bits/patterns/forms/formFeatureFieldsSection/index.js'
import { sortFeatureProperties } from '#lib/client/services/property.js'
import { upsertNewFeatureDraft } from '#lib/client/services/task.js'
import { NewFeatureMode, OmniMode } from '#lib/enums.js'
import type {
  Feature,
  FeatureFormInput,
  FeatureProperty,
} from '#lib/db/zod/schema/feature.types.js'
import type { Layer } from '#lib/db/zod/schema/layer.types.js'
import type { CurrentUser, UserProfile } from '#lib/db/zod/schema/user.types.js'
import type { SessionUser, UserRoleDisco } from '#lib/types.js'
// PROPERTY SELECTION
import {
  isMultiSelectProperty,
  encodePropertySelection,
  displayPropertyValueIds,
} from '#lib/properties/selection.js'

// +++ Table Of Contents
// ═══════════════════════
// TABLE OF CONTENTS
// ═══════════════════════
//
// 0. NEW FEATURE FLOW
// - initAddNewFeature
//
// 1. FORM SHAPING
// - toEmptyFeatureFormInput
// - toFeatureFormInput
// - getProgrammaticFeatureInputEntries
//
// 2. USER PROJECTIONS
// - toCurrentContributorUser
// - toCurrentAuthorizationUser
//
// 3. PROPERTY PROJECTIONS
// - toLayerBackedFeatureProperties
// - getNonTranslatableFeatureFieldItems
// - getTranslatableSpecifierProperties
// ---

export const DEFAULT_NEW_FEATURE_COORDINATES: [number, number] = [
  114.1693671540923, 22.319307515052614,
]
type InitAddNewFeatureOptions = {
  place?: import('#lib/context/featureDraft.svelte.js').PlaceSelection
  navigateToRoute?: boolean
  getMapCenter?: () => [number, number] | null
}

function sanitizeFeaturePropertyValueId(
  propertyValueId: string | null | undefined,
): string {
  if (propertyValueId === 'true' || propertyValueId === 'false') {
    return ''
  }

  return propertyValueId ?? ''
}

// ---
/********************
 *  0. NEW FEATURE FLOW
 ************/
// +++ New Feature Flow

/**
 * Stops the originating UI event so the shared new-feature flow can take over
 * without triggering any competing click navigation.
 * @param event Optional trigger event from the originating UI control.
 * @returns Nothing.
 */
function stopNewFeatureTriggerEvent(event?: Event | null): void {
  event?.preventDefault()
  event?.stopPropagation()
}

/**
 * Resolves the next visible step for an in-progress new-feature draft.
 * @param newFeature Current in-memory draft payload.
 * @returns The modal or card state that should be shown next.
 */
function getNewFeatureEntryMode(
  newFeature: ResourceViewCtx['draft']['current'],
): NewFeatureMode {
  if (!newFeature?.layerId) {
    return NewFeatureMode.parents
  }

  const coordinates = (newFeature.feature?.geometry as Point | undefined)?.coordinates
  if (!coordinates) {
    return NewFeatureMode.location
  }

  const hasDisplayAddress = Object.values(newFeature.feature?.i18n ?? {}).some(locale =>
    Boolean(locale?.displayAddress?.trim()),
  )

  return hasDisplayAddress ? NewFeatureMode.card : NewFeatureMode.location
}

/**
 * Initializes the add-feature flow from the current active layer selection.
 * @param appCtx App context containing active layer state and new-feature setters.
 * @param omniCtx Omni context controlling the global creation mode.
 * @param event Optional triggering UI event.
 * @param options Flow bootstrap options.
 * @returns Nothing.
 * @remarks Contributions require a durable account. Guarding the shared entry
 * point keeps direct routes and all creation controls aligned with the server.
 */
export const initAddNewFeature = async (
  appCtx: ResourceViewCtx,
  omniCtx: OmniCtx,
  event?: Event | null,
  options: InitAddNewFeatureOptions = {},
): Promise<void> => {
  stopNewFeatureTriggerEvent(event)

  if (!hasDurableAccount(appCtx.account.user)) {
    requestAccountUpgrade('contribution', browser ? window.location.href : undefined)
    return
  }

  const activeLayers = appCtx.scope.prisms.layer
  const singleActiveLayer =
    activeLayers.length === 1 ? appCtx.cache.layer.get(activeLayers[0]) : null
  const { navigateToRoute = true } = options

  omniCtx.setMode(OmniMode.newFeature)

  // Let the existing map chooser persist the selected place with its target layer.
  if (options.place && !appCtx.draft.current) appCtx.draft.startFromPlace(options.place)
  if (appCtx.draft.current) {
    if (!appCtx.draft.mode) {
      appCtx.draft.setMode(getNewFeatureEntryMode(appCtx.draft.current))
    }

    if (navigateToRoute) {
      await goto('/features/new')
    }

    return
  }

  if (activeLayers.length === 1) {
    if (singleActiveLayer) {
      const hierarchy = await appCtx.getHierarchy(singleActiveLayer)
      appCtx.draft.set({
        organisationId: hierarchy.organisation?.id,
        projectId: hierarchy.project?.id,
        layerId: hierarchy.layer?.id,
        feature: {
          organisationId: hierarchy.organisation?.id,
          projectId: hierarchy.project?.id,
          layerId: hierarchy.layer?.id,
          geometry: {
            type: 'Point',
            coordinates: options.getMapCenter?.() ?? DEFAULT_NEW_FEATURE_COORDINATES,
          },
        },
      })
      const draft = await upsertNewFeatureDraft(appCtx.draft.current ?? {})
      appCtx.draft.update({
        taskId: draft.task.id,
        featureId: draft.featureId ?? undefined,
        organisationId: draft.organisationId,
        projectId: draft.projectId,
        layerId: draft.layerId,
        feature: {
          organisationId: draft.organisationId,
          projectId: draft.projectId,
          layerId: draft.layerId,
        },
      })
      // Trigger the GeoLocation modal directly.
      appCtx.draft.setMode(NewFeatureMode.location)
    }
  } else {
    // If multiple layers are active, dispatch event to show the layer selection modal.
    appCtx.draft.setMode(NewFeatureMode.parents)
  }

  if (navigateToRoute) {
    await goto('/features/new')
  }
}

// ---
/********************
 *  1. FORM SHAPING
 ************/
// +++ Form Shaping

/**
 * Creates the default form payload for a new feature draft.
 * @returns An empty feature form input with default geometry and i18n structure.
 */
export function toEmptyFeatureFormInput(): FeatureFormInput {
  return {
    meta: {
      mode: 'create',
      isAdminRequest: true,
    },
    data: {
      organisationId: '',
      projectId: '',
      layerId: '',
      contributorId: null,
      geometry: {
        type: 'Point',
        coordinates: DEFAULT_NEW_FEATURE_COORDINATES,
      },
      addressMeta: {},
      isIntangible: false,
      isVisitable: true,
      isPendingReview: false,
      i18n: {
        en: {
          title: '',
          titleGen: false,
          description: '',
          descriptionGen: false,
          displayAddress: '',
          displayAddressGen: false,
          addressProperties: {},
        },
        zhHans: {
          title: '',
          titleGen: false,
          description: '',
          descriptionGen: false,
          displayAddress: '',
          displayAddressGen: false,
          addressProperties: {},
        },
        zhHant: {
          title: '',
          titleGen: false,
          description: '',
          descriptionGen: false,
          displayAddress: '',
          displayAddressGen: false,
          addressProperties: {},
        },
      },
      properties: [],
    },
  }
}

/**
 * Normalizes a feature entity into the editable feature form shape.
 * @param value Feature entity to project into the form.
 * @returns A fully shaped feature form input.
 */
export function toFeatureFormInput(
  value: Feature | null | undefined,
): FeatureFormInput {
  if (!value) return toEmptyFeatureFormInput()

  return {
    meta: {
      id: value.id,
      updatedAt: value.modifiedAt,
      mode: 'update',
      isAdminRequest: true,
    },
    data: {
      organisationId: value.organisationId,
      projectId: value.projectId,
      layerId: value.layerId,
      featureType: value.featureType,
      nameOverrides: Object.fromEntries(
        Object.entries(value.i18n ?? {}).flatMap(([locale, row]) =>
          row.nameOverride == null
            ? []
            : [[canonicalContentTag(locale), row.nameOverride]],
        ),
      ),
      kind: value.kind,
      targetContext: value.targetContext,
      associationRelation: value.associationRelation,

      contributorId: value.contributorId,
      geometry: value.geometry as Point,
      addressMeta: value.addressMeta ?? {},
      isIntangible: value.isIntangible,
      isVisitable: value.isVisitable,
      isPendingReview: value.isPendingReview,
      i18n: Object.fromEntries(
        Object.entries<Partial<NonNullable<Feature['i18n']>[string]>>({
          en: {},
          zhHans: {},
          zhHant: {},
          ...adaptContentMap(value.i18n ?? {}),
        }).map(([locale, row]) => [
          locale,
          {
            ...automaticMetadataForForm(row),
            // Edit the authored base so generated suffixes never become permanent text.
            title: row.baseName ?? row.title ?? '',
            titleGen: row.titleGen ?? false,
            description: row.description ?? '',
            descriptionGen: row.descriptionGen ?? false,
            displayAddress: row.displayAddress ?? '',
            displayAddressGen: row.displayAddressGen ?? false,
            addressProperties: row.addressProperties ?? {},
          },
        ]),
      ),

      properties:
        value.properties?.map(property => ({
          propertyId: property.propertyId,
          value: property.value ?? '',
          valueJson: property.valueJson ?? '',
          propertyValueId: sanitizeFeaturePropertyValueId(property.propertyValueId),
          i18n: Object.fromEntries(
            Object.entries<{ value?: string | null; valueGen?: boolean }>({
              en: {},
              zhHans: {},
              zhHant: {},
              ...adaptContentMap(property.i18n ?? {}),
            }).map(([locale, row]) => [
              locale,
              {
                ...automaticMetadataForForm(row),
                value: row.value ?? '',
                valueGen: row.valueGen ?? false,
              },
            ]),
          ),
          property: property.property,
          propertyValue: property.propertyValue,
        })) ?? [],
    },
  }
}

/**
 * Serializes feature form fields into hidden-input name/value entries for programmatic form submission.
 *
 * @param value Current feature form input state.
 * @returns Flat hidden-input entries preserving nested feature form data.
 */
export function getProgrammaticFeatureInputEntries(
  value: FeatureFormInput['data'] | null | undefined,
): Array<{ name: string; value: string }> {
  const entries: Array<{ name: string; value: string }> = []
  const featureData = value

  const appendEntry = (name: string, entryValue: unknown): void => {
    if (entryValue === undefined || entryValue === null) return
    if (
      typeof entryValue === 'string' ||
      typeof entryValue === 'number' ||
      typeof entryValue === 'boolean' ||
      typeof entryValue === 'bigint'
    ) {
      entries.push({ name, value: String(entryValue) })
    }
  }

  const appendNestedEntries = (path: string, entryValue: unknown): void => {
    if (entryValue === undefined || entryValue === null) return
    if (
      typeof entryValue === 'string' ||
      typeof entryValue === 'number' ||
      typeof entryValue === 'boolean' ||
      typeof entryValue === 'bigint'
    ) {
      entries.push({ name: path, value: String(entryValue) })
      return
    }
    if (Array.isArray(entryValue)) {
      entryValue.forEach((item, index) => {
        appendNestedEntries(`${path}[${index}]`, item)
      })
      return
    }
    if (typeof entryValue === 'object') {
      Object.entries(entryValue as Record<string, unknown>).forEach(([key, nested]) => {
        appendNestedEntries(`${path}.${key}`, nested)
      })
    }
  }

  if (featureData?.locationFieldModes)
    appendEntry(
      'data.locationFieldModes',
      JSON.stringify(featureData.locationFieldModes),
    )
  if (featureData?.locationNames)
    appendEntry('data.locationNames', JSON.stringify(featureData.locationNames))

  if (featureData?.peopleDraft) appendEntry('data.peopleDraft', featureData.peopleDraft)
  if (featureData?.venueAreaEdit)
    appendEntry('data.venueAreaEdit', JSON.stringify(featureData.venueAreaEdit))
  if (featureData?.operatingPeriodEdit)
    appendEntry(
      'data.operatingPeriodEdit',
      JSON.stringify(featureData.operatingPeriodEdit),
    )
  if (featureData?.locationPolicyEdit)
    appendEntry(
      'data.locationPolicyEdit',
      JSON.stringify(featureData.locationPolicyEdit),
    )
  if (featureData?.locationReset)
    appendEntry('data.locationReset', JSON.stringify(featureData.locationReset))

  if (featureData?.locationProfileEdit)
    appendEntry(
      'data.locationProfileEdit',
      JSON.stringify(featureData.locationProfileEdit),
    )
  if (featureData?.locationBrandEdit)
    appendEntry('data.locationBrandEdit', JSON.stringify(featureData.locationBrandEdit))

  if (featureData?.featureType) appendEntry('data.featureType', featureData.featureType)
  if (featureData?.nameOverrides)
    appendEntry('data.nameOverrides', JSON.stringify(featureData.nameOverrides))
  if (featureData?.kind) appendEntry('data.kind', featureData.kind)
  if (featureData?.targetContext)
    appendEntry('data.targetContext', featureData.targetContext)
  if (featureData?.associationRelation)
    appendEntry('data.associationRelation', featureData.associationRelation)

  appendEntry('data.isIntangible', Boolean(featureData?.isIntangible))
  appendEntry('data.isVisitable', Boolean(featureData?.isVisitable))
  appendEntry('data.isPendingReview', Boolean(featureData?.isPendingReview))

  const geometry = featureData?.geometry as Point | undefined
  if (geometry?.type) appendEntry('data.geometry.type', geometry.type)
  geometry?.coordinates?.forEach((coordinate, index) => {
    appendEntry(`data.geometry.coordinates[${index}]`, coordinate)
  })

  const { address, ...addressMetadata } = featureData?.addressMeta ?? {}
  appendNestedEntries('data.addressMeta', addressMetadata)
  if (address) appendEntry('data.addressMeta.address', JSON.stringify(address))

  Object.keys(featureData?.i18n ?? {}).forEach(locale => {
    const localeI18n = featureData?.i18n?.[locale]

    appendEntry(`data.i18n.${locale}.displayAddress`, localeI18n?.displayAddress ?? '')
    appendEntry(
      `data.i18n.${locale}.displayAddressGen`,
      Boolean(localeI18n?.displayAddressGen),
    )
    appendNestedEntries(
      `data.i18n.${locale}.addressProperties`,
      localeI18n?.addressProperties ?? {},
    )
  })

  ;(featureData?.properties ?? []).forEach((property, index) => {
    appendEntry(`data.properties[${index}].propertyId`, property.propertyId)
    appendEntry(`data.properties[${index}].value`, property.value ?? '')
    appendEntry(`data.properties[${index}].valueJson`, property.valueJson ?? '')
    appendEntry(
      `data.properties[${index}].propertyValueId`,
      sanitizeFeaturePropertyValueId(property.propertyValueId),
    )

    if (property.property?.isTranslatable) {
      const propertyI18n = property.i18n ?? {}

      Object.keys(propertyI18n).forEach(locale => {
        appendEntry(
          `data.properties[${index}].i18n.${locale}.value`,
          propertyI18n[locale]?.value ?? '',
        )
        appendEntry(
          `data.properties[${index}].i18n.${locale}.valueGen`,
          Boolean(propertyI18n[locale]?.valueGen),
        )
        for (const metadata of ['autoTranslated', 'translationProvenance'] as const) {
          for (const [field, entry] of Object.entries(
            propertyI18n[locale]?.[metadata] ?? {},
          )) {
            appendEntry(
              `data.properties[${index}].i18n.${locale}.${metadata}.${field}`,
              typeof entry === 'string' ? entry : JSON.stringify(entry),
            )
          }
        }
      })
    }
  })

  return entries
}

// ---
/********************
 *  2. USER PROJECTIONS
 ************/
// +++ User Projections

/**
 * Projects the current app user into the subset needed for contributor UI.
 * @param user Current app user from app context.
 * @returns Contributor-facing user fields or `null` when no user is present.
 */
export function toCurrentContributorUser(
  user:
    | Partial<CurrentUser>
    | Partial<UserProfile>
    | Partial<SessionUser>
    | null
    | undefined,
): {
  id: string | null
  name: string | null
  attribution: string | null
  image: string | null
} | null {
  if (!user) return null

  return {
    id: 'id' in user ? (user.id ?? null) : null,
    name: 'name' in user ? (user.name ?? null) : null,
    attribution: 'attribution' in user ? (user.attribution ?? null) : null,
    image: 'image' in user ? (user.image ?? null) : null,
  }
}

/**
 * Projects the current app user into the subset needed for auth checks.
 * @param user Current app user from app context.
 * @returns Authorization-facing user fields or `null` when no user is present.
 */
export function toCurrentAuthorizationUser(
  user:
    | Partial<CurrentUser>
    | Partial<UserProfile>
    | Partial<SessionUser>
    | null
    | undefined,
): {
  id: string | null
  isAnonymous: boolean | null
  superAdmin: boolean | null
  roles: UserRoleDisco[]
} | null {
  if (!user) return null

  return {
    id: 'id' in user ? (user.id ?? null) : null,
    isAnonymous: 'isAnonymous' in user ? (user.isAnonymous ?? null) : null,
    superAdmin: 'superAdmin' in user ? (user.superAdmin ?? null) : null,
    roles: 'roles' in user && Array.isArray(user.roles) ? user.roles : [],
  }
}

// ---
/********************
 *  3. PROPERTY PROJECTIONS
 ************/
// +++ Property Projections
type FeaturePropertyDefinition = NonNullable<FeatureProperty['property']>

type FeaturePropertyValueOption = NonNullable<
  FeaturePropertyDefinition['values']
>[number]
type FeatureFormProperty = NonNullable<FeatureFormInput['data']['properties']>[number]

type FeaturePropertyWithDefinition = FeatureFormProperty & {
  property: FeaturePropertyDefinition
}

/**
 * Derives the feature-property rows implied by the selected layer.
 *
 * @param layer Resolved layer with visible classifier/specifier properties.
 * @param currentProperties Existing feature property rows.
 * @returns A sorted property collection aligned to the layer definition.
 */
export function toLayerBackedFeatureProperties(
  layer: Layer | null | undefined,
  currentProperties: FeatureFormInput['data']['properties'] | null | undefined,
): FeatureFormInput['data']['properties'] {
  if (!layer) return []

  const currentByPropertyId = new Map(
    (currentProperties ?? []).map(property => [property.propertyId, property]),
  )
  const seenPropertyIds = new Set<string>()

  // Keep only visible classifier/specifier properties and preserve any existing entered values.
  const nextProperties = (layer.properties ?? [])
    .filter(layerProperty => {
      const property = layerProperty.property
      const propertyId = layerProperty.propertyId ?? ''

      if (!propertyId || seenPropertyIds.has(propertyId)) return false

      seenPropertyIds.add(propertyId)

      return (
        (layerProperty.isVisible === true ||
          property?.audience === 'internal' ||
          Boolean(currentByPropertyId.get(propertyId)?.valueJson)) &&
        property &&
        (property.type === 'classifier' || property.type === 'specifier')
      )
    })
    .map(layerProperty => {
      const propertyId = layerProperty.propertyId ?? ''
      const current = currentByPropertyId.get(propertyId)

      if (current) {
        return { ...current, property: layerProperty.property }
      }

      return {
        propertyId,
        value: '',
        propertyValueId: '',
        i18n: {
          en: { value: '', valueGen: false },
          zhHans: { value: '', valueGen: false },
          zhHant: { value: '', valueGen: false },
        },
        property: layerProperty.property,
        propertyValue: null,
      }
    })

  return sortFeatureProperties(
    nextProperties as Omit<FeatureProperty, 'featureId'>[],
  ) as FeatureFormInput['data']['properties']
}

/**
 * Narrows a feature property to entries that include a hydrated property definition.
 *
 * @param property Feature property candidate.
 * @returns Whether the property has a loaded definition.
 */
function hasFeaturePropertyDefinition(
  property: FeatureFormProperty,
): property is FeaturePropertyWithDefinition {
  return property.property != null
}

/**
 * Builds form field items for classifier and non-translatable specifier properties.
 *
 * @param params Input properties and UI bindings for the feature fields section.
 * @returns Field-section items consumable by `FormFeatureFieldsSection`.
 */
export function getNonTranslatableFeatureFieldItems({
  properties,
  localeKey,
  isEditing,
  onChange,
}: {
  properties: FeatureFormInput['data']['properties'] | null | undefined
  localeKey: 'en' | 'zhHans' | 'zhHant'
  isEditing: boolean
  onChange: (propertyId: string, nextValue: string | boolean) => void
}): FeatureFieldSectionItem[] {
  return (properties ?? [])
    .filter(hasFeaturePropertyDefinition)
    .filter(
      property =>
        property.property.type === 'classifier' ||
        (property.property.type === 'specifier' && !property.property.isTranslatable),
    )
    .map(property => ({
      property: property.property,
      value: isMultiSelectProperty(property.property)
        ? (encodePropertySelection(displayPropertyValueIds(property)) ?? '')
        : property.property.dataType === 'link' || isRangeProperty(property.property)
          ? (property.valueJson ?? '')
          : property.property.component === 'SelectField'
            ? property.propertyValueId || ''
            : (property.value ?? ''),
      checked: property.value === 'true',
      isEditing,
      options:
        property.property.values?.map((option: FeaturePropertyValueOption) => ({
          value: option.id,
          label:
            option.i18n?.[localeKey]?.value ??
            option.i18n?.en?.value ??
            option.value ??
            option.id,
        })) ?? [],
      onChange: (nextValue: string | boolean) => {
        onChange(property.propertyId, nextValue)
      },
    }))
}

/**
 * Selects translatable specifier properties for locale-specific editing.
 *
 * @param properties Feature properties from the current form state.
 * @returns Specifier properties that support translated values.
 */
export function getTranslatableSpecifierProperties(
  properties: FeatureFormInput['data']['properties'] | null | undefined,
): FeatureFormProperty[] {
  return (properties ?? []).filter(
    property =>
      property.property?.type === 'specifier' &&
      Boolean(property.property?.isTranslatable),
  )
}
