<script lang="ts">
// SVELTE
import { onMount } from 'svelte'
// API
import { getBuildingInteriorPreview } from '#lib/api/locationInterior.remote.js'
import { getLocationExterior } from '#lib/api/locationExterior.remote.js'
import { findLocationInteriorFootprints } from '#lib/api/locationInteriorFootprint.remote.js'
import {
  getLocationPlanCalibration,
  saveLocationPlanCalibration,
} from '#lib/api/locationPlanCalibration.remote.js'
// DOMAIN
import { bounds, type IndoorData } from '#lib/indoor/model.js'
import {
  combinePlanFootprints,
  planRegistration,
  planToStreet,
  type PlanRegistration,
} from '#lib/indoor/planCalibration.js'
import { planCalibrationSchema } from '#lib/indoor/planCalibrationSchema.js'
import orientations from '#lib/indoor/planOrientations.json'
// COMPONENTS
import ExteriorFootprintPicker from './ExteriorFootprintPicker.svelte'
// TYPES
import type { ModelViewerElement } from '@google/model-viewer'
import type { Polygon, MultiPolygon } from 'geojson'

let { locationId, mapId, hash }: { locationId: string; mapId: string; hash: string } =
  $props()
let data = $state<IndoorData | null>(null)
let exterior = $state<Awaited<ReturnType<typeof getLocationExterior>> | null>(null)
let nearby = $state<Awaited<ReturnType<typeof findLocationInteriorFootprints>> | null>(
  null,
)
let loading = $state(true)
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
let verified = $state(false)
let headingReviewed = $state(false)
let height = $state<number | undefined>()
let floorIndex = $state(0)
let blend = $state(0)
let modelHost = $state<HTMLDivElement>()
let ready = $state(false)
let modelViewportWidth = $state(320)
let modelViewportHeight = $state(320)
let viewer = $state.raw<ModelViewerElement>()
let modelHeight = $state(0)
let modelWidth = $state(0)
let camera = $state({ theta: 0, phi: Math.PI / 3, span: 50 })
const floors = $derived(data?.level_polygon.features ?? [])
const floor = $derived(floors[floorIndex])
const footprint = $derived.by(() => {
  if (retainedFootprint) return retainedFootprint
  const features = selected.map(id =>
    nearby?.footprints.features.find(f => f.properties.csuid === id),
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
    ring.map(p => local(planToStreet([p[0], p[1]], registration))),
  ),
)
const reference = $derived(footprintRings.map(ring => ring.map(local)))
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
/** Toggle a reference without treating a visual proposal as verified. @param id Government footprint identity. @returns Nothing. */
function select(id: string): void {
  selected = selected.includes(id)
    ? selected.filter(value => value !== id)
    : [...selected, id]
  retainedFootprint = null
  verified = false
}
/** Centre and scale a proposal; rotation and verification remain a human review. @returns Nothing. */
function fit(): void {
  if (!floor || !footprint) return
  const b = bounds(floor)
  sourceCentre = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]
  const points = reference.flat(),
    xs = points.map(p => p[0]),
    ys = points.map(p => p[1])
  east = (Math.min(...xs) + Math.max(...xs)) / 2
  north = -(Math.min(...ys) + Math.max(...ys)) / 2
  scale =
    Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) /
    Math.max(b[2] - b[0], b[3] - b[1])
  verified = false
}
/** Reload exact source identities and the most recent review. @returns Completion. */
async function load(): Promise<void> {
  loading = true
  message = ''
  try {
    const modelQuery = getLocationExterior({ locationId })
    await modelQuery.refresh()
    const [plan, model] = await Promise.all([
      getBuildingInteriorPreview({ locationId, hash }),
      modelQuery,
    ])
    data = plan
    exterior = model
    const calibrationQuery = getLocationPlanCalibration({
      locationId,
      mapId,
      hash,
      assetId: model.model?.assetId ?? '',
    })
    await calibrationQuery.refresh()
    const saved = await calibrationQuery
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
    headingReviewed = Boolean(saved)
    verified = Boolean(saved?.calibration.registration)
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
    try {
      nearby = await findLocationInteriorFootprints({ locationId })
      if (!initial) origin = nearby.coordinates
    } catch {
      message = 'Nearby footprints unavailable. You can still review and save heading.'
    }
    await import('@google/model-viewer')
    ready = true
  } catch (error) {
    message = error instanceof Error ? error.message : 'Could not load calibration.'
  } finally {
    loading = false
  }
}
/** Persist only explicitly reviewed heading and optional geographic calibration. @returns Completion. */
async function save(): Promise<void> {
  saving = true
  message = ''
  try {
    const result = await saveLocationPlanCalibration({
      locationId,
      mapId,
      hash,
      assetId: exterior?.model?.assetId ?? '',
      expectedRevision: revision,
      calibration: planCalibrationSchema.parse({
        rotation,
        heightMetres: height ?? null,
        registration:
          verified && footprint
            ? {
                ...registration,
                origin,
                sourceCentre,
                offset: [east, north],
                footprint,
              }
            : null,
      }),
    })
    revision = result.revision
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
  if (!ready || !modelHost || !exterior?.model) return
  const el = document.createElement('model-viewer') as ModelViewerElement
  el.src = exterior.model.url
  el.alt = 'Calibration building model'
  el.setAttribute('camera-controls', '')
  el.setAttribute('disable-pan', '')
  el.setAttribute('camera-orbit', '0deg 60deg auto')
  el.style.cssText = 'width:100%;height:100%'
  const update = (): void => {
    const orbit = el.getCameraOrbit()
    camera = {
      theta: orbit.theta,
      phi: orbit.phi,
      span: 2 * orbit.radius * Math.tan((el.getFieldOfView() * Math.PI) / 360),
    }
  }
  el.addEventListener('load', () => {
    const dimensions = el.getDimensions()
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
    viewer = undefined
    el.remove()
  }
})
const stack = $derived.by(() => {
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
  const metres = selected ? scale : modelWidth / extent
  const angle = (rotation * Math.PI) / 180
  return floors.map(f => {
    const rings =
      f.geometry.type === 'Polygon'
        ? f.geometry.coordinates
        : f.geometry.type === 'MultiPolygon'
          ? f.geometry.coordinates.flat()
          : []
    const elevation =
      ordinals.length > 1
        ? (ordinals.indexOf(Number(f.properties.level_ordinal)) /
            (ordinals.length - 1)) *
            total -
          total / 2
        : 0
    return path(
      rings.map(ring =>
        ring.map(p => {
          const x = (p[0] - sourceCentre[0]) * metres,
            y = (sourceCentre[1] - p[1]) * metres
          const e = x * Math.cos(angle) - y * Math.sin(angle),
            n = x * Math.sin(angle) + y * Math.cos(angle)
          return [
            e * Math.cos(camera.theta) + n * Math.sin(camera.theta),
            (e * Math.sin(camera.theta) - n * Math.cos(camera.theta)) *
              Math.cos(camera.phi) -
              elevation * Math.sin(camera.phi),
          ]
        }),
      ),
    )
  })
})
</script>

<section
  aria-label="Plan and model calibration"
  class="grid max-h-[75vh] shrink-0 gap-4 overflow-y-auto border-b p-4"
>
  <div class="flex items-center justify-between gap-4">
    <div>
      <h3 class="font-semibold">Plan ↔ building calibration</h3>
      <p class="text-muted-foreground text-sm">
        Review the published drawing against north, the building footprint and the 3D
        model. Existing capture coordinates stay unchanged.
      </p>
    </div>
    <button
      type="button"
      class="rounded border px-3 py-2 text-sm"
      onclick={load}
      disabled={loading || saving}
    >
      Reload calibration
    </button>
  </div>
  {#if message}
    <p role="status" class="text-sm">{message}</p>
  {/if}
  {#if loading}
    <div
      role="status"
      aria-label="Loading calibration"
      aria-busy="true"
      class="grid grid-cols-2 gap-4"
    >
      <div class="bg-muted h-80 animate-pulse rounded"></div>
      <div class="bg-muted h-80 animate-pulse rounded"></div>
    </div>
  {:else if !data}
    <p>The published plan is unavailable. Reload to try again.</p>
  {:else if data.coordinateSpace !== 'image-pixels'}
    <p>This drawing already uses geographic coordinates.</p>
  {:else}
    <div class="grid gap-4 xl:grid-cols-2">
      <div class="grid content-start gap-3">
        <label class="grid gap-1 text-sm"
          >Reference floor<select
            aria-label="Calibration floor"
            class="rounded border p-2"
            bind:value={floorIndex}
          >
            {#each floors as f, i}
              <option value={i}>
                {String(f.properties.level_name_en ?? f.properties.level_id)}
              </option>
            {/each}
          </select></label
        >
        {#if nearby}
          <div class="h-64 overflow-hidden rounded border">
            <ExteriorFootprintPicker
              coordinates={nearby.coordinates}
              footprints={nearby.footprints}
              selectedFootprint=""
              selectedFootprints={selected}
              onselect={select}
            />
          </div>
          <label class="grid gap-1 text-sm"
            >Add building footprint<select
              class="rounded border p-2"
              value=""
              onchange={event => {
                if (event.currentTarget.value) select(event.currentTarget.value)
                event.currentTarget.value = ''
              }}
            >
              <option value="">Choose a reference footprint</option>
              {#each nearby.footprints.features.filter(
                f => !selected.includes(f.properties.csuid),
              ) as f}
                <option value={f.properties.csuid}>
                  {f.properties.name || f.properties.nameZh || f.properties.csuid}
                </option>
              {/each}
            </select></label
          >
          <p class="text-muted-foreground text-xs">
            Click footprints on the map to add or remove them.
          </p>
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
              {nearby?.footprints.features.find(f => f.properties.csuid === id)
                ?.properties.name || id}
              ×
            </button>
          {/each}
        </fieldset>
        <svg
          role="img"
          aria-label="North-up floor plan and footprint overlay"
          {viewBox}
          class="bg-muted h-80 w-full rounded border"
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
        <p class="text-muted-foreground text-xs">
          North ↑ · Blue: government footprint · Pink: floor plan
        </p>
      </div>
      <div class="grid content-start gap-3">
        <label class="grid gap-1 text-sm"
          >North clockwise from page top (degrees)<input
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
        <div class="grid grid-cols-3 gap-2">
          <label class="grid gap-1 text-sm"
            >Metres / pixel<input
              type="number"
              min="0.000001"
              step="0.001"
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
        <button
          type="button"
          class="rounded border px-3 py-2 text-sm"
          disabled={!footprint}
          onclick={fit}
        >
          Suggest scale and centre
        </button>
        {#if exterior?.model}
          <div
            bind:clientWidth={modelViewportWidth}
            bind:clientHeight={modelViewportHeight}
            class="relative h-80 overflow-hidden rounded border"
          >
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
              viewBox={`${(-camera.span * modelViewportWidth) / modelViewportHeight / 2} ${-camera.span / 2} ${(camera.span * modelViewportWidth) / modelViewportHeight} ${camera.span}`}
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
          <label class="grid gap-1 text-sm"
            >Building ↔ floor stack<input
              aria-label="Building and floor stack blend"
              type="range"
              min="0"
              max="1"
              step="0.01"
              bind:value={blend}
            ></label
          >
          <label class="grid gap-1 text-sm"
            >Stack height (metres, blank uses model height)<input
              aria-label="Stack height"
              type="number"
              min="0.1"
              max="1000"
              step="0.1"
              bind:value={height}
              placeholder={modelHeight ? modelHeight.toFixed(2) : ''}
              class="rounded border p-2"
            ></label
          >
          <p class="text-muted-foreground text-xs">
            Drag the model to compare headings. Stack preview uses uniform floor
            spacing; it does not establish individual storey heights.
          </p>
        {/if}
        <label class="flex items-center gap-2 text-sm"
          ><input type="checkbox" bind:checked={headingReviewed}>I have reviewed the
          north orientation</label
        >
        <label class="flex items-center gap-2 text-sm"
          ><input
            type="checkbox"
            bind:checked={verified}
            disabled={!footprint || !selected.length}
          >Position and scale verified against the selected footprints</label
        >
        <button
          type="button"
          class="bg-primary text-primary-foreground rounded px-3 py-2 text-sm disabled:opacity-50"
          disabled={!headingReviewed || saving}
          onclick={save}
        >
          Save calibration
        </button>
        <p class="text-muted-foreground text-xs">
          {revision
            ? `Saved revision ${revision}.`
            : 'No admin calibration saved for this plan and model.'}
          Heading-only saves do not claim a verified position or scale.
        </p>
      </div>
    </div>
  {/if}
</section>
