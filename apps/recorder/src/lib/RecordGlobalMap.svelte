<script lang="ts">
// COMPONENTS
import ExteriorDrawing from './ExteriorDrawing.svelte'
// API
import { readRecorderPlan } from './recorderPlan'
import { planRegistration, planToStreet } from './planGeography'
// TYPES
import type {
  MapPoint,
  RecorderRecord,
  RecorderLocation,
} from '../../../../src/lib/fieldResearch/recorder'

let { record, places }: { record?: RecorderRecord; places: RecorderLocation[] } =
  $props()
let assigned = $derived(places.find(place => place.id === record?.locationId))
let building = $derived(
  assigned?.building ??
    assigned?.premises ??
    assigned ??
    places
      .flatMap(place => [place.building, place.premises])
      .find(place => place?.id === record?.locationId),
)
let pin = $derived(record?.pin)
let registration = $derived(
  pin?.realm === 'interior'
    ? planRegistration(
        pin.hash,
        building?.maps.find(map => map.hash === pin.hash)?.calibration,
      )
    : (building?.maps
        .map(map => planRegistration(map.hash, map.calibration))
        .find(Boolean) ?? null),
)
let geographicPoint = $state<MapPoint | null>(null)
let point = $derived(
  pin?.realm === 'exterior' && 'point' in pin
    ? pin.point
    : pin?.realm === 'interior' && pin.point && registration
      ? planToStreet(pin.point, registration)
      : geographicPoint,
)
// Geographic plans already store longitude/latitude; unregistered scans cannot supply an exact pin.
$effect(() => {
  const saved = pin
  geographicPoint = null
  if (saved?.realm !== 'interior' || !saved.point || registration) return
  const controller = new AbortController()
  void readRecorderPlan({ id: saved.mapId, hash: saved.hash }, controller.signal)
    .then(bundle => {
      if (
        !controller.signal.aborted &&
        bundle?.data.coordinateSpace !== 'image-pixels' &&
        bundle
      )
        geographicPoint = saved.point
    })
    .catch(() => {
      /* Keep the building outline available if the saved plan cannot be loaded. */
    })
  return () => controller.abort()
})
</script>

<ExteriorDrawing
  fullScreen
  places={building ? [building] : []}
  locationId={building?.id ?? ''}
  {point}
  highlightBuilding={registration
    ? (registration.origin as MapPoint)
    : (building?.point ?? assigned?.point ?? null)}
  footprint={registration?.footprint ?? null}
/>
