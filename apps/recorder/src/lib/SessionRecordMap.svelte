<script lang="ts">
// SVELTE
import { mount, unmount } from 'svelte'
import { SvelteSet } from 'svelte/reactivity'
import { t } from './i18n'
// MAP
import { Marker, LngLatBounds, type Map as StreetMap } from 'maplibre-gl'
// COMPONENTS
import type { PhotoAction } from './RecordActions.svelte'
import PhotoViewer from './PhotoViewer.svelte'
import { planRegistration } from './planGeography'
import ExteriorDrawing from './ExteriorDrawing.svelte'
import RecordMapStack from './RecordMapStack.svelte'
// TYPES
import type {
  RecorderRecord,
  RecorderLocation,
  MapPoint,
} from '../../../../src/lib/fieldResearch/recorder'
let {
  active,
  onstartfailure,
  records,
  assessmentDecisions,
  projectImageRevision,
  places,
  recordAddress,
  onedit,
  onactions,
}: {
  active: boolean
  onstartfailure: () => void
  projectImageRevision?: string | null
  records: RecorderRecord[]
  assessmentDecisions: Record<string, boolean | null>
  places: RecorderLocation[]
  recordAddress: (row: RecorderRecord) => string
  onactions: (row: RecorderRecord, photo: PhotoAction) => void
  onedit: (id: string) => void
} = $props()
let buildingOutlines = $derived.by(() => {
  const hashes = new Set([
    ...places.flatMap(place =>
      [place, place.building, place.premises].flatMap(
        item => item?.maps.map(map => map.hash) ?? [],
      ),
    ),
    ...records.flatMap(record =>
      record.pin?.realm === 'interior' ? [record.pin.hash] : [],
    ),
  ])
  const footprints = new Map<string, NonNullable<ReturnType<typeof planRegistration>>>()
  for (const hash of hashes) {
    const calibration = places
      .flatMap(place => [place, place.building, place.premises])
      .flatMap(place => place?.maps ?? [])
      .find(map => map.hash === hash)?.calibration
    const registration = planRegistration(hash, calibration)
    if (registration?.footprint) footprints.set(registration.footprintId, registration)
  }
  return {
    type: 'FeatureCollection' as const,
    features: [...footprints.values()].map(registration => ({
      type: 'Feature' as const,
      properties: { footprintId: registration.footprintId },
      geometry: registration.footprint!,
    })),
  }
})
const openStacks = new SvelteSet<string>()
let viewer: PhotoViewer
let map = $state.raw<StreetMap>()
$effect(() => {
  if (!map) return
  const target = map
  const groups = new Map<string, { point: MapPoint; records: RecorderRecord[] }>()
  // Index the same first matching place and assigned parent fallback once for the entire viewport.
  const points = new Map<string, MapPoint | null>()
  const parents = new Map<string, MapPoint | null>()
  for (const place of places) {
    for (const item of [place, place.building, place.premises]) {
      if (item && !points.has(item.id)) points.set(item.id, item.point)
    }
    if (!parents.has(place.id))
      parents.set(place.id, place.building?.point ?? place.premises?.point ?? null)
  }
  for (const record of records) {
    if (record.archived) continue
    const id = record.locationId ?? ''
    const point =
      record.pin?.realm === 'exterior' && 'point' in record.pin
        ? record.pin.point
        : (points.get(id) ?? parents.get(id))
    if (!point) {
      continue
    }
    const key = point.map(n => n.toFixed(5)).join(',')
    const group = groups.get(key) ?? { point, records: [] }
    group.records.push(record)
    groups.set(key, group)
  }
  const container = target.getContainer()
  let mapSize = $state({ width: container.clientWidth, height: container.clientHeight })
  let priority = 0
  const bounds = new LngLatBounds()
  // Reuse the field-work photo stack layout for co-located capture receipts.
  const markers = [...groups].map(([key, group]) => {
    bounds.extend(group.point)
    const element = document.createElement('div')
    const component = mount(RecordMapStack, {
      target: element,
      props: {
        get mapSize() {
          return mapSize
        },
        get expanded() {
          return openStacks.has(key)
        },
        ontoggle: (tray: HTMLElement) => {
          if (openStacks.delete(key)) return
          openStacks.add(key)
          element.style.zIndex = String(++priority)
          const mapBox = container.getBoundingClientRect()
          const gallery = tray.getBoundingClientRect()
          const marker = element.getBoundingClientRect()
          const dx =
            Math.min(0, gallery.left - mapBox.left - 12) +
            Math.max(0, gallery.right - mapBox.right + 12)
          const dy =
            Math.min(0, gallery.top - mapBox.top - 12) +
            Math.max(0, marker.bottom - mapBox.bottom + 12)
          if (dx || dy)
            target.panBy([dx, dy], {
              duration: matchMedia('(prefers-reduced-motion: reduce)').matches
                ? 0
                : 250,
            })
        },
        records: group.records,
        get assessmentDecisions() {
          return assessmentDecisions
        },
        get projectImageRevision() {
          return projectImageRevision
        },
        recordAddress,
        onedit,
        onactions,
        onphoto: (photos, index) => viewer.openGallery(photos, index),
      },
    })
    const marker = new Marker({ element }).setLngLat(group.point).addTo(target)
    return { marker, component }
  })
  let fitted = false
  // A record refresh can rebuild markers while the retained map has no layout.
  // Measure the DOM on reveal even when MapLibre retained its previous canvas size.
  function measure(): void {
    const width = container.clientWidth
    const height = container.clientHeight
    if (!width || !height) return
    mapSize = { width, height }
    if (!fitted && groups.size) {
      fitted = true
      target.fitBounds(bounds, {
        padding: 80,
        maxZoom: 18,
        duration: 0,
        bearing: target.getBearing(),
      })
    }
  }
  const observer = new ResizeObserver(measure)
  observer.observe(container)
  measure()
  return () => {
    openStacks.clear()
    observer.disconnect()
    for (const { marker, component } of markers) {
      marker.remove()
      void unmount(component)
    }
  }
})
</script>
<ExteriorDrawing
  fullScreen
  {buildingOutlines}
  {active}
  {onstartfailure}
  {places}
  locationId=""
  point={null}
  onready={instance => (map = instance)}
/>

{#if active}
  <button
    type="button"
    inert={!openStacks.size}
    class="border-line bg-panel text-ink fixed bottom-[calc(var(--queue-space)+var(--menu-space)+1rem)] left-1/2 z-10 -translate-x-1/2 rounded-full border px-5 py-2 font-semibold shadow-md transition-opacity duration-200 motion-reduce:transition-none"
    class:opacity-0={!openStacks.size}
    onclick={() => openStacks.clear()}
  >
    {t('reset_all')}
  </button>
{/if}
<PhotoViewer bind:this={viewer} />
