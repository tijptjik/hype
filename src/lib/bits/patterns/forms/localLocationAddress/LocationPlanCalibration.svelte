<script lang="ts">
// SVELTE
import { onMount, untrack, type Snippet } from 'svelte'
// THREE
import { Vector3, type Matrix4 } from 'three'
import type { ModelScene } from '@google/model-viewer/lib/three-components/ModelScene.js'
// API
import {
  getBuildingPlacements,
  saveBuildingPlacement,
} from '#lib/api/buildingPlacement.remote.js'
import { getExteriorAlignment } from '#lib/api/exteriorAlignment.remote.js'
import { getBuildingInteriorPreview } from '#lib/api/locationInterior.remote.js'
import { getLocationExterior } from '#lib/api/locationExterior.remote.js'
import { findLocationInteriorFootprints } from '#lib/api/locationInteriorFootprint.remote.js'
import {
  getLocationPlanCalibration,
  saveLocationPlanCalibration,
} from '#lib/api/locationPlanCalibration.remote.js'
// DOMAIN
import { hongKongGrid } from '#lib/locations/exterior/hongKongGrid.js'
import { bounds, type IndoorData } from '#lib/indoor/model.js'
import {
  combinePlanFootprints,
  planRegistration,
  planToStreet,
  suggestPlanAlignment,
  type PlanRegistration,
} from '#lib/indoor/planCalibration.js'
import { planCalibrationSchema } from '#lib/indoor/planCalibrationSchema.js'
import orientations from '#lib/indoor/planOrientations.json'
// COMPONENTS
import BuildingScopeSelector from './BuildingScopeSelector.svelte'
import BuildingCoverage from './BuildingCoverage.svelte'
import Tabs from '#lib/bits/core/tabs/Tabs.svelte'
import ExteriorFootprintPicker from './ExteriorFootprintPicker.svelte'
// TYPES
import type { PhysicalBuildingMember } from '#lib/locations/physicalBuilding.js'
import type {
  Coverage,
  FloorPlacement,
  PlacementRevision,
} from '#lib/locations/buildingPlacement.js'
import type { ModelViewerElement } from '@google/model-viewer'
import type { FeatureCollection, Polygon, MultiPolygon } from 'geojson'
import type { ExteriorFootprintProperties } from '#lib/locations/exterior/footprints.server.js'

let {
  locationId,
  mapId,
  hash,
  header,
  membershipEditor,
  members,
  organisationId,
  selectedConstituent = $bindable(''),
}: {
  locationId: string
  mapId: string
  hash: string
  header: Snippet<[Snippet?]>
  membershipEditor?: import('svelte').Snippet
  members: PhysicalBuildingMember[]
  organisationId: string | null
  selectedConstituent?: string
} = $props()
let activeTab = $state('reference')
const tabs = [
  { value: 'reference', label: 'Reference and Fit' },
  { value: 'alignment', label: 'Footprint Alignment' },
  { value: 'model', label: '3D Model Comparison' },
]
let data = $state<IndoorData | null>(null)
let exterior = $state<Awaited<ReturnType<typeof getLocationExterior>> | null>(null)
let nearby = $state<Awaited<ReturnType<typeof findLocationInteriorFootprints>> | null>(
  null,
)
let loading = $state(true)
let loadingFootprints = $state(false)
let saving = $state(false)
let message = $state('')
let revision = $state(0)
let rotation = $state(0)
let scale = $state(0.05)
let east = $state(0)
let north = $state(0)
let origin = $state<[number, number]>([114.19, 22.33])
let sourceCentre = $state<[number, number]>([0, 0])
let selected = $state<string[]>([])
let retainedFootprint = $state<Polygon | MultiPolygon | null>(null)
let height = $state<number | undefined>()
let floorIndex = $state(0)
let blend = $state(0.5)
let modelHost = $state<HTMLDivElement>()
let ready = $state(false)
let viewer = $state.raw<ModelViewerElement>()
let modelHeight = $state(0)
let modelWidth = $state(0)
let modelCentre = $state({ x: 0, y: 0, z: 0 })
let camera = $state.raw<Matrix4>()
let sceneKey: typeof import('@google/model-viewer/lib/model-viewer-base.js').$scene
let placements = $state<PlacementRevision[]>([])
let floorRevision = $state(0)
let inheritedRevision = $state(0)
const placementQuery = $derived(getBuildingPlacements({ locationId, organisationId }))
$effect(() => {
  if (placementQuery.current) placements = placementQuery.current
})
let coverage = $state<Coverage>({ whole: false, members: [] })
let elevation = $state<number | undefined>()
let storeyHeight = $state<number | undefined>()
let boundaries = $state<FloorPlacement['boundaries']>(null)
let alignment = $state<Awaited<ReturnType<typeof getExteriorAlignment>>>(null)
let boundaryGeometry = $state('')
let scopeMode = $state<'floor' | 'default'>('floor')
const floorRows = $derived(
  placements.flatMap(row =>
    row.placement.kind === 'floor' &&
    row.placement.mapId === mapId &&
    row.placement.hash === hash
      ? [
          {
            revision: row.revision,
            inheritedRevision: row.inheritedRevision,
            placement: row.placement,
          },
        ]
      : [],
  ),
)
const sliceRows = $derived(
  placements.flatMap(row => (row.placement.kind === 'slice' ? [row.placement] : [])),
)
const scopedSlices = $derived(
  (exterior?.slices ?? []).filter(
    slice =>
      !selectedConstituent ||
      sliceRows.some(
        row =>
          row.modelId === slice.modelId &&
          row.sheet === slice.sheet &&
          (row.coverage.whole || row.coverage.members.includes(selectedConstituent)),
      ),
  ),
)
const floors = $derived(data?.level_polygon.features ?? [])
const floor = $derived(floors[floorIndex])
const modelFootprints = $derived(
  scopedSlices.flatMap(slice =>
    slice.footprint?.properties.csuid === slice.footprintId && slice.footprint
      ? [slice.footprint]
      : [],
  ) ?? [],
)
const modelFootprintIds = $derived([
  ...new Set(modelFootprints.map(f => f.properties.csuid)),
])
const footprints = $derived.by<
  FeatureCollection<Polygon | MultiPolygon, ExteriorFootprintProperties>
>(() => ({
  type: 'FeatureCollection',
  features: [
    ...new Map(
      [...(nearby?.footprints.features ?? []), ...modelFootprints].map(
        feature => [feature.properties.csuid, feature] as const,
      ),
    ).values(),
  ],
}))
const usingModelFootprints = $derived(
  selected.length > 0 &&
    selected.length === modelFootprintIds.length &&
    selected.every(id => modelFootprintIds.includes(id)),
)
const footprint = $derived.by(() => {
  if (retainedFootprint) return retainedFootprint
  const features = selected.map(id =>
    footprints.features.find(f => f.properties.csuid === id),
  )
  if (features.some(feature => !feature)) return null
  return combinePlanFootprints(
    features.flatMap(feature => (feature ? [feature.geometry] : [])),
  )
})
const registration = $derived<PlanRegistration>({
  origin,
  sourceCentre,
  rotation,
  metresPerPixel: scale,
  offset: [east, north],
  footprintId: selected[0] ?? '',
  footprintIds: selected,
  ...(footprint ? { footprint } : {}),
})
const pixelPlan = $derived(data?.coordinateSpace === 'image-pixels')
const floorRings = $derived(
  floor?.geometry.type === 'Polygon'
    ? floor.geometry.coordinates
    : floor?.geometry.type === 'MultiPolygon'
      ? floor.geometry.coordinates.flat()
      : [],
)
const footprintRings = $derived(
  footprint?.type === 'Polygon'
    ? footprint.coordinates
    : (footprint?.coordinates.flat() ?? []),
)
/** Convert geographic points to local metres for a north-up comparison. @param p Longitude/latitude. @returns East and screen-down metres. */
function local(p: number[]): number[] {
  return [
    (p[0] - origin[0]) * 111320 * Math.cos((origin[1] * Math.PI) / 180),
    -(p[1] - origin[1]) * 111320,
  ]
}
const projected = $derived(
  floorRings.map(ring =>
    ring.map(p => local(pixelPlan ? planToStreet([p[0], p[1]], registration) : p)),
  ),
)
const reference = $derived(footprintRings.map(ring => ring.map(local)))
const suggestion = $derived(
  pixelPlan
    ? suggestPlanAlignment(
        floorRings,
        reference.map(ring => ring.map(([x, y]) => [x, -y])),
        rotation,
      )
    : null,
)
const saveInput = $derived(
  planCalibrationSchema.safeParse({
    rotation,
    heightMetres: height ?? null,
    registration: pixelPlan && footprint ? { ...registration, footprint } : null,
  }),
)
const canSave = $derived(
  !loading &&
    !saving &&
    Boolean(data && floor) &&
    (scopeMode === 'floor' || pixelPlan) &&
    (scopeMode === 'default' || storeyHeight === undefined || storeyHeight > 0) &&
    saveInput.success &&
    (!selected.length || Boolean(footprint)),
)
const viewBox = $derived.by(() => {
  const points = [...projected.flat(), ...reference.flat()]
  if (!points.length) return '-25 -25 50 50'
  const xs = points.map(p => p[0]),
    ys = points.map(p => p[1])
  const x = Math.min(...xs),
    y = Math.min(...ys)
  return `${x - 5} ${y - 5} ${Math.max(...xs) - x + 10} ${Math.max(...ys) - y + 10}`
})
/** SVG rings preserve courtyard holes. @param rings Projected rings. @returns SVG path. */
function path(rings: number[][][]): string {
  return rings.map(ring => `M${ring.map(p => p.join(',')).join('L')}Z`).join(' ')
}
/** Update the reference and fit the plan to the new selection. @param id Footprint identity. @returns Nothing. */
function select(id: string): void {
  selected = selected.includes(id)
    ? selected.filter(value => value !== id)
    : [...selected, id]
  retainedFootprint = null
  fit()
}
/** Apply the suggested heading, scale and position. @returns Nothing. */
function fit(): void {
  if (!suggestion) return
  const { rotation: heading, sourceCentre: centre, metresPerPixel, offset } = suggestion
  rotation = heading
  sourceCentre = [centre[0], centre[1]]
  scale = metresPerPixel
  ;[east, north] = offset
}
/** Fit to the outlines explicitly linked to the exterior model slices. @returns Whether a fit was applied. */
function fitModel(): boolean {
  if (!modelFootprintIds.length) return false
  const previous = { selected, retainedFootprint, origin }
  selected = modelFootprintIds
  retainedFootprint = null
  const geometry = modelFootprints[0].geometry
  const point =
    geometry.type === 'Polygon'
      ? geometry.coordinates[0]?.[0]
      : geometry.coordinates[0]?.[0]?.[0]
  if (point) origin = [point[0], point[1]]
  if (!pixelPlan) {
    activeTab = 'alignment'
    return true
  }
  if (!suggestion) {
    ;({ selected, retainedFootprint, origin } = previous)
    return false
  }
  fit()
  activeTab = 'alignment'
  return true
}
/** Describe the reviewed coverage of a drawing in the floor selector. @param id Published level. @returns Readable coverage. */
function floorCoverageName(id: string): string {
  const value = floorRows.find(row => row.placement.levelId === id)?.placement.coverage
  if (value?.whole) return 'Whole building'
  return (
    value?.members
      .map(id => members.find(member => member.childLocationId === id)?.names?.en ?? id)
      .join(', ') || 'Unassigned'
  )
}
/** Snapshot form values so browsing another floor preserves work in progress. @returns Independent edit buffer. */
function snapshotFloor() {
  return structuredClone(
    $state.snapshot({
      rotation,
      scale,
      east,
      north,
      origin,
      sourceCentre,
      selected,
      retainedFootprint,
      height,
      coverage,
      elevation,
      storeyHeight,
      boundaries,
      floorRevision,
      inheritedRevision,
    }),
  )
}
type FloorBuffer = ReturnType<typeof snapshotFloor>
let defaults = $state.raw<FloorBuffer>()
const buffers = new Map<string, FloorBuffer>()
/** Restore the selected drawing or its plan-wide defaults. @param index Floor index. @param mode Edit target. @returns Nothing. */
function switchFloor(index: number, mode: 'floor' | 'default' = 'floor'): void {
  if (!defaults) return
  const key = scopeMode === 'default' ? '' : String(floor?.properties.level_id)
  buffers.set(key, snapshotFloor())
  floorIndex = index
  scopeMode = mode
  restoreFloor()
}
/** Load source-specific saved geometry, with in-session edits taking priority. @returns Nothing. */
function restoreFloor(): void {
  if (!defaults) return
  const id = String(floor?.properties.level_id)
  const draft = buffers.get(scopeMode === 'default' ? '' : id)
  const saved =
    scopeMode === 'floor'
      ? floorRows.find(row => row.placement.levelId === id)?.placement
      : undefined
  const state = structuredClone(draft ?? defaults)
  if (!draft && saved) {
    const c = saved.calibration
    state.floorRevision =
      floorRows.find(row => row.placement.levelId === id)?.revision ?? 0
    state.inheritedRevision =
      floorRows.find(row => row.placement.levelId === id)?.inheritedRevision ?? 0
    state.rotation = c.rotation
    state.height = c.heightMetres ?? undefined
    state.coverage = saved.coverage
    state.elevation = saved.elevation ?? undefined
    state.storeyHeight = saved.storeyHeight ?? undefined
    state.boundaries = saved.boundaries
    state.selected = []
    state.retainedFootprint = null
    if (saved.geographicReference) {
      state.selected = saved.geographicReference.footprintIds ?? [
        saved.geographicReference.footprintId,
      ]
      state.retainedFootprint = saved.geographicReference.footprint
    }
    if (c.registration) {
      const r = c.registration
      state.origin = [...r.origin]
      state.sourceCentre = [...r.sourceCentre]
      state.scale = r.metresPerPixel
      ;[state.east, state.north] = r.offset
      state.selected = r.footprintIds ?? [r.footprintId]
      state.retainedFootprint = r.footprint
    }
  }
  ;({
    rotation,
    scale,
    east,
    north,
    origin,
    sourceCentre,
    selected,
    retainedFootprint,
    height,
    coverage,
    elevation,
    storeyHeight,
    boundaries,
    floorRevision,
    inheritedRevision,
  } = state)
}
$effect(() => {
  const id = selectedConstituent
  untrack(() => {
    if (!data || !id) return
    const first = floorRows.find(row => row.placement.coverage.members.includes(id))
    const index = floors.findIndex(
      f => f.properties.level_id === first?.placement.levelId,
    )
    if (index >= 0) switchFloor(index)
  })
})
/** Link adjacent reviewed exterior lines and pin their source revision. @param id Base line ID. @returns Nothing. */
function linkBoundaries(id: string): void {
  boundaries = null
  if (!id || !alignment || !exterior?.model) return
  const i = alignment.lines.findIndex(line => line.id === id)
  const base = alignment.lines[i],
    top = alignment.lines[i + 1]
  if (!base || !top) return
  boundaries = {
    assetId: exterior.model.assetId,
    geometryId: boundaryGeometry,
    revision: alignment.revision,
    baseId: id,
    topId: top.id,
  }
  elevation = base.elevation
  storeyHeight = top.elevation - base.elevation
}
/** Reload exact source identities and the most recent review. @returns Completion. */
async function load(): Promise<void> {
  loading = true
  data = null
  message = ''
  try {
    const modelQuery = getLocationExterior({ locationId })
    await modelQuery.refresh()
    const [plan, model] = await Promise.all([
      getBuildingInteriorPreview({ locationId, hash }),
      modelQuery,
    ])
    const calibrationQuery = getLocationPlanCalibration({
      locationId,
      mapId,
      hash,
      assetId: model.model?.assetId ?? '',
    })
    await calibrationQuery.refresh()
    const saved = await calibrationQuery
    await placementQuery.refresh()
    placements = await placementQuery
    boundaryGeometry = model.model?.assetId ?? ''
    alignment = model.model
      ? await getExteriorAlignment({
          locationId,
          assetId: model.model.assetId,
          geometryId: boundaryGeometry,
        })
      : null
    if (!alignment && model.model?.comparisonFile) {
      boundaryGeometry = model.model.comparisonFile
      alignment = await getExteriorAlignment({
        locationId,
        assetId: model.model.assetId,
        geometryId: boundaryGeometry,
      })
    }
    revision = saved?.revision ?? 0
    const legacy = planRegistration(hash)
    const initial = saved ? saved.calibration.registration : legacy
    selected = []
    retainedFootprint = null
    nearby = null
    rotation =
      saved?.calibration.rotation ??
      legacy?.rotation ??
      (orientations as Record<string, { rotation: number }>)[hash]?.rotation ??
      Number(plan.level_polygon.features[0]?.properties.north_clockwise_degrees ?? 0)
    height = saved?.calibration.heightMetres ?? undefined
    scale = 0.05
    east = 0
    north = 0
    floorIndex = 0
    if (initial) {
      origin = [initial.origin[0], initial.origin[1]]
      sourceCentre = [initial.sourceCentre[0], initial.sourceCentre[1]]
      scale = initial.metresPerPixel
      ;[east, north] = initial.offset
      selected = initial.footprintIds ?? [initial.footprintId]
      retainedFootprint = initial.footprint ?? null
    } else if (plan.level_polygon.features[0]) {
      const b = bounds(plan.level_polygon.features[0])
      sourceCentre = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]
    }
    await import('@google/model-viewer')
    sceneKey = (await import('@google/model-viewer/lib/model-viewer-base.js')).$scene
    exterior = model
    data = plan
    activeTab = retainedFootprint ? 'alignment' : 'reference'
    // Fit a new calibration when every model slice has an explicit outline.
    if (
      !saved &&
      !initial &&
      model.slices.length &&
      modelFootprints.length === model.slices.length
    )
      fitModel()
    coverage = { whole: false, members: [] }
    elevation = undefined
    storeyHeight = undefined
    boundaries = null
    buffers.clear()
    floorRevision = 0
    inheritedRevision = 0
    defaults = snapshotFloor()
    if (!pixelPlan) scopeMode = 'floor'
    const first = floorRows.find(row =>
      row.placement.coverage.members.includes(selectedConstituent),
    )
    floorIndex = Math.max(
      0,
      floors.findIndex(f => f.properties.level_id === first?.placement.levelId),
    )
    restoreFloor()
    if (retainedFootprint) activeTab = 'alignment'
    ready = true
  } catch (error) {
    message = error instanceof Error ? error.message : 'Could not load calibration.'
  } finally {
    loading = false
  }
}
/** Save the current heading and any footprint alignment. @returns Completion. */
async function save(): Promise<void> {
  if (!canSave || !saveInput.success) return
  saving = true
  message = ''
  try {
    if (scopeMode === 'floor' && floor) {
      const id = String(floor.properties.level_id)
      const result = await saveBuildingPlacement({
        locationId,
        organisationId,
        assetId: exterior?.model?.assetId ?? '',
        expectedRevision: floorRevision,
        inheritedRevision,
        placement: {
          kind: 'floor',
          levelId: id,
          mapId,
          hash,
          coverage,
          elevation: elevation ?? null,
          storeyHeight: storeyHeight ?? null,
          boundaries,
          calibration: saveInput.data,
          ...(pixelPlan || !footprint
            ? {}
            : {
                geographicReference: {
                  footprint: planCalibrationSchema.shape.registration
                    .unwrap()
                    .shape.footprint.parse(footprint),
                  footprintId: selected[0],
                  footprintIds: selected,
                },
              }),
        },
      })
      placements = [
        ...placements.filter(
          item =>
            !(
              item.placement.kind === 'floor' &&
              item.placement.levelId === id &&
              item.placement.mapId === mapId &&
              item.placement.hash === hash
            ),
        ),
        result,
      ]
      floorRevision = result.revision
      inheritedRevision = 0
      await placementQuery.refresh()
      message = 'Floor placement saved.'
      return
    }
    const result = await saveLocationPlanCalibration({
      locationId,
      mapId,
      hash,
      assetId: exterior?.model?.assetId ?? '',
      expectedRevision: revision,
      calibration: saveInput.data,
    })
    revision = result.revision
    defaults = snapshotFloor()
    message = 'Calibration saved. Refresh the Recorder session to use it.'
  } catch (error) {
    message = error instanceof Error ? error.message : 'Could not save calibration.'
  } finally {
    saving = false
  }
}
onMount(() => {
  void load()
})
$effect(() => {
  if (loading || !data || nearby) return
  loadingFootprints = true
  let current = true
  void findLocationInteriorFootprints({ locationId })
    .then(result => {
      if (!current) return
      nearby = result
      if (!selected.length) origin = result.coordinates
    })
    .catch(() => {
      if (current) message = 'Nearby footprints unavailable.'
    })
    .finally(() => {
      if (current) loadingFootprints = false
    })
  return () => {
    current = false
    loadingFootprints = false
  }
})
$effect(() => {
  if (!ready || !modelHost || !exterior?.model) return
  const el = document.createElement('model-viewer') as ModelViewerElement
  if (selectedConstituent && !scopedSlices.length) return
  const sliceQuery = new URLSearchParams()
  if (selectedConstituent && exterior.model.sourceModelId === 'assembly')
    for (const slice of scopedSlices) sliceQuery.append('slice', slice.modelId)
  el.src = exterior.model.url + (sliceQuery.size ? '?' + sliceQuery : '')
  el.alt = 'Calibration building model'
  el.setAttribute('camera-controls', '')
  el.setAttribute('disable-pan', '')
  el.setAttribute('camera-orbit', '0deg 60deg auto')
  el.style.cssText = 'width:100%;height:100%'
  const update = (): void => {
    // Use the same model-to-clip transform as the exterior, including its camera target.
    const scene = (el as unknown as Record<typeof sceneKey, ModelScene>)[sceneKey]
    const lens = scene.getCamera()
    lens.updateWorldMatrix(true, false)
    scene.target.updateWorldMatrix(true, false)
    camera = lens.projectionMatrix
      .clone()
      .multiply(lens.matrixWorldInverse)
      .multiply(scene.target.matrixWorld)
  }
  const resize = new ResizeObserver(() => {
    if (el.loaded) update()
  })
  resize.observe(el)
  el.addEventListener('load', () => {
    const dimensions = el.getDimensions()
    modelCentre = el.getBoundingBoxCenter()
    modelHeight = dimensions.y
    modelWidth = Math.max(dimensions.x, dimensions.z)
    viewer = el
    update()
  })
  el.addEventListener('camera-change', update)
  el.addEventListener('error', () => {
    message =
      'Could not display the building model. Heading and footprint alignment remain available.'
  })
  modelHost.append(el)
  return () => {
    resize.disconnect()
    camera = undefined
    viewer = undefined
    el.remove()
  }
})
const floorPlanes = $derived.by(() => {
  if (!modelHeight || !floors.length) return []
  const ordinals = [
    ...new Set(floors.map(f => Number(f.properties.level_ordinal))),
  ].sort((a, b) => a - b)
  const total = height ?? modelHeight
  const all = floors.flatMap(f =>
    f.geometry.type === 'Polygon'
      ? f.geometry.coordinates.flat()
      : f.geometry.type === 'MultiPolygon'
        ? f.geometry.coordinates.flat(2)
        : [],
  )
  const extent = Math.max(
    Math.max(...all.map(p => p[0])) - Math.min(...all.map(p => p[0])),
    Math.max(...all.map(p => p[1])) - Math.min(...all.map(p => p[1])),
  )
  const defaultMetres = footprint ? scale : modelWidth / extent
  if (!Number.isFinite(defaultMetres) || defaultMetres <= 0) return []
  return floors.flatMap(f => {
    const saved = floorRows.find(
      row => row.placement.levelId === f.properties.level_id,
    )?.placement
    const current = f === floor && scopeMode === 'floor'
    const applies = current ? coverage : saved?.coverage
    if (
      selectedConstituent &&
      !applies?.whole &&
      !applies?.members.includes(selectedConstituent)
    )
      return []
    const registration = current ? undefined : saved?.calibration.registration
    const fallback = current || scopeMode === 'default' ? null : defaults
    const centre = registration?.sourceCentre ?? fallback?.sourceCentre ?? sourceCentre
    const metres =
      registration?.metresPerPixel ??
      (fallback?.selected.length ? fallback.scale : defaultMetres)
    const heading = current
      ? rotation
      : (saved?.calibration.rotation ?? fallback?.rotation ?? rotation)
    const angle = (heading * Math.PI) / 180
    const registered =
      registration ??
      ((!saved || current) && (fallback ? fallback.selected.length : footprint)
        ? {
            origin: fallback?.origin ?? origin,
            sourceCentre: centre,
            rotation: heading,
            metresPerPixel: metres,
            offset: fallback ? [fallback.east, fallback.north] : [east, north],
            footprintId: selected[0] ?? '',
          }
        : null)
    const anchor = nearby ? hongKongGrid.inverse(nearby.coordinates) : undefined
    const originGrid = registered ? hongKongGrid.inverse(registered.origin) : undefined
    // Surveyed meshes retain HK1980 coordinates. Local meshes centre on the Location.
    const surveyed =
      originGrid &&
      Math.abs(modelCentre.x - originGrid[0]) < 10000 &&
      Math.abs(modelCentre.z + originGrid[1]) < 10000
    const base = current ? elevation : saved?.elevation

    const rings =
      f.geometry.type === 'Polygon'
        ? f.geometry.coordinates
        : f.geometry.type === 'MultiPolygon'
          ? f.geometry.coordinates.flat()
          : []
    const y =
      base ??
      (ordinals.length > 1
        ? modelCentre.y -
          modelHeight / 2 +
          (ordinals.indexOf(Number(f.properties.level_ordinal)) /
            (ordinals.length - 1)) *
            total
        : modelCentre.y)

    const plane = rings.map(ring =>
      ring.map(p => {
        if (!pixelPlan) {
          const [ge, gn] = hongKongGrid.inverse([p[0], p[1]])
          if (
            Math.abs(modelCentre.x - ge) < 10000 &&
            Math.abs(modelCentre.z + gn) < 10000
          )
            return new Vector3(ge, y, -gn)
          if (anchor)
            return new Vector3(
              modelCentre.x + ge - anchor[0],
              y,
              modelCentre.z - gn + anchor[1],
            )
        }
        if (registered && (surveyed || anchor)) {
          const [ge, gn] = hongKongGrid.inverse(planToStreet([p[0], p[1]], registered))
          if (surveyed) return new Vector3(ge, y, -gn)
          if (anchor)
            return new Vector3(
              modelCentre.x + ge - anchor[0],
              y,
              modelCentre.z - gn + anchor[1],
            )
        }
        const x = (p[0] - centre[0]) * metres
        const up = (centre[1] - p[1]) * metres
        const e = x * Math.cos(angle) - up * Math.sin(angle)
        const n = x * Math.sin(angle) + up * Math.cos(angle)
        return new Vector3(modelCentre.x + e, y, modelCentre.z - n)
      }),
    )
    const thickness = current ? storeyHeight : saved?.storeyHeight
    return thickness
      ? [
          plane,
          plane.map(ring => ring.map(p => new Vector3(p.x, p.y + thickness, p.z))),
        ]
      : [plane]
  })
})
const stack = $derived.by(() => {
  const projection = camera
  if (!projection) return []
  return floorPlanes.map(rings =>
    path(
      rings.map(ring =>
        ring.map(vertex => {
          const { x, y } = vertex.clone().applyMatrix4(projection)
          return [x, -y]
        }),
      ),
    ),
  )
})
</script>

{#snippet referenceFloor()}
  <label class="grid gap-1 text-sm"
    >Reference floor<select
      aria-label="Calibration floor"
      class="rounded border p-2"
      value={floorIndex}
      disabled={saving}
      onchange={event => switchFloor(Number(event.currentTarget.value), scopeMode)}
    >
      {#each Array.from(
        Map.groupBy(
          floors.map((f, i) => ({ f, i })),
          ({ f }) => floorCoverageName(String(f.properties.level_id)),
        ),
      ) as [group, entries]}
        <optgroup label={group}>
          {#each entries as { f, i }}
            <option value={i}>
              {String(f.properties.level_name_en ?? f.properties.level_id)}
            </option>
          {/each}
        </optgroup>
      {/each}
    </select></label
  >
{/snippet}

{#snippet headerActions()}
  <div class="ml-auto flex flex-wrap items-center gap-2">
    <button
      type="button"
      class="hover:bg-muted rounded-md px-3 py-2 text-sm disabled:opacity-50"
      onclick={load}
      disabled={loading || saving}
    >
      Reload saved settings
    </button>
    <span class="text-muted-foreground text-xs">
      {scopeMode === 'default'
        ? 'Plan default'
        : String(
            floor?.properties.level_name_en ?? floor?.properties.level_id ?? 'Floor',
          )}
    </span>
    <button
      type="button"
      class="bg-primary text-primary-foreground rounded-md px-4 py-2 text-sm font-medium disabled:opacity-50"
      disabled={!canSave}
      title={footprint
        ? 'Save orientation and footprint alignment'
        : 'Save orientation'}
      onclick={save}
    >
      Save
    </button>
  </div>
{/snippet}

{@render header(headerActions)}

<section
  aria-label="Plan and model calibration"
  class="@container flex min-h-0 flex-1 flex-col overflow-hidden"
>
  {#if message ||
    (data?.coordinateSpace === 'image-pixels' && !loading && !canSave && !saving)}
    <p
      role="status"
      class="border-border text-muted-foreground shrink-0 border-b px-4 py-2 text-sm"
    >
      {message ||
        (selected.length && !footprint
          ? 'Some selected footprints are unavailable. Remove them or reload to save.'
          : 'Check the rotation, scale, offsets and stack height before saving.')}
    </p>
  {/if}
  {#if loading}
    <div
      role="status"
      aria-label="Loading calibration"
      aria-busy="true"
      class="flex min-h-0 flex-1 gap-2 p-3"
    >
      <div class="bg-muted w-10 animate-pulse rounded @min-[52rem]:w-48"></div>
      <div class="bg-muted flex-1 animate-pulse rounded"></div>
    </div>
  {:else if !data}
    <p class="p-4 text-sm">The published plan is unavailable. Reload to try again.</p>
  {:else}
    <div class="flex min-h-0 flex-1 flex-col @min-[52rem]:flex-row">
      <aside
        aria-label="Interior building placements"
        class="border-border grid max-h-48 shrink-0 content-start gap-3 overflow-y-auto border-b p-3 @min-[52rem]:max-h-none @min-[52rem]:w-52 @min-[52rem]:border-r"
      >
        <BuildingScopeSelector
          {membershipEditor}
          {members}
          bind:value={selectedConstituent}
          disabled={saving}
        />
        <label class="grid gap-1 text-sm"
          >Save scope<select
            class="bg-panel rounded border p-2"
            disabled={saving}
            value={scopeMode}
            onchange={e =>
              switchFloor(
                floorIndex,
                e.currentTarget.value === 'default' ? 'default' : 'floor',
              )}
          >
            <option value="floor">Selected floor</option>
            {#if pixelPlan}
              <option value="default">Shared plan default</option>
            {/if}
          </select></label
        >
        {@render referenceFloor()}
        {#if scopeMode === 'floor'}
          <BuildingCoverage {members} bind:value={coverage} disabled={saving} />
          <label class="grid gap-1 text-sm"
            >Base elevation (m)<input
              class="rounded border p-2"
              type="number"
              step="any"
              bind:value={elevation}
              oninput={() => (boundaries = null)}
            ></label
          >
          <label class="grid gap-1 text-sm"
            >Storey height (m)<input
              class="rounded border p-2"
              type="number"
              min="0.01"
              step="any"
              bind:value={storeyHeight}
              oninput={() => (boundaries = null)}
            ></label
          >
          {#if boundaries}
            <p class="text-xs">
              Exterior boundaries · revision {boundaries.revision} ·
              {boundaries.baseId} → {boundaries.topId}
            </p>
          {/if}
          {#if alignment}
            <label class="grid gap-1 text-sm"
              >Exterior floor boundaries<select
                class="bg-panel rounded border p-2"
                value={boundaries?.baseId ?? ''}
                onchange={e => linkBoundaries(e.currentTarget.value)}
              >
                <option value="">Manual elevations</option>
                {#each alignment.lines.slice(0, -1) as line, i}
                  <option value={line.id}>
                    {line.designation?.name ?? line.id} · {line.elevation}–{alignment
                      .lines[i + 1].elevation}
                    m
                  </option>
                {/each}
              </select></label
            >
          {/if}
        {/if}
      </aside>
      <Tabs
        bind:value={activeTab}
        orientation="vertical"
        items={tabs}
        label="Calibration views"
        class="flex min-h-0 flex-1"
        contentClass="min-h-0 min-w-0 flex-1"
        panelClass="flex h-full min-h-0 flex-col overflow-y-auto"
      >
        {#snippet children(tab)}
          {#if tab === activeTab}
            {#if tab === 'reference'}
              {#if nearby || modelFootprints.length}
                <ExteriorFootprintPicker
                  coordinates={nearby?.coordinates ?? origin}
                  {footprints}
                  selectedFootprint=""
                  selectedFootprints={selected}
                  onselect={select}
                  class="min-h-48! flex-1"
                />
              {:else if loadingFootprints}
                <div
                  role="status"
                  aria-label="Loading nearby footprints"
                  class="bg-muted min-h-48 flex-1 animate-pulse"
                ></div>
              {:else}
                <p class="flex flex-1 items-center justify-center p-4 text-sm">
                  Footprint map unavailable.
                </p>
              {/if}
              <div
                class="border-border flex shrink-0 flex-wrap items-end gap-3 border-t p-4"
              >
                {#if footprints.features.length}
                  <select
                    aria-label="Add footprint"
                    class="rounded border p-2"
                    value=""
                    onchange={event => {
                      if (event.currentTarget.value) select(event.currentTarget.value)
                      event.currentTarget.value = ''
                    }}
                  >
                    <option value="" disabled>Add footprint</option>
                    {#each footprints.features.filter(
                      f => !selected.includes(f.properties.csuid),
                    ) as f}
                      <option value={f.properties.csuid}>
                        {f.properties.name || f.properties.nameZh || f.properties.csuid}
                      </option>
                    {/each}
                  </select>
                {/if}
                <fieldset
                  class="flex flex-wrap gap-2"
                  aria-label="Selected building footprints"
                >
                  {#each selected as id}
                    <button
                      type="button"
                      class="rounded border px-2 py-1 text-sm"
                      onclick={() => select(id)}
                      aria-label={`Remove footprint ${id}`}
                    >
                      {footprints.features.find(f => f.properties.csuid === id)
                        ?.properties.name || id}
                      ×
                    </button>
                  {/each}
                </fieldset>
                {#if modelFootprintIds.length && !usingModelFootprints}
                  <button
                    type="button"
                    class="hover:bg-muted rounded border px-3 py-2 text-sm"
                    onclick={fitModel}
                  >
                    Use model footprints
                  </button>
                {/if}
                <button
                  type="button"
                  class="hover:bg-muted rounded border px-3 py-2 text-sm disabled:opacity-50"
                  disabled={!suggestion}
                  onclick={fit}
                >
                  Fit plan to footprint
                </button>
              </div>
            {:else if tab === 'alignment'}
              <svg
                role="img"
                aria-label="North-up floor plan and footprint overlay"
                {viewBox}
                class="bg-muted min-h-48 w-full flex-1"
              >
                <path
                  d={path(reference)}
                  fill="#0ea5e933"
                  stroke="#0284c7"
                  stroke-width="2"
                  vector-effect="non-scaling-stroke"
                  fill-rule="evenodd"
                />
                <path
                  d={path(projected)}
                  fill="#ec489933"
                  stroke="#db2777"
                  stroke-width="2"
                  vector-effect="non-scaling-stroke"
                  fill-rule="evenodd"
                />
              </svg>
              <div
                class="border-border text-muted-foreground flex shrink-0 flex-wrap gap-x-4 gap-y-1 border-t px-4 py-3 text-xs"
              >
                <span>↑ North</span>
                <span class="flex items-center gap-1.5">
                  <span
                    class="size-2 rounded-full bg-[#0284c7]"
                    aria-hidden="true"
                  ></span>
                  Government footprint
                </span>
                <span class="flex items-center gap-1.5">
                  <span
                    class="size-2 rounded-full bg-[#db2777]"
                    aria-hidden="true"
                  ></span>
                  Floor plan
                </span>
              </div>

              <div class="flex shrink-0 flex-wrap items-end gap-3 px-4 pb-3">
                <button
                  type="button"
                  class="hover:bg-muted rounded border px-3 py-2 text-sm disabled:opacity-50"
                  disabled={!suggestion}
                  onclick={fit}
                >
                  Fit plan to footprint
                </button>
                {#if usingModelFootprints}
                  <p class="text-muted-foreground self-center text-xs">
                    Using the exterior model’s linked outlines.
                  </p>
                {/if}
              </div>
              <div class="shrink-0 px-4 pb-4">
                <details class="border-t pt-3">
                  <summary class="cursor-pointer text-sm font-medium">
                    Manual adjustments
                  </summary>
                  <div class="mt-3 grid gap-3">
                    <label class="grid gap-1 text-sm"
                      >North clockwise from plan top (°)<input
                        aria-label="North rotation"
                        type="number"
                        min="0"
                        max="360"
                        step="0.1"
                        bind:value={rotation}
                        class="rounded border p-2"
                      ></label
                    >
                    <input
                      aria-label="Rotate plan"
                      type="range"
                      min="0"
                      max="360"
                      step="0.1"
                      bind:value={rotation}
                    >
                    {#if footprint}
                      <div class="grid gap-2 min-[28rem]:grid-cols-3">
                        <label class="grid gap-1 text-sm"
                          >Scale (m/pixel)<input
                            type="number"
                            min="0.000001"
                            step="0.0001"
                            bind:value={scale}
                            class="min-w-0 rounded border p-2"
                          ></label
                        >
                        <label class="grid gap-1 text-sm"
                          >East offset (m)<input
                            type="number"
                            step="0.1"
                            bind:value={east}
                            class="min-w-0 rounded border p-2"
                          ></label
                        >
                        <label class="grid gap-1 text-sm"
                          >North offset (m)<input
                            type="number"
                            step="0.1"
                            bind:value={north}
                            class="min-w-0 rounded border p-2"
                          ></label
                        >
                      </div>
                    {/if}
                  </div>
                </details>
              </div>
            {:else if exterior?.model && (!selectedConstituent || scopedSlices.length)}
              <div class="bg-muted relative min-h-48 flex-1 overflow-hidden">
                <div
                  bind:this={modelHost}
                  class="absolute inset-0"
                  style:opacity={1 - blend}
                ></div>
                {#if !viewer}
                  <div
                    role="status"
                    aria-label="Loading model"
                    class="bg-muted absolute inset-0 animate-pulse"
                  ></div>
                {/if}
                <svg
                  role="img"
                  aria-label="Calibrated floor stack"
                  viewBox="-1 -1 2 2"
                  preserveAspectRatio="none"
                  class="pointer-events-none absolute inset-0 h-full w-full"
                  style:opacity={blend}
                >
                  {#each stack as d}
                    <path
                      {d}
                      fill="#ec489933"
                      stroke="#db2777"
                      stroke-width="1.5"
                      vector-effect="non-scaling-stroke"
                      fill-rule="evenodd"
                    />
                  {/each}
                </svg>
              </div>
              <div
                class="border-border grid shrink-0 gap-4 border-t p-4 sm:grid-cols-2"
              >
                <div class="grid gap-2">
                  <label class="grid gap-1 text-sm"
                    >Preview blend<input
                      aria-label="Building and floor stack blend"
                      type="range"
                      min="0"
                      max="1"
                      step="0.01"
                      bind:value={blend}
                    ></label
                  >
                  <div class="text-muted-foreground -mt-2 flex justify-between text-xs">
                    <span>Model</span>
                    <span>Floor stack</span>
                  </div>
                </div>
                <label class="grid gap-1 text-sm"
                  >Stack height override (m)<input
                    aria-label="Stack height"
                    type="number"
                    min="0.1"
                    max="1000"
                    step="0.1"
                    bind:value={height}
                    placeholder={modelHeight ? modelHeight.toFixed(2) : undefined}
                    class="rounded border p-2"
                  ></label
                >
                <p class="text-muted-foreground text-xs">
                  Drag to orbit. The preview spaces floors evenly and uses the model
                  height unless you enter an override.
                </p>
              </div>
            {:else}
              <p class="flex flex-1 items-center justify-center p-4 text-sm">
                No exterior model is linked to the selected building.
              </p>
            {/if}
          {/if}
        {/snippet}
      </Tabs>
    </div>
  {/if}
</section>
