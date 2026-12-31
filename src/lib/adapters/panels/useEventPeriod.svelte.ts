// SVELTE
import { untrack } from 'svelte'
// API
import { getMapEventWindows, getMapListings } from '#lib/api/mapEvents.remote.js'
import { runRemoteQuery } from '#lib/remote/index.js'
// EVENTS
import {
  eventBounds,
  eventClockOptions,
  eventInterval,
  listingLayers,
  matchingListings,
  type ListingWindow,
  matchingEventFeatures,
  type EventWindow,
  type EventPeriod,
} from '#lib/events/mapWindow.js'
// TYPES
import type { AppCtx } from '#lib/context/app.svelte.js'

/**
 * Keep event availability independent of the map viewport and the selected period.
 * @param context - Public map context.
 * @param open - Whether the Filters panel is showing.
 * @param fitResults - Fit the complete filtered result after a deliberate change.
 * @returns Period controls for event-bearing layers.
 */
export function useEventPeriod(
  context: AppCtx,
  open: () => boolean,
  fitResults: () => void,
) {
  const app = context.view
  let listings = $state.raw<ListingWindow[]>([])
  let applied = $state.raw<EventPeriod>({ from: '', to: '' })
  let windows = $state.raw<EventWindow[]>([])
  let period = $state<EventPeriod>({ from: '', to: '' })
  const bounds = $derived(eventBounds([...windows, ...listings]))
  const display = $derived(period.from ? period : bounds)
  const invalid = $derived(
    Boolean(
      display.from &&
        (bounds.timed ? display.from >= display.to : display.from > display.to),
    ),
  )
  const scope = $derived(
    JSON.stringify([app.getRoleScopeQueryKey(), app.scope.prisms.layer]),
  )
  let listingsLoaded = $state('')
  let windowsFailed = $state(false)
  let loaded = $state('')
  const active = $derived(app.filters.featureQueryFilters.eventFeatureIds !== undefined)

  // A different set of layers must not inherit a stale allowlist.
  $effect(() => {
    void scope
    untrack(() => {
      listingsLoaded = ''
      windowsFailed = false
      loaded = ''
      windows = []
      listings = []
      clear(false)
    })
  })
  // Direct listings have no Feature row. Load only explicitly selected Index layers.
  $effect(() => {
    const key = scope
    const layers = listingLayers.filter(id => app.scope.prisms.layer.includes(id))
    if (!layers.length) {
      listingsLoaded = key
      return
    }
    let cancelled = false
    void runRemoteQuery(getMapListings({ layers }))
      .then(rows => {
        if (!cancelled && key === scope) listings = rows
      })
      .catch(error => {
        if (!cancelled) console.error('[FiltersPanel] Public listings failed', error)
      })
      .finally(() => {
        if (!cancelled && key === scope) listingsLoaded = key
      })
    return () => {
      cancelled = true
    }
  })

  // Use the same authoritative placement for standalone events and inherited venues.
  $effect(() => {
    if (
      !listings.length ||
      !context.mapController?.showReferencePoint ||
      app.divisionCtx.divisionFilterCount
    )
      return
    const place = context.mapController.showReferencePoint
    const cleanup = matchingListings(listings, applied).map(row => {
      const link = document.createElement('a')
      link.href = '/events?listing=' + encodeURIComponent(row.id)
      link.className =
        'absolute z-10 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white bg-rose-700 text-lg text-white shadow-md'
      link.textContent = '+'
      link.title = row.name
      link.setAttribute('aria-label', row.name)
      link.onclick = e => e.stopPropagation()
      return place([row.lng, row.lat], link)
    })
    return () => {
      for (const remove of cleanup) remove()
    }
  })

  $effect(() => {
    if (!open() || loaded === scope || !app.scope.prisms.layer.length) return
    const key = scope
    let cancelled = false
    void runRemoteQuery(
      getMapEventWindows({
        layers: [...app.scope.prisms.layer],
        scope: app.getRoleScopeQueryKey(),
      }),
    )
      .then(rows => {
        if (cancelled || scope !== key) return
        windows = rows
        loaded = key
      })
      .catch(error => {
        if (!cancelled) {
          windowsFailed = true
          console.error('[FiltersPanel] Event availability failed', error)
        }
      })
    return () => {
      cancelled = true
    }
  })

  /** Remove the time condition while preserving other active filters. */
  function clear(refit = true): void {
    period = { from: '', to: '' }
    applied = { from: '', to: '' }
    delete app.filters.featureQueryFilters.eventFeatureIds
    if (refit) fitResults()
  }

  return {
    get available() {
      return (
        listingsLoaded === scope &&
        (loaded === scope || windowsFailed) &&
        Boolean(bounds.from)
      )
    },
    get active() {
      return active
    },
    get invalid() {
      return invalid
    },
    get from() {
      return display.from
    },
    get to() {
      return display.to
    },
    clockOptions(value: string) {
      return eventClockOptions([...windows, ...listings], value)
    },
    get bounds() {
      return bounds
    },
    clear,
    set(next: EventPeriod) {
      if (next.from === bounds.from && next.to === bounds.to) return clear()
      period = next
      if (invalid) return
      applied = eventInterval(next)
      const ids = matchingEventFeatures(windows, applied)
      if (ids) app.filters.featureQueryFilters.eventFeatureIds = ids
      else delete app.filters.featureQueryFilters.eventFeatureIds
      fitResults()
    },
  }
}
