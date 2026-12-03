<script lang="ts">
import type { Snippet } from 'svelte'
import { buildingPartTranslation } from '#lib/indoor/buildingPartVocabulary.js'
// SVELTE
import { page } from '$app/state'
import { onMount, onDestroy } from 'svelte'
// API
import {
  getBuildingPlacements,
  getConstituentFloors,
} from '#lib/api/buildingPlacement.remote.js'
import {
  getLocationInterior,
  createLocationInteriorPart,
  saveLocationInterior,
} from '#lib/api/locationInterior.remote.js'
// DOMAIN
import {
  floorplanCategories,
  floorplanExtractionSchema,
  floorplanBundle,
  floorplanUnclassified,
  type FloorplanExtraction,
} from '#lib/indoor/floorplans/extraction.js'
import {
  auditFloor,
  alignFloorAnchors,
  editOutline,
  drawnUnit,
  mergeUnits,
  splitUnit,
} from '#lib/indoor/floorplans/review.js'
import { StationState } from '#lib/indoor/station.svelte.js'
// COMPONENTS
import StationIndexes from '#lib/bits/patterns/station/StationIndexes.svelte'
import StationScene from '#lib/bits/patterns/station/StationScene.svelte'
import StationCameraControls from '#lib/bits/patterns/station/StationCameraControls.svelte'
import InteriorPlanComparison from './InteriorPlanComparison.svelte'
import LocationPlanCalibration from './LocationPlanCalibration.svelte'
import BuildingScopeSelector from './BuildingScopeSelector.svelte'
import InteriorFootprintPicker from './InteriorFootprintPicker.svelte'
import { Button } from '#lib/bits/core/index.js'
// ICONS
import LayersIcon from 'virtual:icons/lucide/layers'

let {
  locationId,
  isEditing,
  membershipEditor,
  members = [],
  organisationId = null,
  selectedConstituent = $bindable(''),
}: {
  locationId: string
  isEditing: boolean
  membershipEditor?: import('svelte').Snippet
  members?: import('#lib/locations/physicalBuilding.js').PhysicalBuildingMember[]
  organisationId?: string | null
  selectedConstituent?: string
} = $props()
let current = $state<Awaited<ReturnType<typeof getLocationInterior>> | null>(null)
let extraction = $state<FloorplanExtraction | null>(null)
let jobId = $state('')
let selectedPages = $state('')
let choosingFootprint = $state(false)
let partOrganisationId = $state('')
let creatingPart = $state(false)
let pages = $state<string[]>([])
let cleanedPages = $state<string[]>([])
let interiorView = $state<'map' | 'compare' | 'calibration'>('map')
let blend = $state(2)
const blendStops = ['Original', 'Cleaned', 'AI polygons']
const blendStopsId = $props.id()
const blendLabel = $derived(
  Number.isInteger(blend)
    ? blendStops[blend]
    : blendStops[Math.floor(blend)] + ' to ' + blendStops[Math.ceil(blend)],
)
let floorIndex = $state(0)
let unitIndex = $state(-1)
let drawing = $state(false)
let outlineTarget = $state<'space' | 'boundary' | 'floor-hole' | 'unit-hole'>('space')
let anchors = $state([
  [0, 0, 0, 0],
  [100, 0, 100, 0],
])
let vertexX = $state(0)
let vertexY = $state(0)
let vertices = $state<[number, number][]>([])
let mergeTarget = $state('')
let cutAxis = $state<'x' | 'y'>('x')
let cutCoordinate = $state(0)
let newFloorLabel = $state('')
let previewing = $state(false)
let failedJob = $state(false)
let replacementConfirmed = $state(false)
let draggedVertex = $state<number | null>(null)
let busy = $state(true)
let message = $state('')
let reviewed = $state(false)
let scene = $state<StationState | null>(null)
let timer: ReturnType<typeof setTimeout> | undefined
let disposed = false
let pollFailures = 0
const floor = $derived(extraction?.floors[floorIndex])
const residual = $derived.by(() => {
  if (!floor) return []
  try {
    return floorplanUnclassified(floor)
  } catch {
    return []
  }
})
const audit = $derived.by(() => {
  if (!floor || draggedVertex !== null || drawing) return null
  try {
    return auditFloor(floor)
  } catch {
    return { coverage: 0, issues: ['Repair the invalid polygon before saving.'] }
  }
})
const unit = $derived(floor?.units[unitIndex])
const reviewFloors = $derived(
  (previewing ? extraction : current?.review?.extraction)?.floors ?? [],
)
const viewingFloor = $derived(reviewFloors.find(f => f.id === scene?.floor))
const evidence = $derived(previewing ? { jobId, pages, cleanedPages } : current?.review)
const comparisonFloorIds = $derived(
  reviewFloors
    .filter(floor => evidence?.cleanedPages[floor.page - 1])
    .map(floor => floor.id),
)
const parentFloors = $derived(getConstituentFloors({ locationId, organisationId }))
const reviewedPlacements = $derived(
  selectedConstituent ? getBuildingPlacements({ locationId, organisationId }) : null,
)
const constituentFloorIds = $derived(
  selectedConstituent
    ? (reviewedPlacements?.current ?? []).flatMap(({ placement: p }) =>
        !previewing &&
        current &&
        p.kind === 'floor' &&
        p.mapId === current?.map?.id &&
        p.hash ===
          (current.canEdit
            ? (current.map?.draftHash ?? current.map?.publishedHash)
            : current.map?.publishedHash) &&
        (p.coverage.whole || p.coverage.members.includes(selectedConstituent))
          ? [p.levelId]
          : [],
      )
    : undefined,
)
const selectableFloorIds = $derived(
  interiorView === 'compare'
    ? comparisonFloorIds.filter(
        id => !constituentFloorIds || constituentFloorIds.includes(id),
      )
    : constituentFloorIds,
)
$effect(() => {
  const ids = selectableFloorIds
  if (interiorView === 'calibration' || !scene || !ids?.length) return
  if (scene.exploded || !ids.includes(scene.floor))
    scene.selectLevel(ids.includes(scene.floor) ? scene.floor : ids[0])
})
const cleanedPage = $derived(
  viewingFloor && evidence?.cleanedPages[viewingFloor.page - 1],
)
const calibrationHash = $derived(
  current?.canEdit ? current.map?.publishedHash : undefined,
)
const showingCalibration = $derived(
  interiorView === 'calibration' && !isEditing && Boolean(calibrationHash),
)
const base = $derived(
  '/api/locations/' + encodeURIComponent(locationId) + '/interior/jobs',
)

/** Load the existing standard indoor bundle. @returns Completion. */
async function refresh(): Promise<void> {
  const query = getLocationInterior({ locationId })
  await query.refresh()
  current = await query
  partOrganisationId ||=
    current.ownerOrganisationId ?? current.organisations?.[0]?.id ?? ''
  if (current.bundle) {
    const next = new StationState(() => null, false)
    next.loadDraft(current.bundle.data)
    next.floor = String(
      current.bundle.data.level_polygon.features[0]?.properties.level_id ?? '',
    )
    const requestedFloor = page.url.searchParams.get('floor')
    if (
      requestedFloor &&
      current.bundle.data.level_polygon.features.some(
        f => String(f.properties.level_id) === requestedFloor,
      )
    )
      next.floor = requestedFloor
    next.bearing = 0
    next.exploded = false
    interiorView = current.map?.publishedHash || !current.review ? 'map' : 'compare'
    scene = next
  }
}
$effect(() => {
  if (isEditing && !extraction && !busy && current?.review) {
    extraction = structuredClone($state.snapshot(current.review.extraction))
    pages = current.review.pages
    cleanedPages = current.review.cleanedPages
    jobId = current.review.jobId
    reviewed = false
  }
})
/** Load the map and recover any pending extraction for its editor.
 * @returns Completion once the map or its retry state is ready.
 */
async function loadInterior(): Promise<void> {
  busy = true
  message = ''
  try {
    await refresh()
    // Only editors can recover private extraction jobs.
    if (current?.canEdit) {
      const active = await fetch(base)
      const result = active.ok ? await active.json() : null
      if (result?.id && result.id !== current.review?.jobId) {
        jobId = result.id
        await poll()
        return
      }
    }
    busy = false
  } catch (error) {
    message = current ? String(error) : 'The building interior could not be loaded.'
    busy = false
  }
}
onMount(() => void loadInterior())
onDestroy(() => {
  disposed = true
  clearTimeout(timer)
})
/** Poll the private extraction job, retaining its original source pages. @returns Completion. */
async function poll(): Promise<void> {
  try {
    const response = await fetch(base + '/' + jobId)
    if (disposed) return
    // Keep the retained job alive across temporary proxy, rate-limit or database outages.
    if ([429, 502, 503, 504].includes(response.status) && pollFailures < 5) {
      pollFailures += 1
      timer = setTimeout(() => void poll(), Math.min(30000, 3000 * 2 ** pollFailures))
      return
    }
    if (!response.ok) throw new Error(await response.text())
    pollFailures = 0
    const result = await response.json()
    if (disposed) return
    if (result.status === 'needs-review') {
      extraction = floorplanExtractionSchema.parse(result.extraction)
      pages = result.pages
      cleanedPages = result.cleanedPages ?? []
      busy = false
    } else if (result.status === 'failed') {
      failedJob = true
      throw new Error('Floor-plan extraction failed. Retry the retained source.')
    } else timer = setTimeout(() => void poll(), 3000)
  } catch (error) {
    message = String(error)
    busy = false
  }
}
/** Upload one bounded image or PDF for a review-only pass. @param file Original source. @returns Completion. */
async function upload(file?: File): Promise<void> {
  if (!file || busy) return
  if (file.size > 30 * 1024 * 1024) {
    message = 'Use a file smaller than 30 MiB.'
    return
  }
  busy = true
  message = ''
  failedJob = false
  reviewed = false
  try {
    const response = await fetch(base, {
      method: 'POST',
      body: file,
      headers: { 'X-Floorplan-Pages': selectedPages.replace(/\s/g, '') },
    })
    if (!response.ok) throw new Error(await response.text())
    jobId = (await response.json()).id
    extraction = null
    floorIndex = 0
    unitIndex = -1
    await poll()
  } catch (error) {
    message = String(error)
    busy = false
  }
}
/** Open a retained map outline in the same review workspace as uploaded plans.
 * @param id Prepared footprint job ID. @returns Completion.
 */
async function reviewFootprint(id: string): Promise<void> {
  jobId = id
  extraction = null
  floorIndex = 0
  unitIndex = -1
  drawing = false
  vertices = []
  previewing = false
  failedJob = false
  reviewed = false
  message = ''
  choosingFootprint = false
  busy = true
  await poll()
}
/** Add a source-page vertex while tracing a missing space. @param event Source SVG click. @returns Nothing. */
function addVertex(event: MouseEvent): void {
  if (!drawing || !floor) return
  const matrix = (event.currentTarget as SVGSVGElement).getScreenCTM()?.inverse()
  if (!matrix) return
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix)
  vertices.push([
    Math.max(0, Math.min(floor.width, point.x)),
    Math.max(0, Math.min(floor.height, point.y)),
  ])
}
/** Apply a review edit and invalidate the previous acknowledgement. @param action Geometry operation. @returns Nothing. */
function edit(action: () => void): void {
  try {
    action()
    reviewed = false
    message = ''
  } catch (error) {
    message = String(error)
  }
}
/** Preview reviewed geometry with its explicit floor transforms in the shared viewer. @returns Nothing. */
function preview(): void {
  const reviewedPlan = extraction
  if (!reviewedPlan) return
  edit(() => {
    const next = new StationState(() => null, false)
    next.loadDraft(floorplanBundle(reviewedPlan).data)
    next.floor = floor?.id ?? reviewedPlan.floors[0].id
    next.exploded = false
    blend = 2
    interiorView = 'compare'
    scene = next
    previewing = true
  })
}
/** Duplicate a template only for an explicitly named physical floor. @returns Nothing. */
function assignFloor(): void {
  if (!floor || !extraction || !newFloorLabel.trim()) return
  edit(() => {
    const copy = structuredClone($state.snapshot(floor))
    copy.sourceFloorId = floor.sourceFloorId ?? floor.id
    copy.id = 'floor-' + crypto.randomUUID()
    delete copy.locationId
    for (const part of copy.units) delete part.locationId
    copy.label = newFloorLabel.trim()
    extraction!.floors.push(copy)
    floorIndex = extraction!.floors.length - 1
    newFloorLabel = ''
    unitIndex = -1
  })
}
/** Move a reviewed polygon vertex in source-page coordinates. @param event Pointer on the source SVG. @returns Nothing. */
function moveVertex(event: PointerEvent): void {
  if (draggedVertex === null || !floor || !unit) return
  const svg = event.currentTarget as SVGSVGElement
  const matrix = svg.getScreenCTM()?.inverse()
  if (!matrix) return
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix)
  const coordinate: [number, number] = [
    Math.max(0, Math.min(floor.width, point.x)),
    Math.max(0, Math.min(floor.height, point.y)),
  ]
  unit.polygon[draggedVertex] = coordinate
  if (draggedVertex === 0) unit.polygon[unit.polygon.length - 1] = [...coordinate]
  reviewed = false
}
/** Create an explicitly named canonical Floor or Unit, retaining the association in this draft.
 * @param kind Floor or Unit. @returns Completion.
 */
async function createPart(kind: 'floor' | 'unit'): Promise<void> {
  if (!floor || creatingPart || (kind === 'unit' && (!unit || !floor.locationId)))
    return
  creatingPart = true
  try {
    const result = await createLocationInteriorPart({
      locationId,
      organisationId: partOrganisationId,
      label: kind === 'floor' ? floor.label : unit!.label,
      floorId: kind === 'unit' ? floor.locationId : undefined,
    })
    if (kind === 'floor') floor.locationId = result.locationId
    else unit!.locationId = result.locationId
    reviewed = false
    await refresh()
  } catch (error) {
    message = String(error)
  } finally {
    creatingPart = false
  }
}
/** Save only explicitly reviewed geometry to the unpublished indoor draft. @returns Completion. */
async function save(): Promise<void> {
  if (!extraction || !reviewed) return
  busy = true
  try {
    await saveLocationInterior({
      locationId,
      jobId,
      extraction,
      reviewed: true,
      expectedVersion: current?.map?.draftVersion ?? 0,
    })
    await refresh()
    extraction = null
    message = 'Interior draft saved. It is ready to reopen or review for publication.'
  } catch (error) {
    message = String(error)
  } finally {
    busy = false
  }
}
</script>

{#snippet comparisonControls(station: StationState)}
  <fieldset aria-label="Floor plan layers" class="mb-4 w-full max-w-72">
    <input
      aria-label="Floor plan blend"
      aria-valuetext={blendLabel}
      type="range"
      min="0"
      max="2"
      step="0.01"
      list={blendStopsId}
      bind:value={blend}
      class="accent-primary block w-full cursor-pointer"
    >
    <datalist id={blendStopsId}>
      <option value="0"></option>
      <option value="1"></option>
      <option value="2"></option>
    </datalist>
    <div class="flex justify-between gap-2">
      {#each blendStops as label, i (label)}
        <button
          type="button"
          aria-pressed={blend === i}
          onclick={() => (blend = i)}
          class="text-muted-foreground aria-pressed:text-foreground py-1 text-xs aria-pressed:font-semibold"
        >
          {label}
        </button>
      {/each}
    </div>
  </fieldset>
  <StationCameraControls {station} comparison />
{/snippet}

{#snippet viewerBuildingSelector()}
  <div class="mb-3 grid gap-1">
    <BuildingScopeSelector
      {members}
      {membershipEditor}
      bind:value={selectedConstituent}
    />
  </div>
{/snippet}

{#snippet interiorHeader(actions?: Snippet)}
  {#if scene?.data && (!isEditing || previewing)}
    <nav
      aria-label="Interior views"
      class="border-border flex flex-wrap items-center gap-2 border-b p-3"
    >
      <button
        type="button"
        class="hover:bg-muted aria-pressed:bg-muted rounded-md px-3 py-2 text-sm"
        aria-pressed={interiorView === 'map'}
        onclick={() => (interiorView = 'map')}
      >
        Indoor Map
      </button>
      {#if comparisonFloorIds.length}
        <button
          type="button"
          class="hover:bg-muted aria-pressed:bg-muted rounded-md px-3 py-2 text-sm"
          aria-pressed={interiorView === 'compare'}
          onclick={() => {
            if (interiorView !== 'compare') blend = 2
            interiorView = 'compare'
          }}
        >
          Compare Plans
        </button>
      {/if}
      {#if calibrationHash && !isEditing}
        <button
          type="button"
          class="hover:bg-muted aria-pressed:bg-muted rounded-md px-3 py-2 text-sm"
          aria-pressed={interiorView === 'calibration'}
          onclick={() => (interiorView = 'calibration')}
        >
          Calibrate Plan and Model
        </button>
      {/if}
      {#if previewing}
        <Button text="Back to review" onClick={() => (previewing = false)} />
      {/if}
      {@render actions?.()}
    </nav>
  {/if}
{/snippet}

<div class="bg-panel text-foreground flex min-h-0 flex-1 flex-col">
  {#if !showingCalibration && parentFloors.current?.length}
    <nav
      aria-label="Floors in physical buildings"
      class="flex flex-wrap items-center gap-3 border-b p-3 text-sm"
    >
      <strong>Floors in physical buildings</strong>
      {#each parentFloors.current as floor}
        <a
          class="underline"
          href={'/admin/locations/' +
            encodeURIComponent(floor.parentId) +
            '?' +
            new URLSearchParams({
              constituent: locationId,
              floor: floor.levelId,
              ...(organisationId ? { organisation: organisationId } : {}),
            }) +
            '#interior'}
          >{floor.label}</a
        >
      {/each}
    </nav>
  {/if}
  {#if !showingCalibration}
    {@render interiorHeader()}
  {/if}
  {#if message && !showingCalibration}
    <p role="alert" class="text-error px-5 py-3 text-sm">{message}</p>
    {#if failedJob}
      <Button
        text="Retry extraction"
        disabled={busy}
        onClick={async () => {
          busy = true
          try {
            const response = await fetch(base + '/' + jobId, { method: 'POST' })
            if (!response.ok) throw new Error('Could not retry extraction.')
            failedJob = false
            message = ''
            await poll()
          } catch (error) {
            message = String(error)
            busy = false
          }
        }}
      />
    {/if}
  {/if}
  {#if isEditing && current?.canEdit}
    <div class="border-border flex flex-wrap items-center gap-4 border-b p-4">
      {#if current.map}
        <a class="text-sm underline" href={'/admin/premises-maps?map=' + current.map.id}
          >Map review and publication</a
        >
      {/if}
      <label class="text-sm font-medium"
        >Upload floor plans
        <input
          type="file"
          accept="application/pdf,image/png,image/jpeg"
          disabled={busy ||
            choosingFootprint ||
            ((Boolean(current?.map?.draftHash) || Boolean(extraction)) &&
              !replacementConfirmed)}
          onchange={event => void upload(event.currentTarget.files?.[0])}
          class="ml-3 text-sm"
        >
      </label>
      <Button
        text="Choose from map"
        disabled={busy ||
          choosingFootprint ||
          ((Boolean(current?.map?.draftHash) || Boolean(extraction)) &&
            !replacementConfirmed)}
        onClick={() => (choosingFootprint = true)}
      />
      <label class="grid gap-1 text-sm"
        >PDF pages
        <input
          bind:value={selectedPages}
          placeholder="All pages, or 1,3,5"
          class="rounded border p-2"
          disabled={busy}
        >
        <span class="text-muted-foreground text-xs"
          >Choose up to 12 pages before uploading.</span
        >
      </label>
      {#if current?.map?.draftHash || extraction}
        <label class="flex items-center gap-2 text-sm"
          ><input type="checkbox" bind:checked={replacementConfirmed}>Start a
          replacement floor plan for this draft</label
        >
      {/if}
      <span class="text-muted-foreground text-xs"
        >PDF, PNG or JPEG · up to 30 MiB · generated geometry requires review</span
      >
    </div>
  {/if}
  {#if showingCalibration && current?.map && calibrationHash}
    {#key calibrationHash}
      <LocationPlanCalibration
        {locationId}
        mapId={current.map.id}
        hash={calibrationHash}
        header={interiorHeader}
        {membershipEditor}
        {members}
        {organisationId}
        bind:selectedConstituent
      />
    {/key}
  {:else if busy}
    <div
      role="status"
      aria-label="Preparing interior map"
      class="grid min-h-96 flex-1 grid-cols-[1fr_18rem] gap-4 p-4"
    >
      <div class="bg-muted animate-pulse rounded-lg"></div>
      <div class="bg-muted animate-pulse rounded-lg"></div>
    </div>
  {:else if choosingFootprint && isEditing}
    <InteriorFootprintPicker
      {locationId}
      onprepared={reviewFootprint}
      oncancel={() => (choosingFootprint = false)}
    />
  {:else if extraction && floor && isEditing && !previewing}
    <div class="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div class="bg-canvas min-h-96 overflow-auto p-3">
        <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_noninteractive_element_interactions -->
        <!-- biome-ignore lint/a11y/useKeyWithClickEvents: Exact source coordinates can also be entered using the keyboard controls. -->
        <svg
          viewBox={'0 0 ' + floor.width + ' ' + floor.height}
          class="h-full min-h-96 w-full touch-none"
          onpointermove={moveVertex}
          onpointerup={() => (draggedVertex = null)}
          onpointercancel={() => (draggedVertex = null)}
          onpointerleave={() => (draggedVertex = null)}
          aria-label="Original floor plan with extraction overlay"
          role="img"
          onclick={addVertex}
        >
          <image
            href={base + '/' + jobId + '/' + pages[floor.page - 1]}
            width={floor.width}
            height={floor.height}
          />
          <path
            d={[floor.boundary, ...(floor.holes ?? [])]
              .map(ring => 'M' + ring.map(point => point.join(',')).join('L') + 'Z')
              .join(' ')}
            fill="none"
            stroke="#7c3aed"
            stroke-width="2"
            stroke-dasharray="6 3"
          >
            <title>Reviewed floor boundary and true voids</title>
          </path>
          {#if vertices.length}
            <polyline
              points={vertices.map(point => point.join(',')).join(' ')}
              fill="none"
              stroke="#dc2626"
              stroke-width="3"
            />
          {/if}
          {#each residual as part}
            <path
              d={part
                .map(ring => 'M' + ring.map(point => point.join(',')).join('L') + 'Z')
                .join(' ')}
              fill="#f59e0b40"
              fill-rule="evenodd"
              stroke="#d97706"
              stroke-width="1"
            >
              <title>
                Unclassified space: walls or missing compartments; not a corridor
              </title>
            </path>
          {/each}
          {#each floor.units as part, index (part.id)}
            <path
              d={[part.polygon, ...(part.holes ?? [])]
                .map(ring => 'M' + ring.map(point => point.join(',')).join('L') + 'Z')
                .join(' ')}
              fill-rule="evenodd"
              fill={unitIndex === index ? '#f9731660' : '#0ea5e930'}
              stroke={unitIndex === index ? '#ea580c' : '#0284c7'}
              stroke-width="2"
            >
              <title>{part.label || part.category} · {part.evidence}</title>
            </path>
          {/each}
          {#if unit}
            {#each unit.polygon.slice(0, -1) as point, index}
              <!-- biome-ignore lint/a11y/useSemanticElements: SVG vertex handles cannot use HTML buttons; keyboard movement is provided. -->
              <circle
                cx={point[0]}
                cy={point[1]}
                r="5"
                fill="white"
                stroke="#ea580c"
                stroke-width="2"
                role="button"
                tabindex="0"
                aria-label={'Move polygon vertex ' + (index + 1) + ' with arrow keys'}
                onkeydown={event => {
                  const deltas: Record<string, number[]> = {
                    ArrowLeft: [-1, 0],
                    ArrowRight: [1, 0],
                    ArrowUp: [0, -1],
                    ArrowDown: [0, 1],
                  }
                  const delta = deltas[event.key]
                  if (!delta) return
                  event.preventDefault()
                  const next: [number, number] = [
                    Math.max(0, Math.min(floor.width, point[0] + delta[0])),
                    Math.max(0, Math.min(floor.height, point[1] + delta[1])),
                  ]
                  unit.polygon[index] = next
                  if (index === 0) unit.polygon[unit.polygon.length - 1] = [...next]
                  reviewed = false
                }}
                onpointerdown={event => {
                  event.preventDefault()
                  draggedVertex = index
                }}
              >
                <title>Drag polygon vertex {index + 1}</title>
              </circle>
            {/each}
          {/if}
        </svg>
      </div>
      <div class="space-y-4 overflow-y-auto border-l p-4">
        <div class="flex flex-wrap gap-2">
          <Button
            text={drawing
              ? 'Cancel drawing'
              : outlineTarget === 'space'
                ? 'Draw missing space'
                : outlineTarget === 'boundary'
                  ? 'Draw floor boundary'
                  : 'Draw void'}
            onClick={() => {
              drawing = !drawing
              vertices = []
              if (outlineTarget !== 'unit-hole') unitIndex = -1
            }}
          />
          {#if drawing}
            <Button
              text="Finish polygon"
              disabled={vertices.length < 3}
              onClick={() =>
                edit(() => {
                  if (outlineTarget === 'space') {
                    floor.units.push(drawnUnit(floor, vertices))
                    unitIndex = floor.units.length - 1
                  } else editOutline(floor, vertices, outlineTarget, unit)
                  vertices = []
                  drawing = false
                })}
            />
          {/if}
          <Button text="Preview floors" onClick={preview} />
        </div>
        <label class="grid gap-1 text-sm"
          >Drawing target
          <select
            bind:value={outlineTarget}
            onchange={() => {
              vertices = []
              drawing = false
            }}
            class="rounded border p-2"
          >
            <option value="space">New space</option>
            <option value="boundary">Replace floor boundary</option>
            <option value="floor-hole">Floor void / light well</option>
            <option value="unit-hole" disabled={!unit}>Selected space void</option>
          </select>
        </label>
        {#if floor.holes?.length}
          {#each floor.holes as _, i}
            <Button
              text={'Remove floor void ' + (i + 1)}
              onClick={() =>
                edit(() => {
                  floor.holes?.splice(i, 1)
                })}
            />
          {/each}
        {/if}
        {#if unit?.holes?.length}
          {#each unit.holes as _, i}
            <Button
              text={'Remove space void ' + (i + 1)}
              onClick={() =>
                edit(() => {
                  unit.holes?.splice(i, 1)
                })}
            />
          {/each}
        {/if}
        {#if drawing}
          <p class="text-sm">
            Click each corner on the source image, or enter its coordinates, then finish
            the polygon.
          </p>
          <div class="grid grid-cols-2 gap-2">
            <label
              >X<input
                type="number"
                min="0"
                max={floor.width}
                bind:value={vertexX}
                class="w-full rounded border p-2"
              ></label
            ><label
              >Y<input
                type="number"
                min="0"
                max={floor.height}
                bind:value={vertexY}
                class="w-full rounded border p-2"
              ></label
            >
          </div>
          <Button text="Add vertex" onClick={() => vertices.push([vertexX, vertexY])} />
        {/if}
        {#if audit}
          <p class="text-sm">Accounted area: {audit.coverage.toFixed(1)}%</p>
          {#each audit.issues as issue}
            <p class="text-warning text-sm">{issue}</p>
          {/each}
        {/if}
        <label class="grid gap-1 text-sm"
          >Floor plan
          <select
            bind:value={floorIndex}
            onchange={() => {
              unitIndex = -1
              drawing = false
              vertices = []
            }}
            class="rounded border p-2"
          >
            {#each extraction.floors as item, index}
              <option value={index}>{item.label || item.id}</option>
            {/each}
          </select>
        </label>
        <label class="grid gap-1 text-sm"
          >Floor label<input
            class="rounded border p-2"
            bind:value={floor.label}
            oninput={() => (reviewed = false)}
          ></label
        >
        <details class="space-y-3 rounded border p-3">
          <summary>Canonical Floor + Unit</summary>
          <label class="grid gap-1 text-sm"
            >Owning organisation<select
              bind:value={partOrganisationId}
              disabled={Boolean(current?.ownerOrganisationId)}
              class="rounded border p-2"
            >
              {#each current?.organisations ?? [] as item}
                <option value={item.id}>{item.name}</option>
              {/each}
            </select></label
          >
          <label class="grid gap-1 text-sm"
            >Canonical Floor<select
              aria-label="Canonical Floor"
              value={floor.locationId ?? ''}
              onchange={event =>
                edit(() => {
                  floor.locationId = event.currentTarget.value || undefined
                  for (const part of floor.units) delete part.locationId
                })}
              class="rounded border p-2"
            >
              <option value="">Not associated</option>
              {#each current?.parts ?? [] as part}
                <option value={part.id}>{part.name}</option>
              {/each}
            </select></label
          >
          <Button
            text="Create Floor"
            disabled={creatingPart || !floor.label.trim() || Boolean(floor.locationId)}
            onClick={() => createPart('floor')}
          />
          {#if unit}
            <label class="grid gap-1 text-sm"
              >Canonical Unit<select
                aria-label="Canonical Unit"
                value={unit.locationId ?? ''}
                onchange={event =>
                  edit(() => {
                    unit.locationId = event.currentTarget.value || undefined
                  })}
                disabled={!floor.locationId}
                class="rounded border p-2"
              >
                <option value="">Not associated</option>
                {#each (current?.parts ?? []).filter(
                  part =>
                    part.id !== floor.locationId &&
                    part.parents.includes(floor.locationId ?? ''),
                ) as part}
                  <option value={part.id}>{part.name}</option>
                {/each}
              </select></label
            >
            <Button
              text="Create Unit"
              disabled={creatingPart ||
                !floor.locationId ||
                !unit.label.trim() ||
                Boolean(unit.locationId)}
              onClick={() => createPart('unit')}
            />
          {/if}
          <p class="text-xs">
            Creation immediately adds a physical building part. Save this draft to
            retain its polygon association. Room labels and occupants remain separate
            from physical identity.
          </p>
        </details>
        <p class="text-muted-foreground text-xs">
          Review against the original. Typical plans remain templates; floor ranges and
          alignment need verification.
        </p>
        {#each [...extraction.warnings, ...floor.warnings] as warning}
          <p class="text-warning text-xs">{warning}</p>
        {/each}
        {#if residual.length}
          <p class="text-warning text-sm">
            Amber areas remain unclassified. They may be walls or missing compartments;
            they are not corridors.
          </p>
        {/if}
        <details class="space-y-3 rounded border p-3">
          <summary class="cursor-pointer text-sm font-medium">
            Floor assignment and alignment
          </summary>
          <label class="grid gap-1 text-sm"
            >New floor label<input
              aria-label="New floor label"
              bind:value={newFloorLabel}
              class="rounded border p-2"
            ></label
          >
          <Button
            text="Create floor from this template"
            disabled={!newFloorLabel.trim() || extraction.floors.length >= 24}
            onClick={assignFloor}
          />
          <p class="text-xs">
            Each copy retains its source diagram. Assign only floors confirmed by the
            plans.
          </p>
          <details class="space-y-2">
            <summary>Align using two anchors</summary>
            <p class="text-xs">
              Match two points on this source page to the same points in the shared
              scene. Coordinates are pixels, not metres.
            </p>
            {#each anchors as anchor, i}
              <div class="grid grid-cols-2 gap-2">
                {#each ['Source X', 'Source Y', 'Scene X', 'Scene Y'] as label, j}
                  <label class="grid gap-1 text-xs"
                    >{label} {i + 1}<input
                      type="number"
                      bind:value={anchor[j]}
                      class="w-full rounded border p-2"
                    ></label
                  >
                {/each}
              </div>
            {/each}
            <Button
              text="Align anchors"
              onClick={() =>
                edit(() => {
                  floor.alignment = alignFloorAnchors(
                    floor,
                    [
                      [anchors[0][0], anchors[0][1]],
                      [anchors[1][0], anchors[1][1]],
                    ],
                    [
                      [anchors[0][2], anchors[0][3]],
                      [anchors[1][2], anchors[1][3]],
                    ],
                  )
                })}
            />
          </details>
          {#if !floor.alignment}
            <Button
              text="Set floor alignment"
              onClick={() => {
                floor.alignment = { x: 0, y: 0, scale: 1, rotation: 0 }
                reviewed = false
              }}
            />
          {:else}
            <div class="grid grid-cols-2 gap-2">
              <label class="grid gap-1 text-sm"
                >X offset<input
                  type="number"
                  bind:value={floor.alignment.x}
                  oninput={() => (reviewed = false)}
                  class="w-full rounded border p-2"
                ></label
              >
              <label class="grid gap-1 text-sm"
                >Y offset<input
                  type="number"
                  bind:value={floor.alignment.y}
                  oninput={() => (reviewed = false)}
                  class="w-full rounded border p-2"
                ></label
              >
              <label class="grid gap-1 text-sm"
                >Scale<input
                  type="number"
                  min="0.001"
                  step="0.01"
                  bind:value={floor.alignment.scale}
                  oninput={() => (reviewed = false)}
                  class="w-full rounded border p-2"
                ></label
              >
              <label class="grid gap-1 text-sm"
                >Rotation<input
                  type="number"
                  min="-180"
                  max="180"
                  bind:value={floor.alignment.rotation}
                  oninput={() => (reviewed = false)}
                  class="w-full rounded border p-2"
                ></label
              >
            </div>
            <p class="text-xs">
              Offsets use shared map pixels from the diagram origin. Match known stair
              or lift anchors between floors and preview before saving.
            </p>
          {/if}
          <Button
            text="Remove this floor diagram"
            disabled={extraction.floors.length <= 1}
            onClick={() =>
              edit(() => {
                extraction!.floors.splice(floorIndex, 1)
                floorIndex = Math.max(0, floorIndex - 1)
                unitIndex = -1
              })}
          />
        </details>
        <ul class="space-y-1">
          {#each floor.units as part, index (part.id)}
            <li>
              <button
                type="button"
                class="hover:bg-muted w-full rounded p-2 text-left text-sm"
                onclick={() => (unitIndex = index)}
              >
                {part.label || part.category} · {Math.round(part.confidence * 100)}%
              </button>
            </li>
          {/each}
        </ul>
        {#if unit}
          <label class="grid gap-1 text-sm"
            >Part label<input
              class="rounded border p-2"
              bind:value={unit.label}
              oninput={() => (reviewed = false)}
            ></label
          >
          {@const translations = buildingPartTranslation(unit.label)}
          {#if translations}
            <p class="text-muted-foreground text-xs">
              <span lang="zh-Hant">{translations[0]}</span> ·
              <span lang="zh-Hans">{translations[1]}</span>
            </p>
          {/if}
          <p class="text-muted-foreground text-xs">{unit.evidence}</p>
          <p class="text-muted-foreground text-xs">
            Drag the highlighted vertices to correct the outline.
          </p>
          <label class="grid gap-1 text-sm"
            >Part type
            <select
              class="rounded border p-2"
              aria-label="Part type"
              bind:value={unit.category}
              onchange={() => (reviewed = false)}
            >
              {#each floorplanCategories as category}
                <option value={category}>{category}</option>
              {/each}
            </select>
          </label>
          <label class="grid gap-1 text-sm"
            >Merge with
            <select
              aria-label="Merge with"
              bind:value={mergeTarget}
              class="rounded border p-2"
            >
              <option value="">Choose adjacent space</option>
              {#each floor.units.filter(part => part.id !== unit.id) as part}
                <option value={part.id}>{part.label || part.id}</option>
              {/each}
            </select>
          </label>
          <Button
            text="Merge spaces"
            disabled={!mergeTarget}
            onClick={() =>
              edit(() => {
                const other = floor.units.find(part => part.id === mergeTarget)
                if (!other) return
                const merged = mergeUnits(unit, other)
                floor.units = floor.units
                  .filter(part => part.id !== other.id)
                  .map(part => (part.id === unit.id ? merged : part))
                unitIndex = floor.units.findIndex(part => part.id === merged.id)
                mergeTarget = ''
              })}
          />
          <div class="grid grid-cols-2 gap-2">
            <label class="grid gap-1 text-sm"
              >Cut direction<select bind:value={cutAxis} class="rounded border p-2">
                <option value="x">Vertical</option>
                <option value="y">Horizontal</option>
              </select></label
            >
            <label class="grid gap-1 text-sm"
              >Cut coordinate<input
                type="number"
                min="0"
                max="10000"
                bind:value={cutCoordinate}
                class="w-full rounded border p-2"
              ></label
            >
          </div>
          <Button
            text="Split space"
            onClick={() =>
              edit(() => {
                const parts = splitUnit(unit, cutAxis, cutCoordinate)
                floor.units.splice(unitIndex, 1, ...parts)
              })}
          />
          <Button
            text="Remove incorrect polygon"
            onClick={() => {
              floor.units.splice(unitIndex, 1)
              unitIndex = -1
              reviewed = false
            }}
          />
        {/if}
        <label class="flex gap-2 text-sm"
          ><input type="checkbox" bind:checked={reviewed}>I reviewed the extracted
          geometry and labels.</label
        >
        <Button text="Save interior draft" disabled={!reviewed} onClick={save} />
        <p class="text-muted-foreground text-xs">
          Saves an unpublished draft. Does not create building-part identities or
          navigation connections.
        </p>
      </div>
    </div>
  {:else if scene?.data}
    {@const comparing = Boolean(
      viewingFloor &&
        evidence &&
        cleanedPage &&
        interiorView === 'compare' &&
        !scene.exploded,
    )}
    {@const station = scene}
    {#snippet activeComparisonControls()}
      {@render comparisonControls(station)}
    {/snippet}
    <div
      class={[
        'relative grid flex-1 grid-cols-2 overflow-auto bg-[var(--station-canvas)]',
        comparing
          ? 'min-h-0 grid-rows-[auto_minmax(12rem,1fr)] lg:grid-cols-[minmax(12rem,1fr)_minmax(0,4fr)_minmax(10rem,1fr)] lg:grid-rows-[minmax(0,1fr)]'
          : 'min-h-96 grid-rows-[auto_minmax(24rem,1fr)] lg:grid-cols-[minmax(7rem,0.6fr)_minmax(0,4fr)_minmax(10rem,1fr)] lg:grid-rows-[minmax(24rem,1fr)]',
      ]}
    >
      <StationIndexes
        station={scene}
        embedded
        compareControls={comparing ? activeComparisonControls : undefined}
        comparisonFloorIds={selectableFloorIds}
        buildingSelector={members.length ? viewerBuildingSelector : undefined}
        legend={{
          data: scene.data,
          entries: scene.entries,
          isBuilding: true,
          floor: scene.floor,
          exploded: scene.exploded,
        }}
      />
      <div
        class="relative col-span-2 row-start-2 flex min-h-0 min-w-0 flex-col lg:col-span-1 lg:col-start-2 lg:row-start-1"
      >
        {#if selectedConstituent &&
          reviewedPlacements &&
          !reviewedPlacements.current &&
          !reviewedPlacements.error}
          <div
            class="bg-muted min-h-48 flex-1 animate-pulse"
            role="status"
            aria-label="Loading floor placements"
          ></div>
        {:else if selectedConstituent && !selectableFloorIds?.length}
          <p class="m-auto p-4 text-sm">
            {reviewedPlacements?.error
              ? 'Could not load floor placements.'
              : 'No published floor placements for this constituent in this view.'}
          </p>
        {:else if comparing && viewingFloor && evidence && cleanedPage}
          {#key viewingFloor.id}
            <InteriorPlanComparison
              floor={viewingFloor}
              {station}
              {blend}
              original={base +
                '/' +
                evidence.jobId +
                '/' +
                evidence.pages[viewingFloor.page - 1]}
              cleaned={base + '/' + evidence.jobId + '/' + cleanedPage}
            />
          {/key}
        {:else}
          <StationScene station={scene} data={scene.data} onSelect={() => {}} />
        {/if}
      </div>
    </div>
  {:else if current}
    <div class="flex min-h-96 flex-1 items-center justify-center p-8">
      <div class="flex max-w-sm flex-col items-center gap-4 text-center">
        <LayersIcon class="text-primary size-16" />
        <h2 class="text-xl font-semibold">Building interior</h2>
        <p class="text-muted-foreground text-sm">
          {isEditing
            ? 'Upload a floor plan or choose a building footprint from the map to begin.'
            : 'Choose Edit to upload floor plans or select a building footprint from the map.'}
        </p>
      </div>
    </div>
  {:else}
    <div class="px-5">
      <Button text="Retry loading interior" onClick={loadInterior} />
    </div>
  {/if}
</div>
