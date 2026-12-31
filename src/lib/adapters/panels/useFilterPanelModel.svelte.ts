import {
  formatRangeEndpoint,
  isRangeProperty,
  rangeDomain,
} from '#lib/properties/range.js'
// SVELTE
import { untrack } from 'svelte'
// I18N
import { getI18n, m } from '#lib/i18n.js'
// SERVICES
import {
  displayRangeFilter,
  displaySelectedFilters,
  displaySelectedProperties,
  getGroupedClassifierProperties,
  propertyValuesToLocalisedOptions,
  setRangePropertyFilter,
  resetCategoricalPropertyFilter,
  setCategoricalPropertyFilter,
} from '#lib/client/services/property.js'
import { filterDivisions, getDivisionName } from '#lib/client/services/geospatial.js'
import { categoryGroups } from './categoryGroups.js'
// ENUMS
import { FirstClassResource, OmniMode } from '#lib/enums.js'
// TYPES
import type { ResourceViewCtx } from '#lib/context/resourceView.svelte.js'
import type { OmniCtx } from '#lib/context/omni.svelte.js'
import type { Id } from '#lib/types.js'
import type { RangeFilterValue } from '#lib/client/services/propertyFilters.types.js'
import type { Property, PropertyValue } from '#lib/db/zod/schema/property.types.js'

type ClassifierGroup = Awaited<
  ReturnType<typeof getGroupedClassifierProperties>
>[number]
type SelectedPropertyFilter = string[] | RangeFilterValue

/** Reads nested property filters through their intended layer/property shape. */
function getPropertyFilterMap(
  app: ResourceViewCtx,
): Record<string, Record<string, SelectedPropertyFilter>> | undefined {
  return app.filters.values.feature.properties as unknown as
    | Record<string, Record<string, SelectedPropertyFilter>>
    | undefined
}

/**
 * Owns filter data, summaries and map/filter mutations for the route.
 * @param app - Route-owned resource and filter context.
 * @param omni - Route-owned search/map presentation context.
 * @param zoomToVisible - Fits the map after filter changes.
 * @param isOpen - Whether classifier groups are visible and need hydration.
 * @param readOptions - Route-owned reader for options used across the selected layers.
 * @returns Filter panel data and callbacks for controlled Bits patterns.
 */
export function useFilterPanelModel(
  app: ResourceViewCtx,
  omni: OmniCtx,
  zoomToVisible: () => void,
  isOpen: () => boolean,
  readOptions?: (
    layers: Id[],
  ) => Promise<Array<{ propertyId: string; valueId: string }>>,
) {
  let searchTerm = $state('')
  let groups = $state<ClassifierGroup[]>([])
  const sections = $derived(categoryGroups(groups))
  let categoriesSettled = $state(false)

  /** Carry a shared choice to newly selected editions and drop options that no longer exist. */
  function reconcileChoices(rows: ClassifierGroup[]): void {
    const filters = getPropertyFilterMap(app)
    if (!filters) return
    for (const section of categoryGroups(rows)) {
      for (const property of section.properties) {
        if (property.component === 'RangeField' || isRangeProperty(property)) continue
        const layers = section.targets.get(property.id) ?? []
        const selected = sharedSelection(property.id, layers)
        if (!Array.isArray(selected)) continue
        const next = selected.filter(id =>
          property.values?.some(value => value.id === id),
        )
        for (const layer of layers) {
          const current = filters[layer]?.[property.id]
          if (
            Array.isArray(current) &&
            current.length === next.length &&
            next.every(id => current.includes(id))
          )
            continue
          if (next.length)
            setCategoricalPropertyFilter(app, layer, property.id, [...next])
          else resetCategoricalPropertyFilter(app, layer, property.id)
        }
      }
    }
  }

  /** Keep range domains intact and filter localised options without mutating the shared catalogue. */
  async function loadGroups(): Promise<ClassifierGroup[]> {
    const layers = [...new Set(app.scope.getPrism(FirstClassResource.layer))]
    if (!layers.length) return []
    if (!readOptions) return getGroupedClassifierProperties(app)
    const [rows, options] = await Promise.all([
      getGroupedClassifierProperties(app),
      readOptions(layers),
    ])
    const used = new Map<Id, Set<Id>>()
    for (const { propertyId, valueId } of options) {
      const ids = used.get(propertyId) ?? new Set<Id>()
      ids.add(valueId)
      used.set(propertyId, ids)
    }
    return rows.map(row => ({
      ...row,
      properties: row.properties.map(property => {
        if (property.component === 'RangeField' || isRangeProperty(property))
          return property
        const values = property.values?.filter(option =>
          used.get(property.id)?.has(option.id),
        )
        return { ...property, values: values ?? [] }
      }),
    }))
  }

  // Invalidate speculative data lazily, without fetching again while closed.
  const inputs = $derived.by(() => {
    const prismSignature = app.scope.getPrism(FirstClassResource.layer).join('|')
    // SvelteMap reads must happen before the async boundary to track hydration.
    Array.from(app.cache.property.values())
    app.getUserPreferences()
    return { prismSignature, role: app.getRoleScopeQueryKey?.() }
  })
  let warmed:
    | { key: typeof inputs; expires: number; result: Promise<ClassifierGroup[]> }
    | undefined
  let opened = false
  let lastSignature = ''
  let settledSignature = ''

  /** Prime the first open only. Never start a second fetch after early interaction. */
  async function preload(): Promise<void> {
    if (opened || warmed || isOpen()) return
    const key = inputs
    const result = loadGroups()
    warmed = { key, result, expires: Date.now() + 60000 }
    try {
      await result
    } catch {
      if (warmed?.result === result) warmed = undefined
    }
  }

  // Refresh after definitions arrive as well as when the active selection changes.
  $effect(() => {
    const visible = isOpen()
    if (!visible) {
      groups = []
      categoriesSettled = false
      // Selections can outlive the panel. Reconcile them on map changes without
      // hydrating a never-opened panel or fetching on every toggle.
      if (
        !opened ||
        !readOptions ||
        inputs.prismSignature === settledSignature ||
        !untrack(() =>
          Object.values(getPropertyFilterMap(app) ?? {}).some(row =>
            Object.values(row).some(value => Array.isArray(value) && value.length),
          ),
        )
      )
        return
    }
    opened = true
    const current = inputs
    const { prismSignature } = current
    const cached =
      warmed?.key === current && warmed.expires > Date.now() ? warmed.result : undefined
    warmed = undefined
    let cancelled = false
    untrack(() => {
      // A partial old group cannot safely accept clicks on behalf of a new selection.
      if (lastSignature !== prismSignature) {
        lastSignature = prismSignature
        groups = []
        categoriesSettled = false
      }
      void (cached?.catch(() => loadGroups()) ?? loadGroups())
        .then(nextGroups => {
          if (
            !cancelled &&
            prismSignature === app.scope.getPrism(FirstClassResource.layer).join('|')
          ) {
            settledSignature = prismSignature
            if (readOptions) reconcileChoices(nextGroups)
            if (!visible) return
            groups = readOptions
              ? nextGroups
                  .map(group => ({
                    ...group,
                    properties: group.properties.filter(
                      property =>
                        property.component === 'RangeField' ||
                        isRangeProperty(property) ||
                        property.values?.length,
                    ),
                  }))
                  .filter(group => group.properties.length)
              : nextGroups
          }
        })
        .catch(error => {
          if (!cancelled)
            console.error('[FiltersPanel] Could not load categories', error)
        })
        .finally(() => {
          if (!cancelled) categoriesSettled = true
        })
    })
    return () => {
      cancelled = true
    }
  })

  const selectedNeighbourhoodRefs = $derived(app.divisionCtx.getFilteredDivisions())
  const visibleNeighbourhoodCount = $derived(
    filterDivisions(app, '', false, app.divisionCtx.panelRanks).length,
  )

  /** Read existing selections without mutating filters when maps are added or removed. */
  function sharedSelection(
    propertyId: Id,
    layerIds: Id[],
  ): SelectedPropertyFilter | undefined {
    const filters = getPropertyFilterMap(app)
    const ids = new Set<Id>()
    for (const id of layerIds) {
      const value = filters?.[id]?.[propertyId]
      if (!value) continue
      if (Array.isArray(value)) {
        for (const option of value) ids.add(option)
      } else if (
        value.rangeMin !== value.globalMin ||
        value.rangeMax !== value.globalMax
      )
        return value
    }
    return ids.size ? [...ids] : undefined
  }

  /** Builds label, selection and mutation data for one classifier control. */
  function propertyFilter(property: Property, layerId: Id) {
    const domain = rangeDomain(property)
    const values = (property.values as PropertyValue[]) || []
    // Property identity, never the heading or label, determines the participating layers.
    const targets = () =>
      sections
        .find(section => section.targets.has(property.id))
        ?.targets.get(property.id) ?? [layerId]
    const getSelection = () => sharedSelection(property.id, targets())
    return {
      get label() {
        return getI18n(property, 'label', app.getUserPreferences(), property.key)
      },
      get options() {
        return propertyValuesToLocalisedOptions(app, values)
      },
      get selectedIds() {
        const selected = getSelection()
        return Array.isArray(selected) ? selected : []
      },
      get displayText() {
        const selected = getSelection() ?? []
        if (isRangeProperty(property)) {
          if (
            Array.isArray(selected) ||
            (selected.rangeMin === domain.min && selected.rangeMax === domain.max)
          )
            return m.filters__all()
          return `${formatRangeEndpoint(property, selected.rangeMin)} – ${formatRangeEndpoint(property, selected.rangeMax)}`
        }
        return Array.isArray(selected)
          ? displaySelectedProperties(
              selected,
              propertyValuesToLocalisedOptions(app, values),
            )
          : displayRangeFilter(domain.min, domain.max, [
              selected.rangeMin ?? domain.min,
              selected.rangeMax ?? domain.max,
            ])
      },
      get rangeValues(): [number, number] {
        const selected = getSelection()
        return [
          !Array.isArray(selected) && selected?.rangeMin !== undefined
            ? selected.rangeMin
            : domain.min,
          !Array.isArray(selected) && selected?.rangeMax !== undefined
            ? selected.rangeMax
            : domain.max,
        ]
      },
      definition: property,
      min: domain.min,
      max: domain.max,
      toggle: (valueId: Id) => {
        const current = getSelection()
        const ids = new Set(Array.isArray(current) ? current : [])
        if (!ids.delete(valueId)) ids.add(valueId)
        for (const id of targets()) {
          if (ids.size) setCategoricalPropertyFilter(app, id, property.id, [...ids])
          else resetCategoricalPropertyFilter(app, id, property.id)
        }
        zoomToVisible()
      },
      setRange: (range: [number, number]) => {
        for (const id of targets()) setRangePropertyFilter(app, id, property.id, range)
        zoomToVisible()
      },
    }
  }

  return {
    preload,
    get divisionClasses() {
      return [
        ...new Set(
          filterDivisions(app, '', true, app.divisionCtx.panelRanks).map(
            ([, division]) => division.class ?? 'division',
          ),
        ),
      ]
        .sort()
        .map(value => ({ value, visible: !app.divisionCtx.hiddenClasses.has(value) }))
    },
    toggleDivisionClass: (value: string) => {
      if (app.divisionCtx.hiddenClasses.has(value))
        app.divisionCtx.hiddenClasses.delete(value)
      else app.divisionCtx.hiddenClasses.add(value)
    },
    get searchTerm() {
      return searchTerm
    },
    previewDivision: (id: string, active: boolean) =>
      app.divisionCtx.previewDivision(id, active),
    setSearchTerm: (value: string) => {
      searchTerm = value
    },
    get selectedNeighbourhoodRefs() {
      return selectedNeighbourhoodRefs
    },
    get visibleNeighbourhoodCount() {
      return visibleNeighbourhoodCount
    },
    get divisionCountsLoading() {
      return app.divisionCtx.countsLoading
    },
    get divisionsLoading() {
      return app.divisionCtx.countsLoading && app.divisionCtx.panelRanks.size === 0
    },
    get categoriesLoading() {
      return isOpen() && !categoriesSettled && groups.length === 0
    },
    get neighbourhoods() {
      const counts = app.divisionCtx.divisionFeatureCounts
      const preferences = app.getUserPreferences()
      return filterDivisions(app, searchTerm, false, app.divisionCtx.panelRanks).map(
        ([id, i18n]) => ({
          id,
          i18n,
          count: counts.get(id) ?? 0,
          selected: selectedNeighbourhoodRefs.includes(id),
          name: getDivisionName(i18n, preferences),
          level: i18n.level,
          category: i18n.category,
          class: i18n.class,
        }),
      )
    },
    get selectedNeighbourhoods() {
      const preferences = app.getUserPreferences()
      return selectedNeighbourhoodRefs.map(id => {
        const division = app.divisionCtx.divisions.get(id)
        return { id, name: division ? getDivisionName(division, preferences) : id }
      })
    },
    get categories() {
      return sections.map(({ key, hierarchy, properties, targets }) => {
        const active: Record<Id, SelectedPropertyFilter> = {}
        for (const [propertyId, ids] of targets) {
          const selection = sharedSelection(propertyId, ids)
          if (selection) active[propertyId] = selection
        }
        return {
          key,
          hierarchy,
          properties,
          selectedSummary: displaySelectedFilters(app, active, properties),
        }
      })
    },
    propertyFilter,
    get filterCount() {
      return app.filters.getFilterCount()
    },
    get hasActiveFilters() {
      const count = app.filters.getFilterCount()
      return count.neighbourhoods > 0 || count.properties > 0
    },
    get resetText() {
      const count = app.filters.getFilterCount()
      if (count.neighbourhoods && count.properties) {
        return `${m.filters__clear()} ${m.filters__reset_count_neighbourhoods({ neighbourhoods: count.neighbourhoods })} & ${m.filters__reset_count_properties({ properties: count.properties })}`
      }
      if (count.neighbourhoods)
        return `${m.filters__clear()} ${m.filters__reset_count_neighbourhoods({ neighbourhoods: count.neighbourhoods })}`
      if (count.properties)
        return `${m.filters__clear()} ${m.filters__reset_count_properties({ properties: count.properties })}`
      return m.filters__reset()
    },
    reset: () => {
      app.filters.resetFilters()
      zoomToVisible()
    },
    resetDivisions: () => {
      app.divisionCtx.resetDivisions()
      zoomToVisible()
    },
    toggleDivision: (id: string) => {
      app.divisionCtx.toggleDivision(id)
      zoomToVisible()
      omni.setMode(OmniMode.search)
    },
  }
}

// Embeds provide their own data. Only the public route schedules a preload.
export type FilterPanelModel = Omit<ReturnType<typeof useFilterPanelModel>, 'preload'>
