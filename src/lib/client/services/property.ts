// TRANSLATION VERIFICATION
import { setGeneratedTranslation } from '#lib/i18n/verification.js'
// UTILITIES
import { propertyKeyFromLabel } from '#lib/utils/nameIdentifier.js'
import { customAlphabet } from 'nanoid'
import { tick } from 'svelte'
// I18N
// PROPERTY CONTRACT
import {
  isRangeProperty,
  rangeDomain,
  normalizeRangeValue,
  RangeValueSchema,
} from '#lib/properties/range.js'
import { m } from '#lib/i18n.js'
import { contentFormKey, contentStorageTag } from '#lib/i18n/contentRecords.js'
import { getI18n } from '#lib/i18n.js'
import { toLocaleKey } from '#lib/i18n.js'
// FORMS
import { updateFormData } from '#lib/client/services/form.js'
// ENUMS
import { FirstClassResource } from '#lib/enums.js'
// API
import { getProjectProperties } from '#lib/api/property.remote.js'
import { runRemoteQuery } from '#lib/remote/index.js'
// TYPES
import type { ResourceViewCtx } from '#lib/context/resourceView.svelte.js'
import type { Locale, LocaleExtended, Id } from '#lib/types.js'
import type { RangeFilterValue } from '#lib/client/services/propertyFilters.types.js'
import type { FormDataUpdaterForm } from '#lib/client/services/form.types.js'
import type {
  Feature,
  FeatureFromCollection,
  FeatureProperty,
  FeaturePropertyI18nDB,
  UserContributedFeatureProperty,
} from '#lib/db/zod/schema/feature.types.js'
import type {
  Property,
  PropertyDiscriminator,
  PropertyFormData,
  PropertyNew,
  PropertyTranslationOrigin,
  PropertyValue,
  PropertyValueI18nDB,
  WritableI18nRecord,
} from '#lib/db/zod/schema/property.types.js'
// PROPERTY SELECTION
import {
  displayPropertyValueIds,
  isMultiSelectProperty,
} from '#lib/properties/selection.js'

// ═══════════════════════
// TABLE OF CONTENTS
// ═══════════════════════
//
// 1. SORTING
//    - sortProperties
//    - sortPropertiesByTypeAndRank
//    - sortFeatureProperties
//
// 2. GROUPING
//    - getGroupedClassifierProperties
//
// 3. MUTATIONS
//    - Filter-state mutators
//      - toggleCategoricalPropertyValue
//      - setCategoricalPropertyFilter
//      - resetCategoricalPropertyFilter
//      - setRangePropertyFilter
//
// 3.1 PROJECT PROPERTY FORM :: INTERNAL HELPERS
//    - Form state access/mutation helpers
//      - propertyKeyFromLabel
//      - rerankPropertiesByType
//      - getMutableProperties
//      - mutatePropertyFormData
//      - mutatePropertyById
//      - mutatePropertyValueById
//    - Form i18n factories
//      - toEmptyPropertyI18n
//      - toEmptyPropertyValueI18n
//    - Ordering helpers
//      - reorderRankedItems
//    - Translation orchestration helpers
//      - collectMissingPropertyTranslations
//      - requestPropertyTranslations
//      - applyPropertyTranslations
//
// 3.2 PROJECT PROPERTY FORM :: PUBLIC MUTATORS
//    - Read/filter helper
//      - getPropertiesByType
//      - getCurrentProjectProperties
//      - getProjectPropertyFieldsForIndex
//      - getPropertyFormIssues
//      - getPropertyIssuesForTypeFromFormIssues
//      - getPropertyIssueItemIdsForTypeFromFormIssues
//      - stopEvent
//      - scrollWithMovedProperty
//    - Property mutators
//      - addProjectPropertyForType
//      - removeProjectPropertyForType
//      - changeProjectPropertyRank
//      - updateProjectPropertyBase
//      - updateProjectPropertyI18n
//    - Property value mutators
//      - addProjectPropertyValue
//      - removeProjectPropertyValue
//      - reorderProjectPropertyValue
//      - updateProjectPropertyValueI18n
//    - Locale mutators
//      - translateProjectPropertyLocale
//      - resetProjectPropertyLocale
//
// 4. DISPLAY
//    - displaySelectedProperties
//    - displaySelectedFilters
//    - displayRangeFilter
//
// 5. FILTERING
//    - getFeatureIdsForProperties
//
// 6.1 FEATURE PROPERTY
//   :: GETTERS
//    - getFeatureCardDisplayProperties
//    - getFeatureCardEditableProperties
//    - getUserContributableProperties
//    - getLocalisedPropertyValues
//    - getFeatureProperty
//    - getUniversalSpecifierValue
//    - getI18nSpecifierValue
//    - getClassifierValueId
//
// 6.2 FEATURE PROPERTY
//   :: SETTERS
//    - updateFeatureProperty
//    - updateFeatureI18nProperty
//    - updateNewFeatureProperty
//    - updateNewFeatureI18nProperty
//    - handleCategoricalChange
//    - handleSpecifierChange

// ═══════════════════════
// 1. SORTING
// ═══════════════════════

/**
 * Sorts an array of properties by type and rank.
 *
 * @param properties - Array of properties to sort
 * @returns Sorted array of properties
 */
export function sortProperties<T extends { property?: Property }>(
  properties: T[],
): T[] {
  return [...properties].sort(sortPropertiesByTypeAndRank)
}

/**
 * Sorts an array of feature properties by the type and rank of their property.
 *
 * @param featureProperties - Array of feature properties to sort
 * @returns Sorted array of feature properties
 */
export function sortFeatureProperties(
  featureProperties: Omit<FeatureProperty, 'featureId'>[],
): Omit<FeatureProperty, 'featureId'>[] {
  // Sort the feature properties directly using the property field
  const sortedFeatureProperties = [...featureProperties].sort((a, b) =>
    sortPropertiesByTypeAndRank(a, b, (a, b) => {
      // Fallback sort by key if properties exist
      if (!a.property || !b.property) return 0
      return a.property.key.localeCompare(b.property.key)
    }),
  )

  return sortedFeatureProperties
}

/**
 * Sorts properties by type (classifiers first, then specifiers) and then by rank.
 * Lower rank values have higher priority.
 *
 * @param a - First property to compare
 * @param b - Second property to compare
 * @returns Sort comparison result
 */
export function sortPropertiesByTypeAndRank<T extends { property?: Property }>(
  a: T,
  b: T,
  fallbackSort?: (a: T, b: T) => number,
): number {
  // Check if both properties exist
  if (!a.property || !b.property) return 0

  // First sort by type: classifiers before specifiers
  const typeOrder = { classifier: 0, specifier: 1 }
  const typeA = typeOrder[a.property.type as keyof typeof typeOrder] ?? 2
  const typeB = typeOrder[b.property.type as keyof typeof typeOrder] ?? 2

  if (typeA !== typeB) {
    return typeA - typeB
  }

  // Then sort by rank (lower rank comes first)
  const rankA = a.property.rank ?? Infinity
  const rankB = b.property.rank ?? Infinity

  if (rankA !== rankB) {
    return rankA - rankB
  }

  // If ranks are equal, use fallback sort or default to alphabetical by key
  if (fallbackSort) {
    return fallbackSort(a, b)
  }
  return a.property.key.localeCompare(b.property.key)
}

// ═══════════════════════
// 2. GROUPING
// ═══════════════════════

/**
 * Groups classifier properties per layer, and adds hierarchy information.
 *
 * @param appCtx - The application context
 * @returns Array of grouped classifier properties
 */
export const getGroupedClassifierProperties = async (
  appCtx: ResourceViewCtx,
): Promise<
  Array<{
    projectId: string
    organisationId: string
    organisationName: string | null
    hierarchy: {
      organisation: string | null
      project: string | null
      layer: string | null
      layerId: string
    }
    properties: Property[]
  }>
> => {
  // Shared definitions can have different ranks in each project.
  const projectOrders = new Map<string, Promise<Map<string, number>>>()
  const getProjectOrder = (projectId: string): Promise<Map<string, number>> => {
    let order = projectOrders.get(projectId)
    if (!order) {
      order = runRemoteQuery(getProjectProperties({ projectId })).then(
        result => new Map(result.data.map((property, index) => [property.id, index])),
      )
      projectOrders.set(projectId, order)
    }
    return order
  }
  const results = await Promise.all(
    [...new Set(appCtx.scope.getPrism(FirstClassResource.layer))].map(async layerId => {
      // Get layer
      const layer = await appCtx.getLayerById(layerId)
      if (!layer) return null
      // Get project and organisation for this layer
      // Layer responses carry allowed ancestor labels. A separate organisation detail
      // request can be forbidden even when both the layer and its project are public.
      const { project: ancestor, organisation } = appCtx.getHierarchySync(layer)
      const project = ancestor ?? (await appCtx.getProjectById(layer.projectId))
      // Public layers may belong to an unpublished organisation. Its label is optional.
      if (!project) return null

      // Get sorted classifier properties from layerProperties
      const classifiers = await appCtx.getClassifierPropertiesForLayer(layer)
      const intervals = (layer.properties ?? [])
        .filter(row => row.isVisible)
        .flatMap(row => {
          const definition =
            row.property ?? appCtx.cache.property.get(row.propertyId ?? '')
          return definition &&
            definition.audience !== 'internal' &&
            isRangeProperty(definition)
            ? [definition]
            : []
        })
      const order = await getProjectOrder(project.id)
      const properties = [...classifiers, ...intervals].sort((a, b) => {
        const left = order.get(a.id) ?? Infinity
        const right = order.get(b.id) ?? Infinity
        return left === right ? 0 : left - right
      })
      if (properties.length === 0) return null

      // Construct hierarchy info without hiding single-child names: each filter group needs its own identity.
      const hierarchy = {
        organisation: organisation
          ? appCtx.getContextualOrganisationName(organisation, false)
          : null,
        // Use the full project name; its short name may be a contextual label such as 'All'.
        project:
          getI18n(project, 'name', appCtx.getUserPreferences()) ||
          appCtx.getContextualProjectName(project, false),
        layer: appCtx.getContextualLayerName(layer, false),
        layerId: layer.id, // Pass layerId for direct filter access
      }

      return {
        projectId: project.id,
        organisationId:
          layer.organisationId ?? project.organisationId ?? organisation?.id,
        organisationName: hierarchy.organisation,
        hierarchy,
        properties,
      }
    }),
  )

  // Filter out nulls and empty groups
  const groups = results.filter(
    (group): group is NonNullable<typeof group> => group !== null,
  )
  // Multiple layers in one project are not a name collision; distinct projects are.
  const projectsByName = new Map<string, Set<string>>()
  for (const group of groups) {
    const name = group.hierarchy.project?.trim().toLocaleLowerCase() ?? ''
    const projects = projectsByName.get(name) ?? new Set<string>()
    projects.add(group.projectId)
    projectsByName.set(name, projects)
  }
  return groups.map(({ hierarchy, ...group }) => ({
    ...group,
    hierarchy: {
      ...hierarchy,
      organisation:
        (projectsByName.get(hierarchy.project?.trim().toLocaleLowerCase() ?? '')
          ?.size ?? 0) > 1
          ? hierarchy.organisation
          : null,
    },
  }))
}

// ═══════════════════════
// 3. MUTATIONS
// ═══════════════════════

// ───────────────────────
// 3.0 FILTER-STATE MUTATORS
// ───────────────────────

/**
 * Toggles a categorical property filter value.
 */
export function toggleCategoricalPropertyValue(
  appCtx: ResourceViewCtx,
  layerId: Id,
  propertyId: Id,
  propertyValueId: Id,
): void {
  const filter = appCtx.filters.values.feature.properties?.[layerId]?.[propertyId]
  const currentSelection = Array.isArray(filter) ? filter : []
  const index = currentSelection.indexOf(propertyValueId)
  let newSelection: string[]

  if (index === -1) {
    newSelection = [...currentSelection, propertyValueId]
  } else {
    newSelection = currentSelection.filter((v: string) => v !== propertyValueId)
  }

  // Update context using the dedicated methods
  if (newSelection.length > 0) {
    setCategoricalPropertyFilter(appCtx, layerId, propertyId, newSelection)
  } else {
    // If selection becomes empty, remove the key from the filter object for this layer
    resetCategoricalPropertyFilter(appCtx, layerId, propertyId)
  }
}

/**
 * Sets a categorical property filter.
 */
export function setCategoricalPropertyFilter(
  appCtx: ResourceViewCtx,
  layerId: Id,
  propertyId: Id,
  values: string[],
): void {
  if (!appCtx.filters.values.feature.properties) {
    appCtx.filters.values.feature.properties = {}
  }
  const propertyFilters = appCtx.filters.values.feature.properties
  propertyFilters[layerId] = {
    ...(propertyFilters[layerId] || {}),
    [propertyId]: values,
  }
}

/**
 * Removes a categorical property filter.
 */
export function resetCategoricalPropertyFilter(
  appCtx: ResourceViewCtx,
  layerId: Id,
  propertyId: Id,
): void {
  const propertyFilters = appCtx.filters.values.feature.properties
  if (!propertyFilters?.[layerId]) return
  delete propertyFilters[layerId]?.[propertyId]
}

/**
 * Sets a range property filter.
 */
export function setRangePropertyFilter(
  appCtx: ResourceViewCtx,
  layerId: Id,
  propertyId: Id,
  values: [number, number],
): void {
  if (!appCtx.filters.values.feature.properties) {
    appCtx.filters.values.feature.properties = {}
  }
  const propertyFilters = appCtx.filters.values.feature.properties
  const layerPropertyFilters = propertyFilters[layerId]
  const filter = layerPropertyFilters?.[propertyId]
  const rangeFilter = filter && !Array.isArray(filter) ? filter : undefined
  const nextRangeMin = Math.min(...values)
  const nextRangeMax = Math.max(...values)

  // Only update if the values have actually changed to prevent unnecessary reactivity triggers
  if (
    rangeFilter?.rangeMin !== nextRangeMin ||
    rangeFilter?.rangeMax !== nextRangeMax
  ) {
    // Ensure the layer object exists
    propertyFilters[layerId] ??= {}

    // Get the existing range filter or find the property definition to get global min/max
    const existingRangeFilter = rangeFilter

    // If globalMin/globalMax are missing, find them from the property definition
    let globalMin = existingRangeFilter?.globalMin
    let globalMax = existingRangeFilter?.globalMax

    if (globalMin === undefined || globalMax === undefined) {
      // Find the property definition to get the global min/max
      const property = appCtx.cache.property.get(propertyId)
      if (property) {
        globalMin = rangeDomain(property).min
        globalMax = rangeDomain(property).max
      }
    }

    propertyFilters[layerId][propertyId] = {
      globalMin: globalMin ?? nextRangeMin,
      globalMax: globalMax ?? nextRangeMax,
      rangeMin: nextRangeMin,
      rangeMax: nextRangeMax,
    }
  }
}

// ═══════════════════════
// 3.1 PROJECT PROPERTY FORM :: INTERNAL HELPERS
// ═══════════════════════

const propertyNanoId = customAlphabet(
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_$',
  12,
)
const propertyKeyFirstCharNanoId = customAlphabet(
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$',
  1,
)
const propertyKeyTailNanoId = customAlphabet(
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$',
  11,
)

// Track only newly added fields for this form; saved API contracts stay unchanged.
const automaticPropertyKeys = new WeakMap<object, Map<Id, string>>()

function createPropertyKey(): string {
  return `${propertyKeyFirstCharNanoId()}${propertyKeyTailNanoId()}`
}

function rerankPropertiesByType(
  properties: Property[],
  fieldDiscriminator: PropertyDiscriminator,
): void {
  const propsOfType = properties.filter(
    property => property.type === fieldDiscriminator,
  )
  propsOfType.sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
  propsOfType.forEach((property, index) => {
    property.rank = index
  })
}

function getMutableProperties(data: PropertyFormData): Property[] {
  if (!Array.isArray(data.properties)) return []
  return data.properties.filter(
    (property): property is Property =>
      Boolean(property) &&
      typeof property === 'object' &&
      typeof (property as { id?: unknown }).id === 'string' &&
      ((property as { id: string }).id ?? '').length > 0,
  )
}

function mutatePropertyFormData(
  form: FormDataUpdaterForm<PropertyFormData>,
  mutator: (properties: Property[], data: PropertyFormData) => void,
): void {
  updateFormData(form, data => {
    const properties = getMutableProperties(data)
    mutator(properties, data)
    data.properties = properties
    return data
  })
}

function mutatePropertyById(
  form: FormDataUpdaterForm<PropertyFormData>,
  propertyId: Id,
  mutator: (property: Property) => void,
): void {
  mutatePropertyFormData(form, properties => {
    const target = properties.find(property => property.id === propertyId)
    if (!target) return
    mutator(target)
  })
}

function mutatePropertyValueById(
  form: FormDataUpdaterForm<PropertyFormData>,
  propertyId: Id,
  valueId: Id,
  mutator: (value: NonNullable<Property['values']>[number]) => void,
): void {
  mutatePropertyById(form, propertyId, property => {
    const target = property.values?.find(item => item.id === valueId)
    if (!target) return
    mutator(target)
  })
}

function toEmptyPropertyI18n(propertyId: Id): PropertyNew['i18n'] {
  return {
    en: {
      locale: 'en',
      propertyId,
      label: '',
      labelGen: false,
      placeholder: '',
      placeholderGen: false,
    },
    zhHans: {
      locale: 'zh-hans',
      propertyId,
      label: '',
      labelGen: false,
      placeholder: '',
      placeholderGen: false,
    },
    zhHant: {
      locale: 'zh-hant',
      propertyId,
      label: '',
      labelGen: false,
      placeholder: '',
      placeholderGen: false,
    },
  }
}

function toEmptyPropertyValueI18n(valueId: Id): PropertyValue['i18n'] {
  return {
    en: { propertyValueId: valueId, locale: 'en', value: '', valueGen: false },
    zhHans: {
      propertyValueId: valueId,
      locale: 'zh-hans',
      value: '',
      valueGen: false,
    },
    zhHant: {
      propertyValueId: valueId,
      locale: 'zh-hant',
      value: '',
      valueGen: false,
    },
  }
}

function getFirstAvailablePropertyValueText(
  value: NonNullable<Property['values']>[number],
): string {
  if (typeof value.value === 'string' && value.value.trim().length > 0) {
    return value.value
  }

  const candidates = ['en', 'zhHans', 'zhHant'] as const
  for (const localeKey of candidates) {
    const candidate = (value.i18n as WritableI18nRecord | undefined)?.[localeKey]
    if (typeof candidate?.value === 'string' && candidate.value.trim().length > 0) {
      return candidate.value
    }
  }

  const fallback = Object.values(
    (value.i18n as WritableI18nRecord | undefined) ?? {},
  ).find(entry => typeof entry?.value === 'string' && entry.value.trim().length > 0)
  return typeof fallback?.value === 'string' ? fallback.value : ''
}

function reorderRankedItems<T extends { id: Id; rank?: number }>(
  items: T[],
  itemId: Id,
  targetIndex: number,
): T[] | null {
  const sorted = [...items].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
  const currentIndex = sorted.findIndex(item => item.id === itemId)
  if (currentIndex < 0 || targetIndex < 0 || targetIndex >= sorted.length) return null
  if (currentIndex === targetIndex) return null

  const [moved] = sorted.splice(currentIndex, 1)
  sorted.splice(targetIndex, 0, moved)
  return sorted.map((item, index) => ({ ...item, rank: index }))
}

/** Collect nonblank source cells whose target is still empty.
 * @param property Source definition. @param sourceLocale Source content tag. @param targetLocale Target content tag.
 * @param origin Optional single text field or option identity to translate.
 * @returns A bounded-provider payload and stable cell identities, or null without source content.
 */
function collectMissingPropertyTranslations(
  property: Property,
  sourceLocale: string,
  targetLocale: string,
  origin?: PropertyTranslationOrigin,
): { texts: string[]; origins: PropertyTranslationOrigin[] } | null {
  const texts: string[] = []
  const origins: PropertyTranslationOrigin[] = []

  const sourceLocaleKey = contentFormKey(sourceLocale)
  const targetLocaleKey = contentFormKey(targetLocale)
  const sourcePropertyI18n = (property.i18n as WritableI18nRecord | undefined)?.[
    sourceLocaleKey
  ] as { label?: string; placeholder?: string } | undefined
  const targetPropertyI18n = (property.i18n as WritableI18nRecord | undefined)?.[
    targetLocaleKey
  ] as { label?: string; placeholder?: string } | undefined

  if (
    (!origin || origin.type === 'label') &&
    !targetPropertyI18n?.label?.trim() &&
    sourcePropertyI18n?.label?.trim()
  ) {
    texts.push(sourcePropertyI18n.label)
    origins.push({ type: 'label' })
  }
  if (
    (!origin || origin.type === 'placeholder') &&
    !targetPropertyI18n?.placeholder?.trim() &&
    sourcePropertyI18n?.placeholder?.trim()
  ) {
    texts.push(sourcePropertyI18n.placeholder)
    origins.push({ type: 'placeholder' })
  }

  for (const value of property.isTranslatable ? property.values || [] : []) {
    if (origin && (origin.type !== 'value' || origin.valueId !== value.id)) continue
    const sourceValue =
      (
        (value.i18n as WritableI18nRecord | undefined)?.[sourceLocaleKey] as
          | { value?: string }
          | undefined
      )?.value?.trim() || ''
    const targetValue =
      (
        (value.i18n as WritableI18nRecord | undefined)?.[targetLocaleKey] as
          | { value?: string }
          | undefined
      )?.value?.trim() || ''
    if (targetValue || !sourceValue) continue
    texts.push(sourceValue)
    origins.push({ type: 'value', valueId: value.id })
  }

  return { texts, origins }
}

/**
 * Requests translations using the remote API's canonical locale keys.
 * @param sourceLocale - Source locale used by the form controls.
 * @param targetLocale - Destination locale used by the form controls.
 * @param texts - Nonempty source strings to translate.
 * @returns Translated strings, or null when the request fails.
 */
async function requestPropertyTranslations(
  sourceLocale: string,
  targetLocale: string,
  texts: string[],
): Promise<string[] | null> {
  try {
    const { translateText: translateTextRemote } = await import(
      '#lib/api/translation.remote.js'
    )
    const translatedTexts = await translateTextRemote({
      source: contentFormKey(sourceLocale),
      target: contentFormKey(targetLocale),
      texts,
    })
    return Array.isArray(translatedTexts) ? translatedTexts : null
  } catch {
    return null
  }
}

/** Apply generated content only to cells that remain empty after the request.
 * @param form Owning form. @param propertyId Definition identity. @param targetLocale Target content tag. @param origins Stable cell identities. @param translatedTexts Provider results.
 * @returns Nothing; preserves concurrent authored edits and marks generated provenance.
 */
function applyPropertyTranslations(
  form: FormDataUpdaterForm<PropertyFormData>,
  propertyId: Id,
  targetLocale: string,
  origins: PropertyTranslationOrigin[],
  translatedTexts: string[],
): void {
  mutatePropertyById(form, propertyId, targetProperty => {
    origins.forEach((origin, index) => {
      const translatedText = translatedTexts[index]
      if (origin.type === 'value') {
        const targetValue = targetProperty.values?.find(
          value => value.id === origin.valueId,
        )
        if (!targetValue) return
        targetValue.i18n ??= {}
        const valueLocaleKey = contentFormKey(targetLocale)
        const row = (targetValue.i18n as WritableI18nRecord)[valueLocaleKey] ?? {
          locale: contentStorageTag(targetLocale),
          value: '',
        }
        ;(targetValue.i18n as WritableI18nRecord)[valueLocaleKey] = row
        if (typeof row.value === 'string' && row.value.trim()) return
        row.value = translatedText
        row.valueGen = true
        return
      }

      targetProperty.i18n ??= {}
      const propertyLocaleKey = contentFormKey(targetLocale)
      const row = (targetProperty.i18n as WritableI18nRecord)[propertyLocaleKey] ?? {
        locale: contentStorageTag(targetLocale),
        label: '',
        placeholder: '',
      }
      ;(targetProperty.i18n as WritableI18nRecord)[propertyLocaleKey] = row
      if (typeof row[origin.type] === 'string' && String(row[origin.type]).trim())
        return
      row[origin.type] = translatedText
      row[`${origin.type}Gen`] = true
    })
  })
}

// ═══════════════════════
// 3.2 PROJECT PROPERTY FORM :: PUBLIC MUTATORS
// ═══════════════════════

// ───────────────────────
// 3.2.1 READ/FILTER HELPERS
// ───────────────────────

export function getPropertiesByType(
  properties: Property[] | null | undefined,
  fieldDiscriminator: PropertyDiscriminator,
): Property[] {
  return (properties || [])
    .filter(property => property.type === fieldDiscriminator)
    .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
}

export function getCurrentProjectProperties(
  form: FormDataUpdaterForm<{ properties?: Property[] }>,
): Property[] {
  const raw = form.fields.value().data?.properties
  if (!Array.isArray(raw)) return []
  return raw.filter(
    (property): property is Property =>
      Boolean(property) &&
      typeof property === 'object' &&
      typeof (property as { id?: unknown }).id === 'string' &&
      ((property as { id: string }).id ?? '').length > 0,
  )
}

export function getProjectPropertyFieldsForIndex(
  form: unknown,
  propertyIndex: number,
): unknown {
  const formFields = (
    form as {
      fields?: { data?: { properties?: unknown[] } }
    }
  )?.fields
  return formFields?.data?.properties?.[propertyIndex]
}

function getIssuePropertyIndex(issue: {
  message: string
  path?: Array<string | number>
}): number | null {
  const path = issue.path
  if (!Array.isArray(path)) return null
  const index = path[2]
  if (typeof index === 'number') return Number.isInteger(index) ? index : null
  if (typeof index === 'string' && /^\d+$/u.test(index)) return Number(index)
  return null
}

export function getPropertyFormIssues(
  issues: unknown[] | null | undefined,
): Array<{ message: string; path?: Array<string | number> }> {
  if (!Array.isArray(issues)) return []
  return issues.filter(issue => {
    if (!issue || typeof issue !== 'object' || !('path' in issue)) return false
    const path = (issue as { path?: unknown }).path
    return Array.isArray(path) && path[0] === 'data' && path[1] === 'properties'
  }) as Array<{ message: string; path?: Array<string | number> }>
}

export function getPropertyIssuesForTypeFromFormIssues(params: {
  issues: Array<{ message: string; path?: Array<string | number> }>
  properties: Property[]
  type: PropertyDiscriminator
}): string[] {
  const messages = params.issues
    .filter(issue => {
      const index = getIssuePropertyIndex(issue)
      if (index == null) {
        return params.properties.some(property => property.type === params.type)
      }

      const property = params.properties[index]
      return Boolean(property && property.type === params.type)
    })
    .map(issue => issue.message)
    .filter(Boolean)
  return Array.from(new Set(messages))
}

export function getPropertyIssueItemIdsForTypeFromFormIssues(params: {
  issues: Array<{ message: string; path?: Array<string | number> }>
  properties: Property[]
  type: PropertyDiscriminator
}): Id[] {
  const ids = params.issues
    .map(issue => {
      const index = getIssuePropertyIndex(issue)
      if (index == null) return null
      const property = params.properties[index]
      if (!property || property.type !== params.type) return null
      return property.id
    })
    .filter((id): id is Id => Boolean(id))
  return Array.from(new Set(ids))
}

export function stopEvent(event: Event): void {
  event.preventDefault()
  event.stopPropagation()
}

export async function scrollWithMovedProperty(
  propertyId: Id,
  move: () => void,
  afterMove: () => Promise<void>,
): Promise<void> {
  const getScrollContainer = (element: HTMLElement): HTMLElement | Window => {
    let current: HTMLElement | null = element.parentElement
    while (current) {
      const style = getComputedStyle(current)
      const canScrollY =
        (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
        current.scrollHeight > current.clientHeight
      if (canScrollY) return current
      current = current.parentElement
    }
    return window
  }

  const getLayoutTopWithin = (
    element: HTMLElement,
    container: HTMLElement | Window,
  ): number => {
    let top = 0
    let current: HTMLElement | null = element
    while (current) {
      top += current.offsetTop
      const next = current.offsetParent as HTMLElement | null
      if (container !== window && next === container) break
      current = next
    }
    return top
  }

  const propertyElement = document.getElementById(`property-wrapper-${propertyId}`)
  if (!propertyElement) return
  const scrollContainer = getScrollContainer(propertyElement)
  const startTop = getLayoutTopWithin(propertyElement, scrollContainer)

  move()
  await afterMove()
  await tick()
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))

  const movedElement = document.getElementById(`property-wrapper-${propertyId}`)
  if (!movedElement) return
  const endTop = getLayoutTopWithin(movedElement, scrollContainer)

  const delta = endTop - startTop
  if (!delta) return
  if (scrollContainer === window) {
    window.scrollBy({ top: delta, behavior: 'auto' })
    return
  }
  if (scrollContainer instanceof HTMLElement) {
    scrollContainer.scrollTop += delta
  }
}

// ───────────────────────
// 3.2.2 PROPERTY MUTATORS
// ───────────────────────

/**
 * Build an empty option with a stable ID and the property's translation shape.
 * @param propertyId Owning property ID.
 * @param isTranslatable Whether option labels have locale entries.
 * @param rank Position in the option list.
 * @returns A new, editable option.
 */
function createEmptyPropertyOption(
  propertyId: Id,
  isTranslatable: boolean,
  rank = 0,
): NonNullable<Property['values']>[number] {
  const id = propertyNanoId(12)
  return {
    id,
    propertyId,
    rank,
    value: '',
    i18n: isTranslatable ? toEmptyPropertyValueI18n(id) : undefined,
  }
}

/**
 * Initialise a field, including one empty option for a Select component.
 * @param form Mutable property form.
 * @param fieldDiscriminator Classifier or specifier family.
 * @param projectId Owning project.
 * @param classifierComponents Available classifier widgets.
 * @param specifierComponents Available specifier widgets.
 * @param options Optional ownership and default overrides.
 * @returns Nothing; updates the form in place.
 */
export function addProjectPropertyForType(
  form: FormDataUpdaterForm<PropertyFormData>,
  fieldDiscriminator: PropertyDiscriminator,
  projectId: string,
  classifierComponents: readonly string[],
  specifierComponents: readonly string[],
  options?: {
    projectId?: string | null
    organisationId?: string | null
    hubId?: string | null
    scope?: 'project' | 'organisation' | 'hub'
    isDefaultEnabled?: boolean
  },
): void {
  const id = propertyNanoId(12)
  const component =
    fieldDiscriminator === 'classifier'
      ? classifierComponents[0]
      : specifierComponents[0]
  const scope = options?.scope ?? 'project'
  const resolvedProjectId =
    options && 'projectId' in options ? (options.projectId ?? null) : projectId || null

  const newProperty: PropertyNew & { id: Id; isEnabled?: boolean } = {
    id,
    projectId: resolvedProjectId,
    organisationId: options?.organisationId ?? null,
    hubId: options?.hubId ?? null,
    scope,
    isDefaultEnabled: options?.isDefaultEnabled ?? false,
    isUserContributable: false,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString(),
    isEnabled: true,
    type: fieldDiscriminator,
    key: createPropertyKey(),
    rank: 0,
    component,
    isTranslatable: fieldDiscriminator === 'classifier',
    values:
      component === 'SelectField'
        ? [createEmptyPropertyOption(id, fieldDiscriminator === 'classifier')]
        : fieldDiscriminator === 'classifier'
          ? []
          : null,
    min: null,
    max: null,
    i18n: toEmptyPropertyI18n(id),
  }

  const automaticKeys = automaticPropertyKeys.get(form) ?? new Map<Id, string>()
  automaticKeys.set(id, newProperty.key)
  automaticPropertyKeys.set(form, automaticKeys)

  mutatePropertyFormData(form, currentProperties => {
    currentProperties.unshift(newProperty as Property)
    currentProperties.forEach((property, index) => {
      property.rank = index
    })
  })
}

export function removeProjectPropertyForType(
  form: FormDataUpdaterForm<PropertyFormData>,
  fieldDiscriminator: PropertyDiscriminator,
  propertyId: Id,
): void {
  mutatePropertyFormData(form, currentProperties => {
    const propertyIndex = currentProperties.findIndex(
      property => property.id === propertyId,
    )
    if (propertyIndex >= 0) {
      currentProperties.splice(propertyIndex, 1)
      rerankPropertiesByType(currentProperties, fieldDiscriminator)
    }
  })
}

export function removeProjectProperty(
  form: FormDataUpdaterForm<PropertyFormData>,
  propertyId: Id,
): void {
  mutatePropertyFormData(form, currentProperties => {
    const propertyIndex = currentProperties.findIndex(
      property => property.id === propertyId,
    )
    if (propertyIndex < 0) return
    currentProperties.splice(propertyIndex, 1)
    const ordered = [...currentProperties].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
    ordered.forEach((property, index) => {
      property.rank = index
    })
  })
}

export function changeProjectPropertyRank(
  form: FormDataUpdaterForm<PropertyFormData>,
  fieldDiscriminator: PropertyDiscriminator,
  propertyIdToMove: Id,
  direction: 'up' | 'down',
): void {
  mutatePropertyFormData(form, allProperties => {
    const relevantProps = allProperties.filter(
      property => property.type === fieldDiscriminator,
    )
    const ordered = [...relevantProps].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
    const currentIndex = ordered.findIndex(property => property.id === propertyIdToMove)
    if (currentIndex < 0) return
    const nextIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1
    const reordered = reorderRankedItems(relevantProps, propertyIdToMove, nextIndex)
    if (!reordered) return

    const rankById = new Map(reordered.map(property => [property.id, property.rank]))
    for (const property of allProperties) {
      if (property.type !== fieldDiscriminator || !rankById.has(property.id)) continue
      property.rank = rankById.get(property.id) as number
    }
  })
}

export function changeProjectPropertyRankUnified(
  form: FormDataUpdaterForm<PropertyFormData>,
  propertyIdToMove: Id,
  direction: 'up' | 'down',
): void {
  mutatePropertyFormData(form, allProperties => {
    const ordered = [...allProperties].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
    const currentIndex = ordered.findIndex(property => property.id === propertyIdToMove)
    if (currentIndex < 0) return
    const nextIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1
    const reordered = reorderRankedItems(ordered, propertyIdToMove, nextIndex)
    if (!reordered) return

    const rankById = new Map(reordered.map(property => [property.id, property.rank]))
    for (const property of allProperties) {
      if (!rankById.has(property.id)) continue
      property.rank = rankById.get(property.id) as number
    }
  })
}

/**
 * Update a definition and keep its component-specific defaults consistent.
 * @param form Mutable property form.
 * @param propertyId Definition to update.
 * @param key Definition field to change.
 * @param value New field value.
 * @returns Nothing; updates the form in place.
 * @remarks Selecting SelectField seeds a blank option only when no options exist.
 */
export function updateProjectPropertyBase(
  form: FormDataUpdaterForm<PropertyFormData>,
  propertyId: Id,
  key:
    | 'key'
    | 'component'
    | 'min'
    | 'max'
    | 'isTranslatable'
    | 'dateResolution'
    | 'timeMaxHour'
    | 'dataType'
    | 'cardinality'
    | 'presentation'
    | 'audience'
    | 'isDefaultEnabled'
    | 'isEnabled',
  value: string | number | null | boolean,
): void {
  mutatePropertyFormData(form, allProperties => {
    const target = allProperties.find(property => property.id === propertyId)
    if (!target) return

    const isPropertyEnabled = (property: Property): boolean => {
      if (property.scope === 'project') return true
      return typeof (property as Property & { isEnabled?: boolean }).isEnabled ===
        'boolean'
        ? Boolean((property as Property & { isEnabled?: boolean }).isEnabled)
        : Boolean(property.isDefaultEnabled)
    }

    // Any explicit API-name edit permanently opts this draft out of automatic naming.
    if (key === 'key') automaticPropertyKeys.get(form)?.delete(propertyId)
    const wasEnabledBeforeChange = isPropertyEnabled(target)

    ;(target as Record<string, unknown>)[key] = value
    if (key === 'dateResolution') {
      target.min = null
      target.max = null
    }
    if (key === 'dataType' && value !== 'text') target.isTranslatable = false
    if (key === 'component') {
      target.dataType =
        value === 'ListField'
          ? 'list'
          : value === 'LinkField'
            ? 'link'
            : value === 'DateRangeField'
              ? 'dateRange'
              : value === 'TimeRangeField'
                ? 'timeRange'
                : 'text'
      target.cardinality = value === 'ListField' ? 'many' : 'one'
      target.presentation = value === 'LinkField' ? 'labelledLinks' : 'text'
      if (
        value === 'ListField' ||
        value === 'LinkField' ||
        value === 'DateRangeField' ||
        value === 'TimeRangeField'
      ) {
        target.isTranslatable = false
        target.min = null
        target.max = null
      }
      target.dateResolution ??= 'day'
      target.timeMaxHour ??= 24
    }

    // When an inherited property is explicitly added to a project, place it at the
    // end of the currently enabled window so rank controls stay bounded to active items.
    if (
      key === 'isEnabled' &&
      value === true &&
      target.scope !== 'project' &&
      !wasEnabledBeforeChange
    ) {
      const orderedWithoutTarget = allProperties
        .filter(property => property.id !== target.id)
        .sort((left, right) => (left.rank ?? 0) - (right.rank ?? 0))
      const firstDisabledInheritedIndex = orderedWithoutTarget.findIndex(
        property => property.scope !== 'project' && !isPropertyEnabled(property),
      )
      target.rank =
        firstDisabledInheritedIndex >= 0
          ? firstDisabledInheritedIndex
          : orderedWithoutTarget.length
    }

    if (key === 'component' && typeof value === 'string') {
      const inferredType =
        value === 'SelectField' || value === 'RangeField' || value === 'ToggleField'
          ? ('classifier' as const)
          : ('specifier' as const)
      target.type = inferredType
      if (value === 'RangeField' || value === 'PhoneField') {
        target.isTranslatable = false
      }
      if (inferredType === 'specifier') {
        target.values = []
      } else if (!Array.isArray(target.values)) {
        target.values = []
      }
      // Seed newly selected lists without replacing existing options or re-adding removed rows.
      if (value === 'SelectField' && !target.values?.length) {
        target.values = [
          createEmptyPropertyOption(target.id, Boolean(target.isTranslatable)),
        ]
      }
    }
    if (
      key === 'isTranslatable' &&
      value === false &&
      target.type === 'classifier' &&
      Array.isArray(target.values)
    ) {
      target.values = target.values.map(currentValue => ({
        ...currentValue,
        value: getFirstAvailablePropertyValueText(currentValue),
      }))
    }

    if (key === 'isEnabled') {
      const getInheritedTailSpecificity = (property: Property): number => {
        if (property.scope === 'organisation') return 0
        if (property.scope === 'hub' && property.hubId) return 1
        if (property.scope === 'hub') return 2
        return 3
      }
      const getPropertyDisplayName = (property: Property): string =>
        (
          (property.i18n as WritableI18nRecord | undefined)?.en?.label ??
          property.key ??
          ''
        )
          .toString()
          .toLowerCase()

      const normalized = [...allProperties].sort((left, right) => {
        const leftDisabledInherited =
          left.scope !== 'project' && !isPropertyEnabled(left)
        const rightDisabledInherited =
          right.scope !== 'project' && !isPropertyEnabled(right)

        if (leftDisabledInherited !== rightDisabledInherited) {
          return leftDisabledInherited ? 1 : -1
        }

        if (leftDisabledInherited && rightDisabledInherited) {
          const specificityDiff =
            getInheritedTailSpecificity(left) - getInheritedTailSpecificity(right)
          if (specificityDiff !== 0) return specificityDiff
          return getPropertyDisplayName(left).localeCompare(
            getPropertyDisplayName(right),
          )
        }

        return (left.rank ?? 0) - (right.rank ?? 0)
      })

      normalized.forEach((property, index) => {
        property.rank = index
      })
    }
  })
}

/** Update one property text or verification field in its own content language.
 * @param form Owning form. @param propertyId Definition identity. @param locale Content tag. @param key Locale field. @param value Authored content or verification flag.
 * @returns Nothing; creates missing locale buckets without a UI-language fallback.
 */
export function updateProjectPropertyI18n(
  form: FormDataUpdaterForm<PropertyFormData>,
  propertyId: Id,
  locale: string,
  key: 'label' | 'placeholder' | 'labelGen' | 'placeholderGen',
  value: string | boolean,
): void {
  mutatePropertyById(form, propertyId, target => {
    target.i18n ??= {}
    const localeKey = contentFormKey(locale)
    const localeEntry = (target.i18n as WritableI18nRecord)[localeKey] ?? {
      locale: contentStorageTag(locale),
      label: '',
      labelGen: false,
      placeholder: '',
      placeholderGen: false,
    }
    ;(target.i18n as WritableI18nRecord)[localeKey] = localeEntry
    if (key === 'labelGen' || key === 'placeholderGen') {
      Object.assign(
        localeEntry,
        setGeneratedTranslation(
          localeEntry,
          key.slice(0, -3),
          value === true || value === 'true',
          true,
        ),
      )
    } else {
      localeEntry[key] = value
      localeEntry[`${key}Gen`] = false
    }
    // Follow English labels only while the generated API name remains untouched.
    const automaticKeys = automaticPropertyKeys.get(form)
    if (
      key === 'label' &&
      localeKey === 'en' &&
      typeof value === 'string' &&
      automaticKeys?.has(propertyId) &&
      automaticKeys.get(propertyId) === target.key
    ) {
      const nextKey = propertyKeyFromLabel(value)
      if (nextKey) {
        target.key = nextKey
        automaticKeys.set(propertyId, nextKey)
      }
    }
  })
}

// ───────────────────────
// 3.2.3 PROPERTY VALUE MUTATORS
// ───────────────────────

/**
 * Append a blank option with a stable ID and the next rank.
 * @param form Mutable property form.
 * @param propertyId Owning definition.
 * @returns Nothing; updates the form in place.
 */
export function addProjectPropertyValue(
  form: FormDataUpdaterForm<PropertyFormData>,
  propertyId: Id,
): void {
  mutatePropertyById(form, propertyId, target => {
    const values = (target.values || []) as NonNullable<Property['values']>
    values.push(
      createEmptyPropertyOption(
        propertyId,
        Boolean(target.isTranslatable),
        values.length,
      ),
    )
    target.values = values
  })
}

/** Sort option columns using the selected content language.
 * @param form Owning form. @param propertyId Definition identity. @param locale Content tag supplying the sort text.
 * @returns Nothing; updates ranks while preserving option IDs and every translation.
 */
export function sortProjectPropertyValuesAlphabetically(
  form: FormDataUpdaterForm<PropertyFormData>,
  propertyId: Id,
  locale: string,
): void {
  mutatePropertyById(form, propertyId, target => {
    if (!target.values || target.values.length < 2) return

    const localeKey = contentFormKey(locale)
    const sortedValues = [...target.values].sort((left, right) => {
      const leftLocalized =
        (
          (left.i18n as WritableI18nRecord | undefined)?.[localeKey] as
            | { value?: string }
            | undefined
        )?.value ?? ''
      const rightLocalized =
        (
          (right.i18n as WritableI18nRecord | undefined)?.[localeKey] as
            | { value?: string }
            | undefined
        )?.value ?? ''

      const leftText = (
        leftLocalized.trim() || getFirstAvailablePropertyValueText(left)
      ).trim()
      const rightText = (
        rightLocalized.trim() || getFirstAvailablePropertyValueText(right)
      ).trim()

      const byText = leftText.localeCompare(rightText, undefined, {
        numeric: true,
        sensitivity: 'base',
      })
      if (byText !== 0) return byText

      return (left.rank ?? 0) - (right.rank ?? 0)
    })

    target.values = sortedValues.map((value, index) => ({
      ...value,
      rank: index,
    }))
  })
}

export function updateProjectPropertyValue(
  form: FormDataUpdaterForm<PropertyFormData>,
  propertyId: Id,
  valueId: Id,
  key: 'value' | 'icon',
  value: string,
): void {
  mutatePropertyValueById(form, propertyId, valueId, targetValue => {
    if (key === 'icon') targetValue.icon = value || null
    else targetValue.value = value
  })
}

export function removeProjectPropertyValue(
  form: FormDataUpdaterForm<PropertyFormData>,
  propertyId: Id,
  valueId: Id,
): void {
  mutatePropertyById(form, propertyId, target => {
    if (!target.values) return
    target.values = target.values
      .filter(value => value.id !== valueId)
      .map((value, index) => ({ ...value, rank: index }))
  })
}

export function reorderProjectPropertyValue(
  form: FormDataUpdaterForm<PropertyFormData>,
  propertyId: Id,
  valueId: Id,
  targetIndex: number,
): void {
  mutatePropertyById(form, propertyId, target => {
    if (!target.values) return
    const reordered = reorderRankedItems(target.values, valueId, targetIndex)
    if (!reordered) return
    target.values = reordered
  })
}

/** Update one translated option cell and mark it as authored.
 * @param form Owning form. @param propertyId Definition identity. @param valueId Option identity. @param locale Content tag. @param key Value field. @param value Authored text.
 * @returns Nothing; creates the locale bucket while preserving sibling cells.
 */
export function updateProjectPropertyValueI18n(
  form: FormDataUpdaterForm<PropertyFormData>,
  propertyId: Id,
  valueId: Id,
  locale: string,
  key: 'value',
  value: string,
): void {
  mutatePropertyValueById(form, propertyId, valueId, targetValue => {
    targetValue.i18n ??= {}
    const localeKey = contentFormKey(locale)
    const localeEntry = (targetValue.i18n as WritableI18nRecord)[localeKey] ?? {
      locale: contentStorageTag(locale),
      value: '',
      valueGen: false,
    }
    ;(targetValue.i18n as WritableI18nRecord)[localeKey] = localeEntry
    localeEntry[key] = value
    localeEntry.valueGen = false
  })
}

// ───────────────────────
// 3.2.4 LOCALE MUTATORS
// ───────────────────────

/** Fill missing text and option translations in one content language, optionally scoped to one cell.
 * @param form Owning form. @param propertyId Definition identity. @param sourceLocale Source content tag. @param targetLocale Target content tag.
 * @param origin Optional field or option identity; omitted callers retain whole-definition translation.
 * @remarks Existing target content and sibling cells outside the chosen origin are preserved.
 * @returns Whether provider results were applied; existing target content is retained.
 */
export async function translateProjectPropertyLocale(
  form: FormDataUpdaterForm<PropertyFormData>,
  propertyId: Id,
  sourceLocale: string,
  targetLocale: string,
  origin?: PropertyTranslationOrigin,
): Promise<boolean> {
  const current = form.fields.value().data
  const property = (current?.properties || []).find(item => item.id === propertyId)
  if (!property) return false

  // Scope the provider payload before requesting translations so sibling cells stay untouched.
  const translationPayload = collectMissingPropertyTranslations(
    property,
    sourceLocale,
    targetLocale,
    origin,
  )
  if (!translationPayload || translationPayload.texts.length === 0) return false

  const translatedTexts = await requestPropertyTranslations(
    sourceLocale,
    targetLocale,
    translationPayload.texts,
  )
  if (
    !translatedTexts ||
    translatedTexts.length !== translationPayload.origins.length
  ) {
    return false
  }

  applyPropertyTranslations(
    form,
    propertyId,
    targetLocale,
    translationPayload.origins,
    translatedTexts,
  )

  return true
}

/** Clear one content language across labels, placeholders and option cells.
 * @param form Owning form. @param propertyId Definition identity. @param targetLocale Content tag to clear.
 * @returns Nothing; retains option identities and other languages.
 */
export function resetProjectPropertyLocale(
  form: FormDataUpdaterForm<PropertyFormData>,
  propertyId: Id,
  targetLocale: string,
): void {
  mutatePropertyById(form, propertyId, targetProperty => {
    const targetFormLocale = contentFormKey(targetLocale)
    if (!targetProperty.i18n?.[targetFormLocale]) return

    targetProperty.i18n[targetFormLocale].label = ''
    targetProperty.i18n[targetFormLocale].placeholder = ''
    for (const value of targetProperty.values || []) {
      if (!value.i18n?.[targetFormLocale]) continue
      value.i18n[targetFormLocale].value = ''
    }
  })
}

// ═══════════════════════
// 4. DISPLAY
// ═══════════════════════

export function propertyValuesToLocalisedOptions(
  appCtx: ResourceViewCtx,
  propertyValues: PropertyValue[],
): Map<Id, string> {
  return new Map(
    propertyValues.map(pv => [
      pv.id,
      pv.value ??
        getI18n<PropertyValueI18nDB>(
          { i18n: (pv.i18n as Record<Locale, PropertyValueI18nDB>) ?? null },
          'value',
          appCtx.getUserPreferences(),
          m.jumpy_misty_panther_scold(),
        ),
    ]),
  )
}

/**
 * Formats the display text for selected values of a *single* categorical filter property.
 * Displays selected property values in a user-friendly format.
 */
export function displaySelectedProperties(
  selectedPropertyValueIds: Id[], // Array of selected display values (e.g., ["A", "B"])
  localisedOptions: Map<Id, string>, // Available display values from property definition
): string {
  if (!selectedPropertyValueIds || selectedPropertyValueIds.length === 0) {
    return m.filters__all()
  }

  if (selectedPropertyValueIds.length === 1) {
    return localisedOptions.get(selectedPropertyValueIds[0]) || '?'
  } else {
    // Format as "ValueA, ValueB & ValueC"
    const translatedValues = selectedPropertyValueIds.map(
      id => localisedOptions.get(id) || '?',
    )
    return (
      translatedValues.slice(0, -1).join(', ') +
      ' & ' +
      translatedValues[translatedValues.length - 1]
    )
  }
}

/**
 * Summarizes the *active* property filters for a given layer.
 */
export function displaySelectedFilters(
  appCtx: ResourceViewCtx,
  layerFilters: Record<Id, string[] | RangeFilterValue> | undefined, // Filters for the specific layer
  properties: Property[] | undefined, // Property definitions for the layer's project
): string {
  if (!layerFilters || !properties || Object.keys(layerFilters).length === 0) {
    return ''
  }

  // Create a map for efficient property lookup by ID
  const propertyMap = new Map(properties.map(p => [p.id, p]))

  // Get active filter property IDs and their labels
  const activeFilterLabels: string[] = []

  for (const [propertyId, value] of Object.entries(layerFilters)) {
    let isActive = false

    // Check if filter is active
    if (Array.isArray(value)) {
      // Categorical: active if array is not empty
      isActive = value.length > 0
    } else if (
      typeof value === 'object' &&
      value !== null &&
      'rangeMin' in value &&
      'globalMin' in value
    ) {
      // Range: active if range differs from global min/max
      const rangeValue = value as RangeFilterValue
      isActive =
        rangeValue.rangeMin !== rangeValue.globalMin ||
        rangeValue.rangeMax !== rangeValue.globalMax
    }

    if (isActive) {
      // Look up property by ID (not key!)
      const property = propertyMap.get(propertyId)
      if (property) {
        const label =
          getI18n(property, 'label', appCtx.getUserPreferences()) || property.key
        activeFilterLabels.push(label)
      } else {
        // Fallback if property not found
        activeFilterLabels.push(propertyId)
      }
    }
  }

  if (activeFilterLabels.length === 0) {
    return ''
  }

  // Format the summary string based on the count
  if (activeFilterLabels.length === 1) {
    return m.filters__filtering_for({
      properties: `<span class="text-sky-600 font-mono">${activeFilterLabels[0]}</span>`,
    })
  } else {
    // Format as "LabelA, LabelB & LabelC" for more than one
    const formattedLabels = activeFilterLabels.map(
      label => `<span class="text-sky-600 font-mono">${label}</span>`,
    )
    const lastLabel = formattedLabels.pop()
    return m.filters__filtering_for({
      properties: `${formattedLabels.join(', ')} & ${lastLabel}`,
    })
  }
}

export function displayRangeFilter(
  min: number,
  max: number,
  values: [number, number],
): string {
  if (min === values[0] && max === values[1]) {
    return m.filters__all()
  } else if (values[0] === values[1]) {
    return `${m.filters__only()} ${values[0]} ${m.menu_stars()}`
  } else {
    return m.filters__between({
      min: values[0],
      max: values[1],
    })
  }
}

// ═══════════════════════
// 5. FILTERING
// ═══════════════════════

/**
 * Gets feature IDs filtered by property filters.
 * Returns all features if no property filters are active.
 */
export function getFeatureIdsForProperties(appCtx: ResourceViewCtx): Id[] {
  // If there are no property filters at all, return all features
  if (Object.keys(appCtx.filters.values.feature.properties ?? {}).length === 0) {
    return Array.from(appCtx.features.keys())
  }

  const featureList = Array.from(appCtx.features.values())

  const filteredIds = featureList
    .filter((feature: Feature | FeatureFromCollection) => {
      // Get filters specific to this feature's layer
      const layerFilters = appCtx.filters.values.feature.properties?.[feature.layerId]

      // If no filters for this layer, feature passes
      if (!layerFilters || Object.keys(layerFilters).length === 0) {
        return true
      }

      // Check if feature matches ALL filters for its layer
      return Object.entries(layerFilters).every(([propertyId, filterValue]) => {
        // Empty categorical filter matches all
        if (Array.isArray(filterValue) && filterValue.length === 0) {
          return true
        }

        // A reset interval is inactive even when this feature has no stored value.
        if (
          !Array.isArray(filterValue) &&
          filterValue.rangeMin === filterValue.globalMin &&
          filterValue.rangeMax === filterValue.globalMax
        )
          return true
        // Find the feature's property by property ID
        const featureProperty = feature.properties.find(
          (fp: FeatureProperty) => fp.propertyId === propertyId,
        )

        if (!featureProperty) {
          return false // Feature doesn't have this property
        }

        // Get the property definition to check type and component
        const property = appCtx.cache.property.get(propertyId)
        if (!property) {
          console.error(`Property definition not found for propertyId: ${propertyId}`)
          return true // Property definition not found, so we keep showing it
        }

        // Interval selection matches overlap; unknown versions never match an active filter.
        if (isRangeProperty(property)) {
          if (Array.isArray(filterValue)) return false
          if (
            filterValue.rangeMin === filterValue.globalMin &&
            filterValue.rangeMax === filterValue.globalMax
          )
            return true
          try {
            const raw = normalizeRangeValue(property, featureProperty.valueJson)
            if (!raw) return false
            const interval = RangeValueSchema.parse(JSON.parse(raw))
            return (
              interval.start <= filterValue.rangeMax &&
              interval.end >= filterValue.rangeMin
            )
          } catch {
            return false
          }
        }
        // Handle different property types and components
        if (property.type === 'classifier' && property.component === 'SelectField') {
          // Categorical filter: check if feature's PropertyValue ID is in selected IDs
          if (Array.isArray(filterValue)) {
            return displayPropertyValueIds(featureProperty).some(id =>
              filterValue.includes(id),
            )
          }
          return false
        } else if (
          property.type === 'classifier' &&
          property.component === 'RangeField'
        ) {
          if (Array.isArray(filterValue)) return false
          // If the range filter is set in the globalMin/Max range we should not fail any features
          if (
            filterValue.rangeMin === filterValue.globalMin &&
            filterValue.rangeMax === filterValue.globalMax
          ) {
            return true
          }

          // Range filter: check if numeric value is within range
          if (
            typeof filterValue === 'object' &&
            filterValue !== null &&
            'rangeMin' in filterValue &&
            'rangeMax' in filterValue
          ) {
            // If no value available, consider it as not matching the filter
            if (!featureProperty.value) {
              return false
            }

            const numericValue = Number(featureProperty.value)
            return (
              !Number.isNaN(numericValue) &&
              numericValue >= filterValue.rangeMin &&
              numericValue <= filterValue.rangeMax
            )
          }
          return false
        }

        // For other property types/components, return true for now
        return true
      })
    })
    .map(feature => feature.id)

  return filteredIds
}

// ═══════════════════════
// 6. FEATURE PROPERTY :: GETTERS
// ═══════════════════════

/**
 * Gets properties for a display FeatureCard.
 *
 * @param appCtx - The application context.
 * @param layerId - The ID of the layer to get the properties for.
 * @param feature - The feature to get the properties for.
 * @returns The properties for the feature.
 * @remarks Card payloads must have server-normalized layer visibility. Their
 * hydrated definitions remain usable before separate metadata caches load.
 */
export function getFeatureCardDisplayProperties(
  appCtx: ResourceViewCtx,
  layerId: Id,
  feature: Feature,
): Omit<FeatureProperty, 'featureId'>[] {
  if (!layerId) {
    return []
  }
  // Card responses already contain hydrated, visibility-filtered properties.
  // Prefer detailed layer metadata when available; compact query rows omit it.
  const layerProperties =
    appCtx.cache.layer.get(layerId)?.properties ??
    appCtx.queries.rows.layer.find(l => l.id === layerId)?.properties

  // Show all visible fields, not only user-contributable ones, with their definitions.
  return sortFeatureProperties(
    feature.properties.flatMap(featureProperty => {
      if (
        layerProperties &&
        !layerProperties.some(
          row => row.propertyId === featureProperty.propertyId && row.isVisible,
        )
      )
        return []

      const cached = appCtx.cache.property.get(featureProperty.propertyId)
      const property =
        cached &&
        (!featureProperty.property ||
          cached.modifiedAt === featureProperty.property.modifiedAt)
          ? cached
          : (featureProperty.property ?? cached)
      if (
        !property ||
        property.audience === 'internal' ||
        (property.type !== 'classifier' && property.type !== 'specifier') ||
        property.key === 'grade'
      )
        return []

      return [{ ...featureProperty, property }]
    }),
  )
}

/**
 * Gets properties for an editable FeatureCard.
 *
 * @remark While properties are defined at the project level, at the
 * layer level (layerProperty) we define where they
 * are to be included for that particular layer (isVisible) and whether
 * they are editable by the public - i.e. whether they can be set as part
 * of a newFeature flow.
 */
export function getFeatureCardEditableProperties(
  appCtx: ResourceViewCtx,
  layerId: Id,
  isGradeProperty: boolean = false,
): Omit<FeatureProperty, 'featureId'>[] {
  if (!layerId) {
    return []
  }
  // ASSERT : Layer exists
  const layer = appCtx.cache.layer.get(layerId)
  if (!layer) {
    console.warn(`Layer ${layerId} not found`)
    return []
  }

  // Get categorical and specifier properties that are user contributable
  const layerProperties =
    layer.properties
      ?.filter(layerProp => {
        const property = appCtx.cache.property.get(layerProp.propertyId ?? '')
        return (
          property &&
          property.audience !== 'internal' &&
          (property.type === 'classifier' || property.type === 'specifier') &&
          layerProp.isVisible === true &&
          layerProp.isUserContributable === true &&
          (isGradeProperty ? property.key === 'grade' : property.key !== 'grade')
        )
      })
      .map(layerProp => {
        const property = appCtx.cache.property.get(layerProp.propertyId ?? '')
        return {
          property,
          propertyId: layerProp.propertyId,
        }
      })
      .filter(
        (item): item is { property: Property; propertyId: Id } =>
          item.property !== undefined,
      ) || []

  return sortFeatureProperties(layerProperties)
}

/**
 * Gets property values for a categorical property from the cache.
 *
 * @param appCtx - The application context.
 * @param propertyId - The ID of the property to get the values for.
 * @returns A map of property value IDs to their localised values.
 */
export function getLocalisedPropertyValues(
  appCtx: ResourceViewCtx,
  propertyId: Id,
): Map<Id, string> {
  const property = appCtx.cache.property.get(propertyId)
  if (!property?.values) return new Map<Id, string>()
  return propertyValuesToLocalisedOptions(appCtx, property.values)
}

/**
 * Gets a feature property by property ID from the new feature context.
 *
 * @param appCtx - The application context.
 * @param propertyId - The ID of the property to get the values for.
 * @param featureId - Optional feature ID to get the property for.
 * If not provided, the property will be searched for in the new feature context.
 */
export function getFeatureProperty(
  appCtx: ResourceViewCtx,
  propertyId: Id,
  featureId?: Id | null,
): FeatureProperty | null {
  if (!featureId) {
    // ASSERT : newFeature exists
    if (!appCtx.draft.current?.feature?.properties) return null
    return appCtx.draft.current.feature.properties.find(
      p => p && p.propertyId === propertyId,
    ) as FeatureProperty | null
  } else {
    return appCtx.features
      .get(featureId)
      ?.properties.find(p => p && p.propertyId === propertyId) as FeatureProperty | null
  }
}

/**
 * Gets the universal specifier value for a property.
 *
 * @param appCtx - The application context.
 * @param propertyId - The ID of the property to get the values for.
 * @returns The universal specifier value for the property.
 */
export function getUniversalSpecifierValue(
  appCtx: ResourceViewCtx,
  propertyId: Id,
): string | undefined | null {
  const featureProperty = getFeatureProperty(appCtx, propertyId)
  if (!featureProperty) return null
  return featureProperty.value
}

/**
 * Gets the i18n specifier value for a property in the current locale.
 *
 * @param appCtx - The application context.
 * @param propertyId - The ID of the property to get the values for.
 * @returns The i18n specifier value for the property.
 */
export function getI18nSpecifierValue(
  appCtx: ResourceViewCtx,
  propertyId: Id,
): string | undefined {
  const featureProperty = getFeatureProperty(appCtx, propertyId)
  if (!featureProperty) return undefined
  const result = getI18n<FeaturePropertyI18nDB>(
    {
      i18n:
        (featureProperty.i18n as Record<Locale, FeaturePropertyI18nDB> | undefined) ??
        null,
    },
    'value',
    appCtx.getUserPreferences(),
  )
  return result ?? undefined
}

/**
 * Gets the classifier value ID for a property.
 *
 * @param appCtx - The application context.
 * @param propertyId - The ID of the property to get the values for.
 * @returns The classifier value ID for the property.
 */
export function getClassifierValueId(
  appCtx: ResourceViewCtx,
  propertyId: Id,
): string | undefined {
  const featureProperty = getFeatureProperty(appCtx, propertyId)
  const valueId = featureProperty?.propertyValueId
  return valueId && valueId !== null ? valueId : undefined
}

// ═══════════════════════
// 6. FEATURE PROPERTY :: SETTERS
// ═══════════════════════

/**
 * Updates a feature property in the new feature context.
 *
 * @param appCtx - The application context.
 * @param propertyId - The ID of the property to update.
 * @param updates - The updates to apply to the property.
 */
export function updateFeatureProperty(
  appCtx: ResourceViewCtx,
  propertyId: Id,
  updates: Partial<FeatureProperty>,
): void {
  const existingProperty = getFeatureProperty(appCtx, propertyId)

  if (existingProperty) {
    // Update existing property
    Object.assign(existingProperty, updates)
  } else {
    // Create new property
    updateNewFeatureProperty(appCtx, propertyId, updates)
  }
}

/**
 * Updates a feature property's i18n value.
 *
 * @remark This function is used to provide a way to update the i18n value of a property.
 * By default we assume that the user is making a contribution in their own locale.
 * @todo Add UI support for providing values in other locales (i.e. allow users-translatable)
 * values.
 *
 * @param appCtx - The application context.
 * @param propertyId - The ID of the property to update.
 * @param locale - The locale to update the property for.
 * @param value - The value to update the property to.
 * @param valueGen - Whether the value is generated.
 */
export function updateFeatureI18nProperty(
  appCtx: ResourceViewCtx,
  propertyId: Id,
  locale: Locale,
  value: string,
  valueGen: boolean = false,
): void {
  const existingProperty = getFeatureProperty(appCtx, propertyId)

  if (existingProperty) {
    // Update existing property's i18n
    if (!existingProperty.i18n) {
      existingProperty.i18n = {}
    }
    existingProperty.i18n[toLocaleKey(locale)] = {
      featureId: existingProperty.featureId ?? '',
      propertyId,
      locale,
      value,
      valueGen,
    }
  } else {
    // Create new property with i18n
    updateNewFeatureProperty(appCtx, propertyId, {
      value: '',
      i18n: { [locale]: { locale, value, valueGen } },
    })
  }
}

/**
 * Updates a property in the new feature context
 *
 * @param appCtx - The application context.
 * @param propertyId - The ID of the property to update.
 * @param object - The object to update the property with.
 */
export function updateNewFeatureProperty(
  appCtx: ResourceViewCtx,
  propertyId: Id,
  object: Partial<FeatureProperty>,
): void {
  if (!appCtx.draft.current?.feature) {
    return
  }

  // Initialize properties array if it doesn't exist
  if (!appCtx.draft.current.feature.properties) {
    appCtx.draft.current.feature.properties = []
  }

  const currentProperties = appCtx.draft.current.feature.properties
  const propIndex = currentProperties.findIndex(p => p?.propertyId === propertyId)

  let updatedProperties: typeof currentProperties

  if (propIndex >= 0) {
    // Update existing property
    updatedProperties = [...currentProperties]
    const current = updatedProperties[propIndex]
    if (!current) return
    updatedProperties[propIndex] = {
      ...current,
      ...object,
    }
  } else {
    // Create new property
    const fallbackProperty = appCtx.cache.property.get(propertyId)
    const resolvedProperty =
      (object as { property?: Property }).property ?? fallbackProperty
    if (!resolvedProperty) return

    const newProperty: UserContributedFeatureProperty = {
      property: resolvedProperty,
      propertyId,
      value: '',
      ...object,
    }

    // Only add i18n if it's provided in the object
    if (object.i18n) {
      newProperty.i18n = object.i18n
    }

    updatedProperties = [...appCtx.draft.current.feature.properties, newProperty]
  }

  // Create a new newFeature object to ensure reactivity
  appCtx.draft.updateField('properties', updatedProperties)
}

/**
 * Updates a feature property's i18n value in the new feature context
 *
 * @param appCtx - The application context.
 * @param propertyId - The ID of the property to update.
 * @param object - The object to update the property with.
 * @param locale - The locale to update the property for.
 */
export function updateNewFeatureI18nProperty(
  appCtx: ResourceViewCtx,
  propertyId: Id,
  object: Partial<FeaturePropertyI18nDB>,
  locale: Locale,
): void {
  const properties = appCtx.draft.current?.feature?.properties
  if (!properties) return

  const propIndex = properties.findIndex(p => p?.propertyId === propertyId)
  if (propIndex < 0) return

  const targetProperty = properties[propIndex]
  if (!targetProperty) return
  targetProperty.i18n ??= {}

  const currentLocaleEntry = targetProperty.i18n[locale] ?? {
    locale,
    value: '',
    valueGen: false,
  }

  targetProperty.i18n[locale] = {
    ...currentLocaleEntry,
    ...(object as Partial<typeof currentLocaleEntry>),
    locale,
  }
}

/**
 * Handles categorical property change for new features.
 *
 * @param appCtx - The application context.
 * @param propertyId - The ID of the property to update.
 * @param propertyValueId - The ID of the property value to update.
 */
export function handleCategoricalChange(
  appCtx: ResourceViewCtx,
  propertyId: Id,
  propertyValueId: Id,
): void {
  updateFeatureProperty(appCtx, propertyId, {
    propertyValueId: propertyValueId,
  })
}

/**
 * Handles specifier property change for new features.
 *
 * @param appCtx - The application context.
 * @param propertyId - The ID of the property to update.
 * @param locale - The locale to update the property for.
 * @param newValue - The new value to update the property to.
 */
export function handleSpecifierChange(
  appCtx: ResourceViewCtx,
  propertyId: Id,
  locale: LocaleExtended,
  newValue: string,
): void {
  const property = appCtx.cache.property.get(propertyId)

  if (
    property &&
    (property.dataType === 'link' ||
      isRangeProperty(property) ||
      isMultiSelectProperty(property))
  ) {
    updateFeatureProperty(appCtx, propertyId, {
      value: null,
      valueJson: newValue,
      propertyValueId: null,
    })
  } else if (property?.isTranslatable && locale !== 'core') {
    // Translatable property - use i18n structure
    updateFeatureI18nProperty(appCtx, propertyId, locale as Locale, newValue)
  } else {
    // Non-translatable property - just set value
    updateFeatureProperty(appCtx, propertyId, {
      value: newValue,
    })
  }
}
