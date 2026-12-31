// SVELTE
import { untrack } from 'svelte'
// API
import { getMapEventWindows, getMapListings } from '#lib/api/mapEvents.remote.js'
import { runRemoteQuery } from '#lib/remote/index.js'
// EVENTS
import {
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
 * @param fit - Fit the complete filtered result after a deliberate change.
 * @returns Period controls for event-bearing layers.
 */
export function useEventPeriod(context: AppCtx, open: () => boolean, fit: () => void) {
  const app = context.view
  let listings = $state.raw<ListingWindow[]>([])
  let applied = $state.raw<EventPeriod>({ from: '', to: '' })
  let windows = $state.raw<EventWindow[]>([])
  let period = $state<EventPeriod>({ from: '', to: '' })
  const invalid = $derived(
    Boolean(period.from && period.to && period.from >= period.to),
  )
  const scope = $derived(
    JSON.stringify([app.getRoleScopeQueryKey(), app.scope.prisms.layer]),
  )
  let loaded = $state('')
  const active = $derived(app.filters.featureQueryFilters.eventFeatureIds !== undefined)

  // A different set of layers must not inherit a stale allowlist.
  $effect(() => {
    void scope
    untrack(() => {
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
    if (!layers.length) return
    let cancelled = false
    void runRemoteQuery(getMapListings({ layers }))
      .then(rows => {
        if (!cancelled && key === scope) listings = rows
      })
      .catch(error => {
        if (!cancelled) console.error('[FiltersPanel] Public listings failed', error)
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
        if (!cancelled) console.error('[FiltersPanel] Event availability failed', error)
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
    if (refit) fit()
  }

  return {
    get available() {
      return windows.length > 0 || listings.length > 0
    },
    get active() {
      return active
    },
    get invalid() {
      return invalid
    },
    get from() {
      return period.from
    },
    get to() {
      return period.to
    },
    get bounds() {
      let start = Infinity,
        end = -Infinity
      for (const row of [...windows, ...listings]) {
        start = Math.min(start, row.start)
        end = Math.max(end, row.end)
      }
      const minute = (seconds: number) =>
        new Date((seconds + 28800) * 1000).toISOString().slice(0, 16)
      return windows.length || listings.length
        ? { from: minute(start), to: minute(end) }
        : { from: '', to: '' }
    },
    clear,
    set(next: EventPeriod) {
      period = next
      if (invalid) return
      applied = next
      const ids = matchingEventFeatures(windows, next)
      if (ids) app.filters.featureQueryFilters.eventFeatureIds = ids
      else delete app.filters.featureQueryFilters.eventFeatureIds
      fit()
    },
  }
}
