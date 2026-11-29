<script lang="ts">
// SVELTE
import { untrack } from 'svelte'
import { prefersReducedMotion } from 'svelte/motion'
import { fade, slide } from 'svelte/transition'
// COMPONENTS
import MapCompass from './MapCompass.svelte'
import ViewReset from './ViewReset.svelte'
import { streetPaths } from './streetPaths'
// I18N
import Selector from './Selector.svelte'
import { partNumberLabel } from '../../../../src/lib/indoor/partNumber'
import { partLabel, t } from './i18n'
import { preferences } from './preferences.svelte'
// API
import { planNorth } from './planOrientation'
import {
  planRegistration,
  streetToPlan,
  clipStreet,
  type MapStreet,
} from './planGeography'
import { mapContext } from './mapContext.svelte'
import StreetContext from './StreetContext.svelte'
import { readRecorderPlan } from './recorderPlan'
// DOMAIN
import { polygonPercent } from '../../../../src/lib/fieldResearch/recorderCoordinates'
import { connectionAnchor } from '../../../../src/lib/indoor/connectionEditor'
import {
  centre,
  bounds,
  initialLevel,
  value,
  type IndoorData,
  type IndoorFeature,
} from '../../../../src/lib/indoor/model'
import { facilitySymbol } from '../../../../src/lib/indoor/facilities'
import { polygonLabels, fitPolygonText } from '../../../../src/lib/indoor/labels'
import { reviewedTreads } from '../../../../src/lib/indoor/stairFlights'
import { contains } from '../../../../src/lib/indoor/navigation/geometry'
import { stationProjection, stationFill } from '../../../../src/lib/indoor/scene'
// TYPES
import type {
  InteriorPin,
  RecorderMap,
  MapPoint,
} from '../../../../src/lib/fieldResearch/recorder'

let {
  map,
  pin,
  units,
  street = '',
  locationId,
  buildingId,
  onpick,
  controls = true,
  active = true,
  oncamera,
  modelCamera = null,
  modelDimensions = null,
}: {
  map: RecorderMap
  pin: InteriorPin | null
  units: { id: string; unitId: string; name: string }[]
  buildingId: string
  street?: string
  locationId: string
  active?: boolean
  modelCamera?: { bearing: number; tilt: number; verticalSpan?: number } | null
  modelDimensions?: { x: number; y: number; z: number } | null
  oncamera?: (camera: { bearing: number; tilt: number; verticalSpan?: number }) => void
  controls?: boolean
  onpick?: (pin: InteriorPin | null, locationId: string) => void
} = $props()
let data = $state.raw<IndoorData>()
let failed = $state(false)
let attempt = $state(0)
let chosenFloor = $state('')
let focusedUnit = ''
const allFloors = '__all_floors__'
let exploded = $state(false)
let spread = $state(0)
let streets = $state<MapStreet[]>([])
let registration = $derived(planRegistration(map.hash, map.calibration))
let baseBearing = $derived.by(() => {
  if (!data) return 0
  if (data.coordinateSpace !== 'image-pixels') return -mapContext.bearing
  const north = planNorth(data, initialLevel(data), map.hash, map.calibration)
  return north
    ? (-Math.atan2(north[0], -north[1]) * 180) / Math.PI - mapContext.bearing
    : 0
})
let alignedBearing = $derived(((baseBearing % 360) + 360) % 360)
let bearing = $derived(alignedBearing)
let streetPoint = $derived(
  registration
    ? (registration.origin as MapPoint)
    : data?.coordinateSpace !== 'image-pixels' && data
      ? (centre(data.venue_polygon.features[0]) as MapPoint)
      : null,
)
let tilt = $state(60)
let manualSpacing = $state(25)
let fitHeight = $state(true)
// Registered plans use metres. Other oriented drawings fit the model's horizontal extent.
let fittedSpacing = $derived.by(() => {
  if (!data || !modelDimensions || levels.length < 2) return null
  const vector = planNorth(data, initialLevel(data), map.hash, map.calibration)
  if (!vector || !(modelDimensions.y > 0)) return null
  const distinctLevels = new Set(
    levels.map(level => Number(level.properties.level_ordinal)),
  ).size
  if (distinctLevels < 2) return null
  let unitsPerMetre = 1
  if (data.coordinateSpace === 'image-pixels') {
    if (registration) unitsPerMetre = 0.2 / registration.metresPerPixel
    else {
      const rotation = (-Math.atan2(vector[0], -vector[1]) * 180) / Math.PI
      const box = stationProjection(data, false, { bearing: rotation, tilt: 0 }).box(
        levels,
      )
      const extent = Math.max(modelDimensions.x, modelDimensions.z)
      if (!(extent > 0)) return null
      unitsPerMetre = Math.max(box[2], box[3]) / extent
    }
  }
  return (
    ((map.calibration?.heightMetres ?? modelDimensions.y) * unitsPerMetre) /
    (distinctLevels - 1)
  )
})
let spacing = $derived(
  fitHeight && fittedSpacing !== null
    ? fittedSpacing * Math.sin((tilt * Math.PI) / 180)
    : manualSpacing,
)
let heightFrame = 0
$effect(() => () => cancelAnimationFrame(heightFrame))

/** Ease manually spaced floors back to the measured building height. */
function restoreBuildingHeight(): void {
  if (fittedSpacing === null) return
  cancelAnimationFrame(heightFrame)
  const from = spacing
  const target = fittedSpacing * Math.sin((tilt * Math.PI) / 180)
  if (prefersReducedMotion.current) {
    fitHeight = true
    return
  }
  manualSpacing = from
  fitHeight = false
  const began = performance.now()
  const step = (now: number): void => {
    const progress = Math.min(1, (now - began) / 300)
    const ease = progress * progress * (3 - 2 * progress)
    manualSpacing = from + (target - from) * ease
    if (progress < 1) heightFrame = requestAnimationFrame(step)
    else fitHeight = true
  }
  heightFrame = requestAnimationFrame(step)
}

let dragOrbits = false
let animatedView = $state.raw<number[] | null>(null)
let frame = 0
let atMinimum = false
let pinch: {
  anchor: MapPoint
  level: string
  angle: number
  distance: number
  roll: number
  zoom: number
  canExplode: boolean
} | null = null
// Keep the fitted scale for the duration of manual navigation, including after lift-off.
let gestureBox = $state.raw<[number, number, number, number] | null>(null)
let lastWheel = -Infinity
let wheelCanExplode = false
let zoom = $state(1)
let cameraRoll = $state(0)
let offset = $state<MapPoint>([0, 0])
// Reset has a stable upright destination; changing floors never promotes a rolled pose to the default.
let entryPose = $state.raw<number[] | null>(null)
function captureEntryPose(): void {
  entryPose = [alignedBearing, 60, 1, 0, 0, 0, 25, 1]
}
let viewMoved = $derived(
  entryPose !== null &&
    [bearing, tilt, zoom, cameraRoll, ...offset, manualSpacing, Number(fitHeight)].some(
      (value, i) => Math.abs(value - entryPose![i]) > 0.001,
    ),
)
$effect(() => {
  if (active && data && exploded) untrack(captureEntryPose)
})

let svg = $state<SVGSVGElement>()
let drawing = $state<SVGGElement>()
let viewportWidth = $state(0)
let viewportHeight = $state(0)
let mapId = $derived(map.id)
let releaseHash = $derived(map.hash)
$effect(() => {
  const id = mapId
  const hash = releaseHash
  attempt
  const controller = new AbortController()
  gestureBox = null
  pinch = null
  data = undefined
  streets = []
  failed = false
  chosenFloor = ''
  fitHeight = true
  focusedUnit = ''
  exploded = false
  spread = 0
  animatedView = null
  atMinimum = false
  lastWheel = -Infinity
  zoom = 1
  cameraRoll = 0
  offset = [0, 0]
  async function load(): Promise<void> {
    try {
      const bundle = await readRecorderPlan({ id, hash }, controller.signal)
      if (!bundle) throw new Error()
      if (!controller.signal.aborted) {
        data = bundle.data
        resetCamera()
      }
    } catch {
      if (!controller.signal.aborted) failed = true
    }
  }
  void load()
  return () => {
    controller.abort()
    cancelAnimationFrame(frame)
    fingers.clear()
  }
})
let projection = $derived(
  data && stationProjection(data, false, { bearing: baseBearing, tilt: 0 }),
)
let levels = $derived(
  [...(data?.level_polygon.features ?? [])].sort(
    (a, b) => Number(a.properties.level_ordinal) - Number(b.properties.level_ordinal),
  ),
)
let stackProjection = $derived(
  data && stationProjection(data, true, { bearing, tilt, spacing }),
)
let flatProjection = $derived(
  data && bearing !== alignedBearing
    ? stationProjection(data, false, { bearing, tilt: 0 })
    : projection,
)
let displayedProjection = $derived(
  !spread || !data
    ? flatProjection
    : spread === 1
      ? stackProjection
      : stationProjection(data, true, {
          bearing,
          tilt: tilt * spread,
          spacing: spacing * spread,
        }),
)
let linkedUnit = $derived(
  data?.unit_polygon.features.find(f => f.properties.unit_id === map.unitId),
)
let floorId = $derived(
  chosenFloor ||
    pin?.floorId ||
    (linkedUnit?.properties.level_id as string) ||
    (data && value(initialLevel(data).properties, 'level_id')) ||
    '',
)
let floor = $derived(levels.find(f => f.properties.level_id === floorId))
let visibleFloors = $derived(exploded || spread > 0 ? levels : floor ? [floor] : [])
let roomsByFloor = $derived(byFloor(data?.unit_polygon.features ?? []))
let doorsByFloor = $derived(byFloor(data?.opening_line.features ?? []))
let rooms = $derived(roomsByFloor.get(floorId) ?? [])
let symbols = $derived(
  data?.amenity_point.features.filter(
    f =>
      f.properties.marker_role === 'unit_symbol' && f.properties.level_id === floorId,
  ) ?? [],
)
let flightTreads = $derived(
  rooms
    .filter(room => room.properties.stair_flights)
    .flatMap(room => reviewedTreads(room) ?? []),
)
let north = $derived.by(() => {
  if (!data || !floor || !flatProjection) return null
  const vector =
    planNorth(data, floor, releaseHash, map.calibration) ??
    planNorth(data, initialLevel(data), releaseHash, map.calibration)
  if (!vector) return null
  // Compass heading is geographic azimuth; perspective tilt must not change it.
  const origin = centre(floor)
  const start = flatProjection.project(origin, floorId)
  const end = flatProjection.project(
    [origin[0] + vector[0], origin[1] + vector[1]],
    floorId,
  )
  return (Math.atan2(end[0] - start[0], start[1] - end[1]) * 180) / Math.PI
})
// Re-enter the drawing with the model's geographic heading, preserving the selected floor mode.
$effect(() => {
  const camera = modelCamera
  if (!active || !data || !camera) return
  untrack(() => {
    if (north === null) return
    // Use the same projected north as the compass, including calibrated image axes.
    bearing = (((bearing - camera.bearing - north) % 360) + 360) % 360
    cameraRoll = 0
    if (exploded) tilt = Math.max(0, Math.min(75, camera.tilt))
    gestureBox = null
    offset = [0, 0]
    captureEntryPose()
  })
})
// Publish only a visible, geographically oriented floor, including the ALL-view inclination.
$effect(() => {
  if (!active || !data || !floor || animatedView) return
  if (north === null) return
  // Hand off the complete visible heading, including any flat-plan twist.
  oncamera?.({ bearing: -north - cameraRoll, tilt: exploded ? tilt : 0 })
})
// Geographic streets remain separate from immutable plan geometry and capture coordinates.
const streetPathId = $props.id()
let roadPlaneId = $derived(
  exploded ? String(levels[0]?.properties.level_id ?? floorId) : floorId,
)
// Road width is measured in the plan plane so tilt foreshortens it with the building.
let roadWidth = $derived.by(() => {
  const level = levels.find(level => String(level.properties.level_id) === roadPlaneId)
  if (!projection || !level) return 1
  const [, , w, h] = projection.box([level])
  return Math.max(w, h) * 0.24
})
let frontage = $derived.by(() => {
  if (
    !data ||
    !displayedProjection ||
    !streets.length ||
    (data.coordinateSpace === 'image-pixels' && !registration)
  )
    return []
  const result: {
    label: string
    flatStart: MapPoint
    flatEnd: MapPoint
    px: number
    py: number
    tx: number
    ty: number
    anchor: 'middle'
    textSize: number
    floorId: string
    angle: number
  }[] = []
  for (const level of exploded ? levels.slice(0, 1) : visibleFloors) {
    const id = value(level.properties, 'level_id')
    const [x0, y0, x1, y1] = bounds(level)
    const pad = Math.max(
      Math.max(x1 - x0, y1 - y0) * 0.3,
      registration ? 12 / registration.metresPerPixel : 0,
    )
    const [, , w, h] = displayedProjection.box([level])
    for (const road of streets) {
      const points = road.points.map(point =>
        registration ? streetToPlan(point, registration) : point,
      )
      for (let i = 1; i < points.length; i++) {
        const clipped = clipStreet(points[i - 1], points[i], [
          x0 - pad,
          y0 - pad,
          x1 + pad,
          y1 + pad,
        ])
        if (!clipped) continue
        const [px, py] = displayedProjection.project(clipped[0], id),
          [tx, ty] = displayedProjection.project(clipped[1], id)
        // Keep short connecting segments so bends remain continuous.
        if (Math.hypot(tx - px, ty - py) < 0.000001) continue
        let angle = (Math.atan2(ty - py, tx - px) * 180) / Math.PI
        if (angle > 90 || angle < -90) angle += 180
        result.push({
          label: road.names?.[preferences.language] || road.name,
          flatStart: projection!.project(clipped[0], id),
          flatEnd: projection!.project(clipped[1], id),
          px,
          py,
          tx,
          ty,
          anchor: 'middle',
          textSize: Math.max(w, h) * 0.055,
          floorId: id,
          angle,
        })
      }
    }
  }
  // Join and label the full street after projection, retaining every connecting segment.
  return result
})
let joinedStreets = $derived(
  streetPaths(
    frontage.map(mark => ({
      ...mark,
      px: mark.flatStart[0],
      py: mark.flatStart[1],
      tx: mark.flatEnd[0],
      ty: mark.flatEnd[1],
    })),
  ),
)
/** Fit only the selected floor or stack; surrounding streets may extend outside the viewport. */
function contextBox(): [number, number, number, number] {
  return exploded && stackProjection && levels.length
    ? stackProjection.box(levels)
    : floor && flatProjection
      ? flatProjection.box([floor])
      : [0, 0, 1, 1]
}
// Orbit changes the projected bounds; a previous pinch must not freeze the old framing.
let box = $derived(exploded && !pinch ? contextBox() : (gestureBox ?? contextBox()))
let margin = $derived(Math.max(box[2], box[3]) * 0.025 || 1)
let spot = $derived(
  pin?.point && projection ? projection.project(pin.point, pin.floorId) : null,
)
let assigned = $derived(new Map(units.map(unit => [unit.unitId, unit.id])))
let selectedUnits = $derived(
  new Set(
    pin?.unitId
      ? [pin.unitId]
      : units.filter(unit => unit.id === locationId).map(unit => unit.unitId),
  ),
)

/** Index drawable features once per release for the floor stack.
 * @param features Source units or openings. @returns Features keyed by floor.
 */
function byFloor(features: IndoorFeature[]): Map<string, IndoorFeature[]> {
  const groups = new Map<string, IndoorFeature[]>()
  for (const feature of features) {
    const key = value(feature.properties, 'level_id')
    const group = groups.get(key)
    if (group) group.push(feature)
    else groups.set(key, [feature])
  }
  return groups
}

/** Fit the retained reference image to its floor in the current camera projection.
 * @param level Published floor geometry and image dimensions. @returns SVG image transform.
 */
function imageTransform(level: IndoorFeature): string | undefined {
  if (!projection || data?.coordinateSpace !== 'image-pixels') return
  const width = Number(level.properties.image_width)
  const height = Number(level.properties.image_height)
  if (!(width > 0 && height > 0 && level.properties.image_url)) return
  const id = value(level.properties, 'level_id')
  const [x, y] = projection.project([0, 0], id)
  const right = projection.project([width, 0], id)
  const bottom = projection.project([0, height], id)
  return `matrix(${right[0] - x} ${right[1] - y} ${bottom[0] - x} ${bottom[1] - y} ${x} ${y})`
}

const fingers = new Map<number, MapPoint>()
let travelled = false
let origin: MapPoint = [0, 0]
let lastTap: { key: string; time: number; x: number; y: number } | null = null
const camera = $derived([
  box[0] + box[2] / 2 + offset[0],
  box[1] + box[3] / 2 + offset[1],
])
const width = $derived((box[2] + 2 * margin) / zoom)
const height = $derived((box[3] + 2 * margin) / zoom)
// Retain the model's camera scale while fitting or adjusting the stack.
const matchedView = $derived.by(() => {
  if (
    !exploded ||
    !modelCamera?.verticalSpan ||
    !modelDimensions ||
    fittedSpacing === null ||
    !stackProjection ||
    !viewportWidth ||
    !viewportHeight
  )
    return null
  const intervals =
    new Set(levels.map(level => Number(level.properties.level_ordinal))).size - 1
  const unitsPerMetre =
    (fittedSpacing * intervals) / (map.calibration?.heightMetres ?? modelDimensions.y)
  const h = (modelCamera.verticalSpan * unitsPerMetre) / zoom
  const w = (h * viewportWidth) / viewportHeight
  const [x, y, bw, bh] = stackProjection.box(levels)
  return [x + bw / 2 + offset[0] - w / 2, y + bh / 2 + offset[1] - h / 2, w, h]
})
const view = $derived.by(() => {
  if (animatedView) return animatedView
  const base = matchedView ?? [
    camera[0] - width / 2,
    camera[1] - height / 2,
    width,
    height,
  ]
  if (!viewportWidth || !viewportHeight) return base
  // Fit rotated flat plans and floor stacks in the rectangular viewport before user zoom.
  const [x, y, w, h] = contextBox()
  const angle = (cameraRoll * Math.PI) / 180
  const c = Math.abs(Math.cos(angle)),
    s = Math.abs(Math.sin(angle))
  const scale =
    (Math.max((w * c + h * s) / viewportWidth, (w * s + h * c) / viewportHeight) *
      1.05) /
    zoom
  const fittedWidth = Math.max(base[2], scale * viewportWidth)
  const fittedHeight = Math.max(base[3], scale * viewportHeight)
  return [
    x + w / 2 + offset[0] - fittedWidth / 2,
    y + h / 2 + offset[1] - fittedHeight / 2,
    fittedWidth,
    fittedHeight,
  ]
})

/** Transform cached flat paths together so every floor stays registered throughout the transition. */
function floorTransform(id: string): string | undefined {
  if (!projection || !displayedProjection || displayedProjection === projection) return
  const project = (point: MapPoint): MapPoint =>
    displayedProjection!.project(projection!.unproject(point, id), id)
  const [x, y] = project([0, 0])
  const [ax, ay] = project([1, 0])
  const [bx, by] = project([0, 1])
  return `matrix(${ax - x} ${ay - y} ${bx - x} ${by - y} ${x} ${y})`
}

/** Fit the destination while moving the selected floor to its projected stack position. */
function showView(next: string): void {
  if (!floor || !flatProjection || !stackProjection) return
  const all = next === allFloors
  const target = all ? floor : levels.find(f => f.properties.level_id === next)
  if (!target) return
  const source = [...view]
  const start = spread
  const end = all ? 1 : 0
  cancelAnimationFrame(frame)
  gestureBox = null
  pinch = null
  // Transfer flat-screen rotation into ground-plane azimuth before raising the stack.
  // At zero tilt these transforms are equivalent; the stack then grows vertically.
  if (all !== exploded) {
    bearing = (((bearing + cameraRoll) % 360) + 360) % 360
    cameraRoll = 0
  }
  // Switching between individual floors keeps the existing orientation unchanged.
  exploded = all
  focusedUnit = ''
  if (!all) chosenFloor = next
  atMinimum = false
  lastTap = null
  zoom = 1
  offset = [0, 0]
  captureEntryPose()
  if (prefersReducedMotion.current || start === end) {
    spread = end
    animatedView = null
    return
  }
  const [x, y, w, h] = all ? stackProjection.box(levels) : flatProjection.box([target])
  const pad = Math.max(w, h) * 0.025 || 1
  const destination = [x - pad, y - pad, w + 2 * pad, h + 2 * pad]
  animatedView = source
  const began = performance.now()
  const step = (now: number): void => {
    const t = Math.min(1, (now - began) / 500)
    const ease = t * t * (3 - 2 * t)
    spread = start + (end - start) * ease
    animatedView =
      t === 1 ? null : source.map((v, i) => v + (destination[i] - v) * ease)
    if (t < 1) frame = requestAnimationFrame(step)
  }
  frame = requestAnimationFrame(step)
}

/** A continuous pinch or wheel burst can reach the fitted floor only once. */
function applyZoom(ratio: number, canExplode: boolean): boolean {
  if (ratio < 1 && !exploded && levels.length > 1 && zoom === 1 && canExplode) {
    showView(allFloors)
    return true
  }
  zoom = Math.min(16, Math.max(exploded ? 0.1 : 1, zoom * ratio))
  if (ratio !== 1) atMinimum = zoom === 1 && ratio < 1
  return false
}

function resetCamera(): void {
  cancelAnimationFrame(heightFrame)
  // Finish any transition and release gesture anchors before restoring the fitted camera.
  cancelAnimationFrame(frame)
  animatedView = null
  spread = exploded ? 1 : 0
  pinch = null
  fingers.clear()
  gestureBox = null
  atMinimum = false
  if (exploded && entryPose) {
    ;[bearing, tilt, zoom, cameraRoll] = entryPose
    offset = [entryPose[4], entryPose[5]]
    manualSpacing = entryPose[6]
    fitHeight = Boolean(entryPose[7])
    return
  }
  bearing = alignedBearing
  tilt = 60
  manualSpacing = 25
  fitHeight = true
  zoom = 1
  cameraRoll = 0
  offset = [0, 0]
}

function orbit(horizontal: number, vertical: number): void {
  bearing = (((bearing + horizontal) % 360) + 360) % 360
  tilt = Math.max(0, Math.min(75, tilt + vertical))
}

function wheelZoom(event: WheelEvent): void {
  if (!event.deltaY) return
  event.preventDefault()
  const now = performance.now()
  if (now - lastWheel > 220) wheelCanExplode = atMinimum && zoom === 1
  lastWheel = now
  if (animatedView) return
  if (exploded && event.altKey) {
    if (event.ctrlKey) orbit(0, -event.deltaY * 0.08)
    else orbit(event.deltaY * 0.12, 0)
    return
  }
  applyZoom(
    Math.exp(-Math.sign(event.deltaY) * Math.min(Math.abs(event.deltaY) * 0.004, 1)),
    wheelCanExplode,
  )
  if (zoom > 1) wheelCanExplode = false
}

$effect(() => {
  const element = svg
  element?.addEventListener('wheel', wheelZoom, { passive: false })
  return () => element?.removeEventListener('wheel', wheelZoom)
})

function local(x: number, y: number): MapPoint {
  const pt = new DOMPoint(x, y).matrixTransform(drawing!.getScreenCTM()!.inverse())
  return [pt.x, pt.y]
}
function down(event: PointerEvent): void {
  if ((event.button !== 0 && !(exploded && event.button === 1)) || animatedView) return
  if (fingers.size >= 2 || !displayedProjection) return
  const point: MapPoint = [event.clientX, event.clientY]
  if (!fingers.size) {
    dragOrbits = event.button === 0 && !event.shiftKey
    if (event.button === 1) event.preventDefault()
    origin = point
    travelled = false
  } else if (fingers.size === 1) {
    dragOrbits = false
    const first = fingers.values().next().value!
    const dx = point[0] - first[0],
      dy = point[1] - first[1]
    const midpoint = local((first[0] + point[0]) / 2, (first[1] + point[1]) / 2)
    // Pivot on the visible floor under the fingertips, even if it is above the selected floor.
    const hit =
      exploded &&
      levels.findLast(f => {
        const id = value(f.properties, 'level_id')
        return contains(displayedProjection!.unproject(midpoint, id), f)
      })
    const level = hit ? value(hit.properties, 'level_id') : floorId
    gestureBox = [...box]
    pinch = {
      anchor: displayedProjection.unproject(midpoint, level),
      level,
      angle: Math.atan2(dy, dx),
      distance: Math.hypot(dx, dy),
      roll: cameraRoll,
      zoom,
      canExplode: !exploded && atMinimum && zoom === 1,
    }
    travelled = true
    lastTap = null
  }
  fingers.set(event.pointerId, point)
  svg?.setPointerCapture(event.pointerId)
}
function move(event: PointerEvent): void {
  const prev = fingers.get(event.pointerId)
  if (!prev || animatedView || !svg?.getScreenCTM()) return
  const next: MapPoint = [event.clientX, event.clientY]
  const other = [...fingers].find(([id]) => id !== event.pointerId)?.[1]
  fingers.set(event.pointerId, next)
  if (!travelled && Math.hypot(next[0] - origin[0], next[1] - origin[1]) < 5) return
  travelled = true
  lastTap = null
  if (dragOrbits && !other) {
    orbit((next[0] - prev[0]) * 0.4, exploded ? (prev[1] - next[1]) * 0.3 : 0)
    return
  }
  if (!other || !pinch || !displayedProjection) {
    const from = local(...prev),
      to = local(...next)
    offset = [offset[0] + from[0] - to[0], offset[1] + from[1] - to[1]]
    return
  }
  const [a, b] = fingers.values()
  const dx = b[0] - a[0],
    dy = b[1] - a[1]
  const distance = Math.hypot(dx, dy)
  if (distance < 1) return
  if (pinch.distance < 1) {
    pinch.distance = distance
    pinch.angle = Math.atan2(dy, dx)
  }
  const angle = Math.atan2(dy, dx) - pinch.angle
  const turn = Math.atan2(Math.sin(angle), Math.cos(angle))
  const ratio = distance / pinch.distance
  if (
    !exploded &&
    pinch.canExplode &&
    ratio < 0.94 &&
    Math.abs(turn) < 0.12 &&
    levels.length > 1
  ) {
    showView(allFloors)
    return
  }
  // Flat plans can twist; 3D stacks stay upright and rotate only through one-finger orbit.
  if (!exploded) cameraRoll = pinch.roll + (turn * 180) / Math.PI
  // The fitted stack is the reset pose, not a minimum zoom: 3D pinches can zoom out too.
  zoom = Math.max(exploded ? 0.1 : 1, Math.min(16, pinch.zoom * ratio))
  if (zoom > 1 || Math.abs(turn) >= 0.12) pinch.canExplode = false
  if (ratio < 0.94 || zoom > 1) atMinimum = zoom === 1

  // With SVG's centered 'meet' fit, one screen pixel spans the larger of these two scales.
  const rect = svg.getBoundingClientRect()
  const scale = Math.max(view[2] / svg.clientWidth, view[3] / svg.clientHeight)
  const screenX = (a[0] + b[0]) / 2 - rect.left - rect.width / 2
  const screenY = (a[1] + b[1]) / 2 - rect.top - rect.height / 2
  const roll = (cameraRoll * Math.PI) / 180
  const localX = screenX * Math.cos(roll) + screenY * Math.sin(roll)
  const localY = -screenX * Math.sin(roll) + screenY * Math.cos(roll)
  const anchor = displayedProjection.project(pinch.anchor, pinch.level)
  offset = [
    anchor[0] - box[0] - box[2] / 2 - localX * scale,
    anchor[1] - box[1] - box[3] / 2 - localY * scale,
  ]
}
function selectPoint(point: MapPoint, client: MapPoint): void {
  if (!floor || !displayedProjection || !onpick) return
  // An outside tap backs out one level, even if it lands in another room or off the plan.
  if (
    focusedUnit &&
    !rooms.some(
      room =>
        value(room.properties, 'unit_id') === focusedUnit && contains(point, room),
    )
  ) {
    changeFloor(floorId)
    return
  }
  if (!contains(point, floor)) return
  const room = rooms.findLast(room => contains(point, room))
  const unitId = room && value(room.properties, 'unit_id')
  const target = room ?? floor
  const key = unitId || floorId
  const selected = pin?.floorId === floorId && (pin?.unitId || floorId) === key
  const now = performance.now()
  const twice =
    lastTap?.key === key &&
    now - lastTap.time < 350 &&
    Math.hypot(client[0] - lastTap.x, client[1] - lastTap.y) < 22
  lastTap = twice ? null : { key, time: now, x: client[0], y: client[1] }
  if (twice) {
    focusedUnit = unitId || ''
    const [x, y, w, h] = displayedProjection.box([target])
    offset = [x + w / 2 - box[0] - box[2] / 2, y + h / 2 - box[1] - box[3] / 2]
    zoom = Math.min(
      16,
      Math.max(1, Math.min(box[2] / (w || 1), box[3] / (h || 1)) * 0.85),
    )
    return
  }
  const matches = units.filter(row => row.unitId === unitId)
  const linked =
    matches.find(row => row.id === locationId) ??
    (matches.length === 1 ? matches[0] : undefined)
  const unitLabel =
    linked?.name ||
    (room &&
      (value(room.properties, 'unit_name_en') ||
        value(room.properties, 'unit_unitnumbername') ||
        value(room.properties, 'unit_category'))) ||
    unitId
  const percent = polygonPercent(
    target,
    point,
    data?.coordinateSpace === 'image-pixels',
  )
  onpick(
    {
      realm: 'interior',
      mapId: map.id,
      hash: map.hash,
      floorId,
      unitId: unitId || undefined,
      unitCategory: room ? value(room.properties, 'unit_category') : undefined,
      unitLabel: unitLabel || undefined,
      unitAddress: room
        ? value(room.properties, 'unit_address_en') || undefined
        : undefined,
      unitLocationId: room
        ? value(room.properties, 'canonical_location_id') || undefined
        : undefined,
      point: selected ? point : null,
      percent: selected ? percent : undefined,
    },
    linked?.id || buildingId,
  )
}
function up(event: PointerEvent): void {
  if (!fingers.delete(event.pointerId)) return
  pinch = null
  if (travelled || !displayedProjection) return
  const client: MapPoint = [event.clientX, event.clientY]
  const position = local(...client)
  if (animatedView) return
  if (exploded && displayedProjection) {
    const level = levels.findLast(f => {
      const id = value(f.properties, 'level_id')
      return contains(displayedProjection!.unproject(position, id), f)
    })
    if (level) showView(value(level.properties, 'level_id'))
  } else selectPoint(displayedProjection.unproject(position, floorId), client)
}
function changeFloor(next: string): void {
  const wasStack = exploded || spread > 0
  showView(next)
  if (next === allFloors || wasStack) return
  onpick?.(
    { realm: 'interior', mapId: map.id, hash: map.hash, floorId: next, point: null },
    buildingId,
  )
}
</script>
{#if data && streetPoint}
  {#key `${map.id}:${map.hash}:${streetPoint.join(',')}`}
    <StreetContext point={streetPoint} onstreets={rows => (streets = rows)} />
  {/key}
{/if}

{#if failed}
  <p role="alert">{t('could_not_load_this_floor_plan')}</p>
  <button
    type="button"
    class="border-line min-h-12 rounded-xl border"
    onclick={() => attempt++}
  >
    {t('retry_floor_plan')}
  </button>
{:else if !data || !projection || !floor}
  <div
    class="bg-surface h-72 animate-pulse rounded-xl"
    role="status"
    aria-label={t('loading_floor_plan')}
  ></div>
{:else}
  <div
    bind:clientWidth={viewportWidth}
    bind:clientHeight={viewportHeight}
    class="relative flex min-h-52 flex-1 touch-none"
  >
    <!-- The drawing is a non-focusable touch surface; controls retain their own focus behavior. -->
    <div class="bg-surface relative min-h-52 flex-1 overflow-hidden rounded-xl">
      <svg
        bind:this={svg}
        role="img"
        focusable="false"
        aria-label={t('floor_plan')}
        class="absolute inset-0 size-full origin-center touch-none outline-none select-none"
        onpointerdown={down}
        onpointermove={move}
        onpointerup={up}
        onpointercancel={event => {
          if (!fingers.delete(event.pointerId)) return
          pinch = null
          travelled = true
          lastTap = null
        }}
        viewBox={view.join(' ')}
      >
        <!-- Rotate scene geometry inside a fixed SVG viewport so its clip rectangle never rotates. -->
        <g
          bind:this={drawing}
          transform={`rotate(${cameraRoll} ${view[0] + view[2] / 2} ${view[1] + view[3] / 2})`}
        >
          <!-- Ground context shares the floor's affine projection and is painted below the building. -->
          <g transform={floorTransform(roadPlaneId)}>
            <!-- Joined paths keep bends continuous; each street is named once above the road fill. -->
            {#each joinedStreets as road, i}
              <path
                id={`${streetPathId}-road-${i}`}
                d={road.path}
                fill="none"
                stroke="color-mix(in srgb, var(--theme-text) 6%, var(--theme-surface))"
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width={roadWidth}
                pointer-events="none"
              />
            {/each}
            {#each joinedStreets as road, i}
              {#if road.label}
                <!-- Leave padding across the road and at both ends, even for long street names. -->
                {@const roadTextSize = Math.min(
                  roadWidth * 0.78,
                  (road.length * 0.8) / Math.max(1, road.label.length * 0.7),
                )}
                <text
                  fill="var(--theme-surface)"
                  text-anchor="middle"
                  dominant-baseline="central"
                  font-size={roadTextSize}
                  font-family="'Roboto Condensed', 'Arial Narrow', sans-serif-condensed, sans-serif"
                  font-weight="800"
                  letter-spacing="0.04em"
                  pointer-events="none"
                >
                  <textPath href={`#${streetPathId}-road-${i}`} startOffset="50%">
                    {road.label}
                  </textPath>
                </text>
              {/if}
            {/each}
          </g>
          {#each visibleFloors as level (level.properties.level_id)}
            {@const id = value(level.properties, 'level_id')}
            {@const transform = imageTransform(level)}
            <g
              data-level={id}
              transform={floorTransform(id)}
              opacity={id === floorId ? 1 : spread}
            >
              <path
                d={projection.path(level)}
                fill="var(--station-paper)"
                stroke="var(--station-edge)"
                vector-effect="non-scaling-stroke"
                fill-rule="evenodd"
              />
              {#if transform}
                <image
                  href={value(level.properties, 'image_url')}
                  width="1"
                  height="1"
                  {transform}
                  preserveAspectRatio="none"
                  pointer-events="none"
                />
              {/if}
              {#each roomsByFloor.get(id) ?? [] as room (room.properties.unit_id)}
                {@const id = value(room.properties, 'unit_id')}
                <path
                  d={projection.path(room)}
                  fill={selectedUnits.has(id)
                    ? 'var(--station-accent)'
                    : assigned.has(id)
                      ? 'var(--station-connector)'
                      : stationFill(room)}
                  fill-rule="evenodd"
                  stroke="var(--station-edge)"
                  fill-opacity={transform ? (selectedUnits.has(id) ? 0.45 : 0.12) : 1}
                  stroke-width="0.8"
                  vector-effect="non-scaling-stroke"
                />
              {/each}
              {#each doorsByFloor.get(id) ?? [] as door}
                <path
                  d={projection.path(door)}
                  fill="none"
                  stroke="var(--station-ink)"
                  vector-effect="non-scaling-stroke"
                />
              {/each}
              {#if projection && id === floorId && !exploded && spread === 0}
                {@const camera = projection}
                <g
                  pointer-events="none"
                  fill="var(--station-ink)"
                  text-anchor="middle"
                  dominant-baseline="central"
                >
                  {#each flightTreads as tread}
                    <path
                      d={camera.path(tread)}
                      stroke="var(--station-connector)"
                      stroke-width="0.6"
                      vector-effect="non-scaling-stroke"
                    />
                  {/each}
                  {#each flightTreads.filter(
                    tread => tread.properties.flight_label,
                  ) as tread}
                    {@const p = camera.project(centre(tread), id)}
                    <text
                      x={p[0]}
                      y={p[1]}
                      data-selected-unit={selectedUnits.has(
                        value(tread.properties, 'unit_id'),
                      ) || undefined}
                      font-size={margin * 0.85}
                      paint-order="stroke"
                      stroke="var(--station-paper)"
                      stroke-width={margin * 0.2}
                    >
                      {tread.properties.flight_label}
                    </text>
                  {/each}
                  {#each rooms.filter(
                    room =>
                      room.properties.unit_address_en &&
                      room.properties.unit_unitnumbername,
                  ) as room}
                    {@const text = partNumberLabel(
                      value(room.properties, 'unit_unitnumbername'),
                    )}
                    {#each polygonLabels(room, point =>
                      camera.project(point, id),
                    ) as anchor}
                      {@const label = fitPolygonText(
                        anchor,
                        margin * 1.2,
                        text.length,
                        1,
                      )}
                      <text
                        x={label.point[0]}
                        y={label.point[1]}
                        font-size={label.size}
                        data-selected-unit={selectedUnits.has(
                          value(room.properties, 'unit_id'),
                        ) || undefined}
                      >
                        <title>{room.properties.unit_address_en}</title>
                        {text}
                      </text>
                    {/each}
                  {/each}
                  {#each symbols as marker}
                    {@const p = camera.project(centre(marker), id)}
                    {@const icon = facilitySymbol(
                      value(marker.properties, 'amenity_category'),
                    )}
                    <g transform={`translate(${p[0]} ${p[1]}) scale(${margin / 14})`}>
                      <title>
                        {partLabel(
                          value(marker.properties, 'amenity_name_en'),
                          value(marker.properties, 'amenity_name_zh'),
                        )}
                      </title>
                      <circle r="13" fill={icon.background} stroke={icon.color} />
                      <path
                        d={icon.path}
                        transform="translate(-10 -10) scale(0.8333)"
                        fill="none"
                        stroke={icon.color}
                        stroke-width="1.8"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      />
                    </g>
                  {/each}
                </g>
              {/if}
              {#if spot && id === pin?.floorId}
                <svg
                  x={spot[0] - width * 0.021}
                  y={spot[1] - width * 0.021}
                  width={width * 0.042}
                  height={width * 0.042}
                  viewBox="0 0 20 20"
                  aria-hidden="true"
                >
                  <path d="M2 2l16 16M18 2 2 18" stroke="white" stroke-width="5" />
                  <path d="M2 2l16 16M18 2 2 18" stroke="#dc2626" stroke-width="3" />
                </svg>
              {/if}
            </g>
          {/each}
        </g>
      </svg>
    </div>
    {#if north !== null}
      <MapCompass heading={((Math.round(-north - cameraRoll) % 360) + 360) % 360} />
    {/if}
    <ViewReset
      visible={exploded
        ? viewMoved
        : Math.abs(bearing - alignedBearing) > 0.01 ||
          Math.abs(cameraRoll) > 0.01 ||
          Math.abs(zoom - 1) > 0.001 ||
          offset.some(value => Math.abs(value) > 0.001)}
      onclick={resetCamera}
      disabled={Boolean(animatedView)}
    />
    {#if exploded &&
      fittedSpacing !== null &&
      Math.abs(spacing - fittedSpacing * Math.sin((tilt * Math.PI) / 180)) > 0.05}
      <button
        type="button"
        class="bg-panel text-ink border-line absolute right-2 bottom-2 flex size-[2.125rem] items-center justify-center rounded-full border p-1 shadow-md"
        aria-label={t('fit_to_building')}
        title={t('fit_to_building')}
        disabled={Boolean(animatedView)}
        onclick={restoreBuildingHeight}
        transition:fade={{ duration: prefersReducedMotion.current ? 0 : 180 }}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          class="size-5"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path
            d="M3 21V3h10v18H3Zm4-14h2M7 11h2M7 15h2M19 3v18m-3-15 3-3 3 3m-6 12 3 3 3-3"
          />
        </svg>
      </button>
    {/if}
  </div>
  {#if controls}
    <div class="grid content-end gap-3">
      {#if exploded}
        <fieldset
          class="grid grid-cols-3 gap-x-3"
          disabled={Boolean(animatedView)}
          transition:slide={{ duration: prefersReducedMotion.current ? 0 : 200 }}
        >
          <legend class="sr-only">{t('stack_camera')}</legend>
          <label class="grid min-w-0 text-xs">
            {t('stack_rotation')}
            <input
              aria-label={t('stack_rotation')}
              type="range"
              min="0"
              max="359"
              step="1"
              class="accent-accent h-8 w-full"
              bind:value={bearing}
            >
          </label>
          <label class="grid min-w-0 text-xs">
            {t('stack_tilt')}
            <input
              aria-label={t('stack_tilt')}
              type="range"
              min="0"
              max="75"
              step="1"
              class="accent-accent h-8 w-full"
              bind:value={tilt}
            >
          </label>
          <label class="grid min-w-0 text-xs">
            {t('stack_spacing')}
            <input
              aria-label={t('stack_spacing')}
              type="range"
              min="0"
              max={Math.max(65, (fittedSpacing ?? 0) * 2)}
              step="0.1"
              class="accent-accent h-8 w-full"
              value={spacing}
              oninput={event => {
                cancelAnimationFrame(heightFrame)
                manualSpacing = event.currentTarget.valueAsNumber
                fitHeight = false
              }}
            >
          </label>
        </fieldset>
      {/if}
      <Selector
        label={t('floor')}
        icon="layer"
        value={exploded ? allFloors : floorId}
        wheel
        options={[
          ...(levels.length > 1 ? [{ id: allFloors, name: t('all_floors') }] : []),
          ...levels.map(row => ({
            id: value(row.properties, 'level_id'),
            name:
              value(row.properties, 'level_name_en') ||
              value(row.properties, 'level_name_zh') ||
              value(row.properties, 'level_id'),
          })),
        ]}
        onchange={changeFloor}
      />
    </div>
  {:else}
    <p class="text-muted text-sm">
      {exploded
        ? t('all_floors')
        : value(floor.properties, 'level_name_en') ||
          value(floor.properties, 'level_name_zh') ||
          floorId}
    </p>
  {/if}
{/if}

<style>
:global([data-theme="breadline-light"]) text[data-selected-unit] {
  fill: white;
  stroke: var(--station-accent);
  stroke-width: 0.12em;
  stroke-linejoin: round;
  paint-order: stroke;
}
</style>
