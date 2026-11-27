<script lang="ts">
// SVELTE
import { mount, unmount } from 'svelte'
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
  const resize = () => {
    mapSize = { width: container.clientWidth, height: container.clientHeight }
  }
  target.on('resize', resize)
  let priority = 0
  const bounds = new LngLatBounds()
  // Reuse the field-work photo stack layout for co-located capture receipts.
  const markers = [...groups.values()].map(group => {
    bounds.extend(group.point)
    const element = document.createElement('div')
    const component = mount(RecordMapStack, {
      target: element,
      props: {
        get mapSize() {
          return mapSize
        },
        onexpand: (tray: HTMLElement) => {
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
  if (groups.size)
    target.fitBounds(bounds, {
      padding: 80,
      maxZoom: 18,
      duration: 0,
      bearing: target.getBearing(),
    })
  return () => {
    target.off('resize', resize)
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

<PhotoViewer bind:this={viewer} />
