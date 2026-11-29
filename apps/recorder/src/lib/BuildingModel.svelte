<script lang="ts">
// SVELTE
import { untrack } from 'svelte'
// COMPONENTS
import MapCompass from './MapCompass.svelte'
import ViewReset from './ViewReset.svelte'
import StreetContext from './StreetContext.svelte'
import { preferences } from './preferences.svelte'
import type { MapStreet } from './planGeography'
import type { MapPoint } from '../../../../src/lib/fieldResearch/recorder'
// I18N
import { t } from './i18n'
// COMPONENTS
import BuildingModelSkeleton from './BuildingModelSkeleton.svelte'
import Selector from './Selector.svelte'
// API
import { readRecorderAsset } from './assetCache'
// DOMAIN
import {
  facadeViews,
  resolveFloorLines,
  type FloorLine,
  type FacadeView,
} from '../../../../src/lib/locations/exterior/floorAlignment'
import {
  floorTextureAnchors,
  textureHeight,
} from '../../../../src/lib/locations/exterior/floorTexture'
import type { FacadePin } from '../../../../src/lib/fieldResearch/recorder'
import type { FacadeAnalysis } from '../../../../src/lib/locations/exterior/facades'
import type { ModelViewerElement } from '@google/model-viewer'

let {
  url,
  point = null,
  pin,
  readonly = false,
  onpick,
  active = true,
  floorCamera = null,
  oncamera,
  ondimensions,
}: {
  url: string
  point?: MapPoint | null
  ondimensions?: (dimensions: { x: number; y: number; z: number } | null) => void
  oncamera?: (camera: { bearing: number; tilt: number; verticalSpan?: number }) => void
  active?: boolean
  floorCamera?: { bearing: number; tilt: number; verticalSpan?: number } | null
  pin: FacadePin | null
  readonly?: boolean
  onpick: (pin: FacadePin | null) => void
} = $props()
let host: HTMLDivElement
let viewer = $state.raw<ModelViewerElement>()
let streets = $state<MapStreet[]>([])
$effect(() => {
  const el = viewer,
    anchor = point,
    roads = streets,
    language = preferences.language
  const isFlat = flat
  if (!el || !anchor || !roads.length || isFlat) return
  let disposed = false
  let cleanup: (() => void) | undefined
  void import('./buildingStreets')
    .then(module => module.bindBuildingStreets(el, anchor, roads, language))
    .then(release => {
      if (disposed) release()
      else cleanup = release
    })
    .catch(() => {
      /* Street context must not interrupt the building viewer. */
    })
  return () => {
    disposed = true
    cleanup?.()
  }
})
let views = $state.raw<FacadeView[]>([])
let lines = $state.raw<FloorLine[]>([])
let revision = 0
let assetId = $derived(url.split('/').at(-2)!)
let geometryId = $state('')
let recoveredDepth = $state<number>()
let side = $state('')
let reviewedFront = $state('')
let heading = $state(0)
let cameraRoll = $state(0)
let flat = $state(false)
let face = $derived(views.find(view => view.id === side))
// AI is the initial treatment on comparison models. Keep the user's blend across views.
function initialBlend(saved: FacadePin | null): number {
  try {
    const stored = localStorage.getItem('recorder-exterior-blend')
    const value = stored === null || stored.trim() === '' ? NaN : Number(stored)
    if (Number.isFinite(value) && value >= 0 && value <= 2) return value
  } catch {
    // A blocked store still allows switching imagery for the current model.
  }
  return saved?.blend ?? 2
}
let preferredBlend = initialBlend(untrack(() => pin))
let blend = $state(preferredBlend)
const stopsId = $props.id()
const imageryLabels = ['original_imagery', 'custom_imagery', 'ai_imagery'] as const
let tapOrigin: number | null = null

/** Snap a track tap within a finger-width of a preset while preserving fine dragging and keyboard steps. */
function finishBlendTap(
  event: PointerEvent & { currentTarget: HTMLInputElement },
): void {
  if (tapOrigin === null) return
  tapOrigin = null
  const input = event.currentTarget
  const value = input.valueAsNumber
  const preset = Math.round(value)
  if ((Math.abs(value - preset) * input.clientWidth) / 2 <= 14) changeBlend(preset)
}

function changeBlend(value: number): void {
  preferredBlend = value
  blend = value
  try {
    localStorage.setItem('recorder-exterior-blend', String(value))
  } catch {
    // Keep the active mix in memory.
  }
}
let mixer = $state.raw<{ set: (n: number) => void; dispose: () => void }>()
let imageryIssue = $state(false)
let loading = $state(true)
let problem = $state('')
let attempt = $state(0)
let linePixels = $state<number[]>([])
let markPixel = $state<{ x: number; y: number } | null>(null)
let anchors = $derived(floorTextureAnchors(viewer?.originalGltfJson, side))
let designations = $derived(resolveFloorLines(lines))
let floorContext = $derived(
  pin?.floorLabel && pin.facadeId === side ? pin.floorLabel : '',
)
let readyToPick = $state(false)
const directions = [
  'North',
  'Northeast',
  'East',
  'Southeast',
  'South',
  'Southwest',
  'West',
  'Northwest',
]
function direction(face: FacadeView): string {
  return directions[
    (Math.round((Math.atan2(face.normal[0], -face.normal[2]) * 4) / Math.PI) + 8) % 8
  ]
}
function selectFace(id: string): void {
  const wall = views.find(v => v.id === id)
  if (!readonly && wall && pin?.facadeId !== id)
    onpick({
      realm: 'exterior',
      surface: 'facade',
      assetId,
      geometryId,
      facadeId: id,
      direction: direction(wall),
      percent: null,
      blend,
      alignmentRevision: revision,
    })
  side = id
  flat = true
  cameraRoll = 0
}
// Follow the actual rendered surface under the pointer, excluding roofs and empty background.
function tap(ev: MouseEvent): void {
  if (!viewer || !readyToPick) return
  const hit = viewer.positionAndNormalFromPoint(ev.clientX, ev.clientY)
  if (!hit || Math.abs(hit.normal.y) > 0.3) return
  const score = (v: FacadeView) =>
    v.normal[0] * hit.normal.x + v.normal[2] * hit.normal.z
  const wall = views.reduce<FacadeView | undefined>(
    (best, v) => (!best || score(v) > score(best) ? v : best),
    undefined,
  )
  if (!wall || score(wall) < 0.9) return
  if (!flat) {
    selectFace(wall.id)
    return
  }
  if (readonly || !face || face.id !== wall.id) return
  const { x, y, z } = hit.position
  const elevation = textureHeight(y, anchors, blend, true)
  const u =
    0.5 +
    ((x - face.centre[0]) * face.right[0] + (z - face.centre[2]) * face.right[2]) /
      face.width
  const v = (elevation - face.bottom) / (face.top - face.bottom)
  if (u < 0 || u > 1 || v < 0 || v > 1) return
  const floor = lines.findIndex(
    (line, i) =>
      i < lines.length - 1 &&
      elevation >= line.elevation &&
      elevation < lines[i + 1].elevation,
  )
  onpick({
    realm: 'exterior',
    surface: 'facade',
    assetId,
    geometryId,
    facadeId: face.id,
    direction: direction(face),
    percent: [100 * u, 100 * v],
    depth:
      (x - face.centre[0]) * face.normal[0] + (z - face.centre[2]) * face.normal[2],
    blend,
    alignmentRevision: revision,
    ...(floor < 0
      ? {}
      : { floorId: lines[floor].id, floorLabel: designations[floor].label }),
  })
}
$effect(() => {
  const source = url,
    originalId = assetId,
    saved = untrack(() => pin)
  const reload = attempt > 0
  const controller = new AbortController(),
    { signal } = controller
  const objects: string[] = []
  let worker: Worker | undefined
  let binding: typeof mixer
  loading = true
  imageryIssue = false
  problem = ''
  viewer = undefined
  cameraRoll = 0
  lines = []
  mixer = undefined
  flat = false
  readyToPick = false
  function local(blob: Blob): string {
    signal.throwIfAborted()
    const uri = URL.createObjectURL(blob)
    objects.push(uri)
    return uri
  }
  async function load() {
    await import('@google/model-viewer')
    const base = new URL(source, location.href)
    const metadataUrl = new URL('placement.json', base)
    if (saved) {
      metadataUrl.searchParams.set('geometry', saved.geometryId)
      metadataUrl.searchParams.set('revision', String(saved.alignmentRevision))
    }
    const metadataResponse = await fetch(metadataUrl, { signal })
    if (!metadataResponse.ok) throw Error(t('facade_information_failed'))
    type Alignment = { revision: number; lines: FloorLine[]; frontViewId?: string }
    const metadata = (await metadataResponse.json()) as {
      comparisonFile: string | null
      alignments: Record<string, Alignment>
    }
    if (saved && saved.assetId !== originalId) throw Error(t('earlier_exterior_model'))
    let comparison = saved
      ? saved.geometryId === originalId
        ? null
        : saved.geometryId
      : metadata.comparisonFile
    let blob: Blob | null = null
    if (comparison && /^comparison-[a-f0-9]{64}\.glb$/.test(comparison)) {
      blob = await readRecorderAsset(
        new URL(comparison, base),
        signal,
        file => file,
        reload,
      )
      if (!blob && saved) throw Error(t('saved_imagery_unavailable'))
      if (!blob) comparison = null
    }
    let src: string
    if (blob) src = local(blob)
    else {
      const model = await readRecorderAsset(
        source,
        signal,
        async file => JSON.parse(await file.text()),
        reload,
      )
      if (!model) throw Error(t('building_model_failed'))
      const siblings = new Map<string, string>()
      for (const item of [...(model.buffers ?? []), ...(model.images ?? [])]) {
        const file = item.uri
        if (!file || file.startsWith('data:')) continue
        if (!/^[a-zA-Z0-9_.-]+\.(bin|jpe?g|png)$/i.test(file))
          throw Error('Invalid model resource.')
        if (!siblings.has(file)) {
          const resource = await readRecorderAsset(
            new URL(file, base),
            signal,
            blob => blob,
            reload,
          )
          if (!resource) throw Error(t('building_model_failed'))
          siblings.set(file, local(resource))
        }
        item.uri = siblings.get(file)
      }
      src = local(new Blob([JSON.stringify(model)], { type: 'model/gltf+json' }))
    }
    signal.throwIfAborted()
    geometryId = comparison || originalId
    const el = document.createElement('model-viewer') as ModelViewerElement
    el.alt = t('building_model')
    el.cameraControls = true
    el.setAttribute('interaction-prompt', 'none')
    el.disableTap = true
    el.loading = 'eager'
    el.className = 'absolute inset-0 h-full w-full'
    el.setAttribute('touch-action', 'none')
    const loaded = new Promise<void>((ok, no) => {
      el.addEventListener('load', () => ok(), { once: true, signal })
      el.addEventListener('error', () => no(Error(t('building_model_failed'))), {
        once: true,
        signal,
      })
      signal.addEventListener('abort', () => no(signal.reason), { once: true })
    })
    el.src = src
    host.replaceChildren(el)
    await loaded
    signal.throwIfAborted()
    if (blob) {
      const { bindTextureBlend } = await import(
        '../../../../src/lib/locations/exterior/textureBlend'
      )
      try {
        binding = await bindTextureBlend(el, signal)
        signal.throwIfAborted()
      } catch {
        signal.throwIfAborted()
        imageryIssue = true
      }
    }
    const geometry =
      blob ??
      (await el.exportScene({ binary: true, onlyVisible: true, maxTextureSize: 1 }))
    if (geometry.size > 256 * 1024 * 1024) throw Error(t('facade_model_too_large'))
    const buffer = await geometry.arrayBuffer()
    signal.throwIfAborted()
    worker = new Worker(
      new URL(
        '../../../../src/lib/locations/exterior/facades.worker.ts',
        import.meta.url,
      ),
      { type: 'module' },
    )
    const { result, depth } = await new Promise<{
      result: FacadeAnalysis
      depth?: number
    }>((ok, no) => {
      worker!.onmessage = e => (e.data.error ? no(Error(e.data.error)) : ok(e.data))
      worker!.onerror = () => no(Error(t('facade_geometry_failed')))
      signal.addEventListener('abort', () => no(signal.reason), { once: true })
      const marker =
        saved?.percent && saved.depth === undefined
          ? {
              facadeId: saved.facadeId,
              percent: [...saved.percent],
              blend: saved.blend,
              anchors: floorTextureAnchors(el.originalGltfJson, saved.facadeId),
            }
          : undefined
      worker!.postMessage({ buffer, assetId: geometryId, marker }, [buffer])
    })
    worker.terminate()
    signal.throwIfAborted()
    const nextViews = facadeViews(result.facades)
    if (!nextViews.length) throw Error(t('no_vertical_facades'))
    const alignment = metadata.alignments[geometryId]
    lines = alignment?.lines ?? []
    revision = alignment?.revision ?? 0
    const front = nextViews.find(view => view.id === alignment?.frontViewId)
    const initial =
      front ??
      nextViews.reduce((best, view) =>
        view.comparisonArea > best.comparisonArea ? view : best,
      )
    if (saved && !nextViews.some(v => v.id === saved.facadeId))
      throw Error(t('saved_facade_unavailable'))
    // Publish the new controls together after the geometry and imagery are available.
    recoveredDepth = depth
    reviewedFront = front?.id ?? ''
    side = saved?.facadeId ?? initial.id
    views = nextViews
    mixer = binding
    blend = binding ? preferredBlend : 0
    flat = !!saved
    viewer = el
    loading = false
    readyToPick = true
    ondimensions?.(el.getDimensions())
  }
  void load().catch(e => {
    if (!signal.aborted) {
      problem = e instanceof Error ? e.message : t('building_model_failed')
      loading = false
    }
  })
  return () => {
    ondimensions?.(null)
    taps.clear()
    pinch = null
    pan = null
    controller.abort()
    worker?.terminate()
    binding?.dispose()
    host.replaceChildren()
    for (const uri of objects) URL.revokeObjectURL(uri)
  }
})
$effect(() => {
  mixer?.set(blend)
})
$effect(() => {
  const el = viewer,
    f = face
  if (!el || !f) return
  const theta = (Math.atan2(f.normal[0], f.normal[2]) * 180) / Math.PI
  el.setAttribute('interaction-prompt', flat ? 'none' : 'auto')
  el.fieldOfView = 'auto'
  el.zoomSensitivity = flat ? 0.65 : 1
  if (!flat) {
    el.minCameraOrbit = 'auto auto auto'
    el.maxCameraOrbit = 'auto auto auto'
    const camera = untrack(() => floorCamera)
    el.minCameraOrbit = camera ? 'auto 0deg auto' : 'auto auto auto'
    el.cameraOrbit = camera
      ? -camera.bearing + 'deg ' + camera.tilt + 'deg auto'
      : theta + 'deg auto auto'
    el.cameraTarget = 'auto auto auto'
    void initializePose(el)
    return
  }
  const aspect = el.clientWidth / Math.max(1, el.clientHeight)
  const distance = Math.max(f.width / aspect, f.top - f.bottom) * 2.2
  el.minCameraOrbit = theta + 'deg 90deg 0.05m'
  el.maxCameraOrbit = theta + 'deg 90deg ' + distance * 3 + 'm'
  el.cameraTarget = f.centre.map(v => v + 'm').join(' ')
  el.cameraOrbit = theta + 'deg 90deg ' + distance + 'm'
  void initializePose(el)
})
// A visited floor plan overrides the initial façade view only on entry to the model.
$effect(() => {
  const el = viewer
  const camera = floorCamera
  if (!el || !active || !camera) return
  untrack(() => {
    flat = false
    el.minCameraOrbit = 'auto 0deg auto'
    el.maxCameraOrbit = 'auto auto auto'
    el.cameraOrbit = -camera.bearing + 'deg ' + camera.tilt + 'deg auto'
    el.cameraTarget = 'auto auto auto'
    void initializePose(el)
  })
})
// Capture resolved framing after entry; stale initialization cannot replace a newer pose.
let initialPose = $state.raw<{
  orbit: string
  target: string
  fov: string
  values: number[]
} | null>(null)
let viewMoved = $state(false)
let poseRevision = 0

function cameraValues(el: ModelViewerElement): number[] {
  const o = el.getCameraOrbit(),
    p = el.getCameraTarget()
  return [o.theta, o.phi, o.radius, p.x, p.y, p.z, el.getFieldOfView()]
}

async function initializePose(el: ModelViewerElement): Promise<void> {
  const revision = ++poseRevision
  initialPose = null
  viewMoved = false
  cameraRoll = 0
  await el.updateComplete
  el.jumpCameraToGoal()
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
  if (revision !== poseRevision || viewer !== el) return
  const values = cameraValues(el)
  const correction = Math.max(
    1,
    (el.getIdealAspect() * el.clientHeight) / Math.max(1, el.clientWidth),
  )
  initialPose = {
    orbit: `${values[0]}rad ${values[1]}rad ${values[2]}m`,
    target: `${values[3]}m ${values[4]}m ${values[5]}m`,
    fov: `${2 * Math.atan(Math.tan((values[6] * Math.PI) / 360) / correction)}rad`,
    values,
  }
}

function resetView(): void {
  if (!viewer || !initialPose) return
  viewer.cameraOrbit = initialPose.orbit
  viewer.cameraTarget = initialPose.target
  viewer.fieldOfView = initialPose.fov
  cameraRoll = 0
  const el = viewer
  void el.updateComplete.then(() => el.jumpCameraToGoal())
}

$effect(() => {
  const el = viewer,
    pose = initialPose,
    roll = cameraRoll
  if (!el || !pose) return
  const update = (): void => {
    const current = cameraValues(el)
    viewMoved =
      Math.abs(roll) > 0.1 ||
      current.some((v, i) => {
        const delta =
          i === 0
            ? Math.atan2(Math.sin(v - pose.values[i]), Math.cos(v - pose.values[i]))
            : v - pose.values[i]
        return (
          Math.abs(delta) >
          (i >= 2 && i <= 5 ? Math.max(0.0001, pose.values[2] * 0.0001) : 0.001)
        )
      })
  }
  update()
  el.addEventListener('camera-change', update)
  return () => el.removeEventListener('camera-change', update)
})
// The camera looks inward from its orbit. In the facade coordinate frame, -Z is north.
$effect(() => {
  const el = viewer
  if (!el || flat) return
  function updateHeading() {
    heading =
      ((Math.round((-el!.getCameraOrbit().theta * 180) / Math.PI - cameraRoll) % 360) +
        360) %
      360
  }
  updateHeading()
  el.addEventListener('camera-change', updateHeading)
  return () => el.removeEventListener('camera-change', updateHeading)
})
// Report the visible model pose, including a selected façade, for the next floor-plan visit.
$effect(() => {
  const el = viewer
  if (!el || !active) return
  function publishCamera(): void {
    const orbit = el!.getCameraOrbit()
    oncamera?.({
      bearing: (-orbit.theta * 180) / Math.PI,
      tilt: (orbit.phi * 180) / Math.PI,
      verticalSpan: 2 * orbit.radius * Math.tan((el!.getFieldOfView() * Math.PI) / 360),
    })
  }
  el.addEventListener('camera-change', publishCamera)
  return () => el.removeEventListener('camera-change', publishCamera)
})
// Hotspots project the registered elevations and the saved cross through the same camera as the model.
$effect(() => {
  const el = viewer
  const guides = flat && face ? lines : []
  const wall = views.find(view => view.id === pin?.facadeId)
  const marked =
    wall &&
    pin?.assetId === assetId &&
    pin.geometryId === geometryId &&
    (!flat || wall.id === side)
      ? pin.percent
      : null
  linePixels = []
  markPixel = null
  if (!el) return
  const spots: HTMLElement[] = []
  function anchor(name: string, f: FacadeView, across: number, y: number, depth = 0) {
    const node = document.createElement('span')
    node.slot = 'hotspot-' + name
    node.dataset.position = [
      f.centre[0] + f.right[0] * across + f.normal[0] * depth,
      y,
      f.centre[2] + f.right[2] * across + f.normal[2] * depth,
    ].join(' ')
    node.dataset.normal = f.normal.join(' ')
    el!.append(node)
    spots.push(node)
  }
  if (face) {
    for (const [i, line] of guides.entries())
      anchor('floor-' + i, face, 0, textureHeight(line.elevation, anchors, blend))
  }
  const depth = pin?.depth ?? recoveredDepth
  if (marked && wall && (flat || depth !== undefined)) {
    const elevation = wall.bottom + (marked[1] / 100) * (wall.top - wall.bottom)
    const registration = floorTextureAnchors(el.originalGltfJson, wall.id)
    anchor(
      'cross',
      wall,
      (marked[0] / 100 - 0.5) * wall.width,
      textureHeight(elevation, registration, blend),
      depth,
    )
  }
  let frame = 0
  function project() {
    linePixels = guides.map(
      (_, i) => el!.queryHotspot('hotspot-floor-' + i)?.canvasPosition.y ?? -1000,
    )
    const cross = el!.queryHotspot('hotspot-cross')
    markPixel = cross?.facingCamera ? cross.canvasPosition : null
    if (!flat && cross?.facingCamera && wall) {
      // A nearer wing of the building may obscure a wall even while its normal faces the camera.
      const rect = el!.getBoundingClientRect()
      const hit = el!.positionAndNormalFromPoint(
        rect.left + cross.canvasPosition.x,
        rect.top + cross.canvasPosition.y,
      )
      if (hit) {
        const p = cross.position,
          q = hit.position
        const nearer = (q.x - p.x) * wall.normal[0] + (q.z - p.z) * wall.normal[2]
        if (nearer > Math.max(0.001, wall.width * 0.0001)) markPixel = null
      }
    }
  }
  function schedule() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(project)
  }
  const resize = new ResizeObserver(schedule)
  resize.observe(el)
  el.addEventListener('camera-change', schedule)
  schedule()
  return () => {
    el.removeEventListener('camera-change', schedule)
    resize.disconnect()
    cancelAnimationFrame(frame)
    for (const spot of spots) spot.remove()
  }
})
const taps = new Map<number, PointerEvent>()
let pinch: {
  distance: number
  halfFovTangent: number
  aspectCorrection: number
} | null = null
let moved = false,
  start = [0, 0]
let pan: {
  target: ReturnType<ModelViewerElement['getCameraTarget']>
  metresPerPixel: number
} | null = null

function beginGesture(e: PointerEvent): void {
  if (!(e.target instanceof Node) || !host.contains(e.target)) return
  if (!taps.size) {
    start = [e.clientX, e.clientY]
    moved = false
    if (flat && viewer && e.button === 0 && !e.shiftKey) {
      const radius = viewer.getCameraOrbit().radius
      pan = {
        target: viewer.getCameraTarget(),
        metresPerPixel:
          (2 * radius * Math.tan((viewer.getFieldOfView() * Math.PI) / 360)) /
          Math.max(1, viewer.clientHeight),
      }
    }
  } else {
    moved = true
    pan = null
  }
  taps.set(e.pointerId, e)
  if (!viewer || flat || taps.size !== 2) return
  const [a, b] = taps.values()
  if (a.pointerType !== 'touch' || b.pointerType !== 'touch') return
  pinch = {
    distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
    halfFovTangent: Math.tan((viewer.getFieldOfView() * Math.PI) / 360),
    aspectCorrection: Math.max(
      1,
      (viewer.getIdealAspect() * viewer.clientHeight) / viewer.clientWidth,
    ),
  }
  // Keep native two-finger panning and custom pinch zoom; 3D twist does not rotate the model.
  viewer.zoomSensitivity = 0
}

function moveGesture(e: PointerEvent): void {
  if (!taps.has(e.pointerId)) return
  taps.set(e.pointerId, e)
  if (viewer && pinch && taps.size === 2) {
    const [a, b] = taps.values()
    const distance = Math.max(
      1,
      Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
    )
    const tangent = (pinch.halfFovTangent * pinch.distance) / distance
    // The property uses an unadjusted field of view. The getter includes portrait framing.
    viewer.fieldOfView = 2 * Math.atan(tangent / pinch.aspectCorrection) + 'rad'
    viewer.jumpCameraToGoal()
    return
  }
  const dx = e.clientX - start[0],
    dy = e.clientY - start[1]
  if (Math.hypot(dx, dy) > 5) moved = true
  if (!moved || !pan || !flat || !viewer || !face) return
  const { target, metresPerPixel } = pan
  const across = -dx * metresPerPixel
  viewer.cameraTarget = [
    target.x + across * face.right[0],
    target.y + dy * metresPerPixel,
    target.z + across * face.right[2],
  ]
    .map(value => value + 'm')
    .join(' ')
  viewer.jumpCameraToGoal()
}

function endGesture(e: PointerEvent): void {
  if (!taps.delete(e.pointerId)) return
  pan = null
  if (pinch && taps.size < 2) {
    pinch = null
    if (viewer) viewer.zoomSensitivity = flat ? 0.65 : 1
  }
  if (e.type === 'pointercancel') moved = true
  else if (!moved) tap(e)
}
</script>
{#if point}
  {#key point.join(',')}
    <StreetContext
      {point}
      onstreets={rows => {
        streets = rows
      }}
    />
  {/key}
{/if}
<fieldset
  class="bg-surface relative min-h-56 min-w-0 flex-1 overflow-hidden rounded-xl"
  aria-label={t('building_model')}
  onpointerdowncapture={beginGesture}
  onpointermovecapture={moveGesture}
  onpointercancelcapture={endGesture}
  onpointerupcapture={endGesture}
>
  <div class="absolute inset-0 origin-center" style:rotate={`${cameraRoll}deg`}>
    <div bind:this={host} class="absolute inset-0"></div>
    {#if markPixel}
      <span
        role="img"
        aria-label={t('marker')}
        class="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-3xl font-bold text-red-600 [text-shadow:0_0_2px_white]"
        style:left={markPixel.x + 'px'}
        style:top={markPixel.y + 'px'}
        >×</span
      >
    {/if}
  </div>
  {#if loading}
    <BuildingModelSkeleton />
  {/if}
  {#if readyToPick && !flat}
    <MapCompass {heading} />
    <ViewReset visible={viewMoved} onclick={resetView} />
  {/if}
  {#if flat}
    {#each linePixels as y, i}
      <div
        aria-hidden="true"
        class="pointer-events-none absolute inset-x-0 border-t border-dashed border-white/80"
        style:top={y + 'px'}
      >
        <small class="bg-black/70 px-1 text-white">{designations[i]?.label}</small>
      </div>
    {/each}
    <button
      type="button"
      aria-label={t('return_to_model')}
      title={t('return_to_model')}
      class="bg-panel text-ink border-line absolute right-2 bottom-2 grid size-11 place-items-center rounded-full border shadow-md"
      onclick={() => (flat = false)}
    >
      <svg
        aria-hidden="true"
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="m9 5-6 6 6 6m-6-6h11a6 6 0 0 1 6 6v2" />
      </svg>
    </button>
  {/if}
</fieldset>
<div class="grid content-end gap-3">
  {#if problem}
    <p role="alert">{problem}</p>
    <button type="button" class="min-h-11" onclick={() => attempt++}>
      {t('retry')}
    </button>
  {/if}
  {#if flat && face}
    {#if floorContext}
      <p class="font-semibold">{floorContext} · {direction(face)} facade</p>
    {/if}
  {/if}
  <fieldset
    class="grid min-w-0"
    aria-label={t('model_imagery')}
    disabled={!readyToPick || !mixer}
  >
    <div class="grid grid-cols-3 text-xs">
      {#each imageryLabels as label, index (label)}
        <button
          type="button"
          class="min-h-7 text-center first:text-left last:text-right"
          aria-pressed={blend === index}
          onclick={() => changeBlend(index)}
        >
          {t(label)}
        </button>
      {/each}
    </div>
    <input
      aria-label={t('model_imagery')}
      type="range"
      min="0"
      max="2"
      step="0.01"
      list={stopsId}
      class="w-full touch-none"
      value={blend}
      onpointerdown={event => (tapOrigin = event.clientX)}
      onpointermove={event => {
        if (tapOrigin !== null && Math.abs(event.clientX - tapOrigin) > 4)
          tapOrigin = null
      }}
      onpointercancel={() => (tapOrigin = null)}
      onpointerup={finishBlendTap}
      oninput={event => changeBlend(event.currentTarget.valueAsNumber)}
    >
    <datalist id={stopsId}>
      {#each imageryLabels as label, index (label)}
        <option value={index} label={t(label)}></option>
      {/each}
    </datalist>
  </fieldset>
  {#if imageryIssue}
    <small>{t('only_original')}</small>
  {/if}
  <Selector
    label={t('facade')}
    showLabel={false}
    icon="building"
    value={side}
    wheel
    disabled={readonly || !readyToPick}
    options={views.map((v, i) => ({
      id: v.id,
      name: direction(v) + ' · ' + (i + 1) + ' of ' + views.length,
      address: v.id === reviewedFront ? t('front') : undefined,
    }))}
    onchange={selectFace}
  />
</div>
