<script lang="ts">
// SVELTE
import { untrack } from 'svelte'
// I18N
import { partLabel, t } from './i18n'
// COMPONENTS
import Selector from './Selector.svelte'
import BuildingModel from './BuildingModel.svelte'
import BuildingIllustration from './BuildingIllustration.svelte'
import IndoorDrawing from './IndoorDrawing.svelte'
import ExteriorDrawing from './ExteriorDrawing.svelte'
import RealmSelector from './RealmSelector.svelte'
import { recorderEditor, saveRecorder } from './api/recorderEditor.remote'
import { errorMessage } from './i18n'
import type { RecorderEditor } from '../../../../src/lib/fieldResearch/recorderEditor'
// DOMAIN
import {
  recorderMaps,
  type RecorderLocation,
  type RecorderMap,
  type RecorderPin,
  type RecorderRecord,
  type SpatialRealm,
} from '../../../../src/lib/fieldResearch/recorder'

let {
  places,
  selectedId,
  realm,
  pin,
  saving,
  canCapture,
  onuse,
  oncancel,
  record,
  chooseAddress = false,
  onupdated,
}: {
  places: RecorderLocation[]
  selectedId: string
  realm: SpatialRealm | null
  pin: RecorderPin | null
  saving: boolean
  canCapture: boolean
  onuse: (id: string, realm: SpatialRealm | null, pin: RecorderPin | null) => void
  oncancel: () => void
  chooseAddress?: boolean
  onupdated?: () => Promise<void>
  record?: RecorderRecord
} = $props()
const initialId = untrack(() => record?.locationId ?? selectedId)
const initialPin = untrack(() => (record ? record.pin : pin))
let editing = $state(false)
let updating = $state(false)
let editState = $state<RecorderEditor>()
let failure = $state('')
const locked = $derived(Boolean(record && !editing))

/** Load the observed revision before enabling location changes.
 * @returns Once the record's edit permission and revision are available.
 */
async function editLocation(): Promise<void> {
  if (!record || updating) return
  updating = true
  failure = ''
  try {
    const query = recorderEditor(record.id)
    await query.refresh()
    const current = await query
    if (!current.editable) throw new Error(t('this_record_is_read_only_in_recorder'))
    editState = current
    editing = true
  } catch (cause) {
    failure = errorMessage(cause, 'could_not_confirm_location')
  } finally {
    updating = false
  }
}

/** Save the revised locator against the revision opened by Edit.
 * @returns After refreshing the caller, or retaining the draft on failure.
 */
async function saveLocation(): Promise<void> {
  if (!editState || updating) return
  updating = true
  failure = ''
  try {
    await saveRecorder({
      ...editState,
      values: {},
      placement: {
        locationId: id,
        spatialRealm: visibleRealm,
        pin: visibleRealm ? marker : null,
      },
    })
    editState = undefined
    editing = false
    await onupdated?.()
  } catch (cause) {
    failure = errorMessage(cause, 'could_not_confirm_location')
  } finally {
    updating = false
  }
}

// Keep the building owner stable when a floor change clears a selected room.
const initialPlace = untrack(() => places.find(row => row.id === initialId))
let ownerId = $state(
  (initialPlace?.building ?? initialPlace?.premises)?.id ?? initialId,
)
let indoorId = $state(initialId)
let indoor = $state(initialPin?.realm === 'interior' ? initialPin : null)
let outdoor = $state(initialPin?.realm === 'exterior' ? initialPin : null)
let modelCamera = $state<{
  bearing: number
  tilt: number
  verticalSpan?: number
} | null>(null)
let floorCamera = $state<{
  bearing: number
  tilt: number
  verticalSpan?: number
} | null>(null)
let previousRealm = $state<SpatialRealm | null>(null)
let modelDimensions = $state<{ x: number; y: number; z: number } | null>(null)
function preferredRealm(): SpatialRealm | null {
  try {
    const value = localStorage.getItem('recorder-last-realm')
    return value === 'interior' || value === 'exterior' ? value : null
  } catch {
    return null
  }
}
let draftRealm = $state(
  untrack(() =>
    record ? record.spatialRealm : (pin?.realm ?? preferredRealm() ?? realm),
  ),
)
let id = $derived(draftRealm === 'interior' ? indoorId : ownerId)
let marker = $derived(draftRealm === 'interior' ? indoor : outdoor)
let selectedMap = $state('')
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
let buildings = $derived(
  [
    ...new Map(
      places.map(row => {
        const owner =
          row.kind === 'building' ? row : (row.building ?? row.premises ?? row)
        return [owner.id, owner] as const
      }),
    ).values(),
  ].sort(
    (a, b) =>
      Number(!a.address) - Number(!b.address) ||
      collator.compare(
        a.addressSortKey || a.address || '',
        b.addressSortKey || b.address || '',
      ) ||
      collator.compare(a.address || '', b.address || '') ||
      collator.compare(a.name, b.name),
  ),
)
let assigned = $derived(places.find(row => row.id === indoorId))
let parent = $derived(
  buildings.find(
    row =>
      row.id === ownerId || row.id === (assigned?.building ?? assigned?.premises)?.id,
  ),
)
const hasBuilding = $derived(parent?.kind === 'building')
const visibleRealm = $derived(record || hasBuilding ? draftRealm : null)
let parts = $derived(
  places.filter(
    row =>
      row.kind === 'building_part' && (row.building ?? row.premises)?.id === parent?.id,
  ),
)
let mapOptions = $derived([
  ...new Map(
    [
      ...parts.flatMap(recorderMaps),
      ...(parent ? recorderMaps(parent) : []),
      ...(assigned ? assigned.maps : []),
    ].map(row => [row.id, row]),
  ).values(),
])
let map = $derived<RecorderMap | undefined>(
  locked && indoor
    ? {
        id: indoor.mapId,
        hash: indoor.hash,
        name: indoor.mapId,
        unitId: null,
        calibration: mapOptions.find(
          row => row.id === indoor?.mapId && row.hash === indoor?.hash,
        )?.calibration,
      }
    : (mapOptions.find(row => row.id === (selectedMap || indoor?.mapId)) ??
        mapOptions[0]),
)
let units = $derived(
  parts.flatMap(row =>
    row.maps
      .filter(link => link.id === map?.id && link.unitId)
      .map(link => ({ id: row.id, unitId: link.unitId!, name: row.name })),
  ),
)
let activeTitle = $derived(
  (indoor?.unitLocationId &&
    places.find(place => place.id === indoor?.unitLocationId)?.name) ||
    (indoor?.unitLabel && partLabel(indoor.unitLabel)) ||
    (assigned?.kind === 'building_part' ? assigned.name : '') ||
    (record ? parent?.name : ''),
)
const titleAlreadyShown = $derived(
  record
    ? activeTitle === record.title
    : activeTitle === parent?.name || activeTitle === parent?.address,
)

let facade = $derived(outdoor && 'surface' in outdoor ? outdoor : null)
function chooseOwner(next: string): void {
  if (next === parent?.id) return
  ownerId = next
  indoorId = next
  selectedMap = ''
  draftRealm = preferredRealm() ?? draftRealm
  modelCamera = null
  modelDimensions = null
  floorCamera = null
  previousRealm = null
  indoor = null
  outdoor = null
}
function changeRealm(next: SpatialRealm): void {
  if (parent?.kind !== 'building' || draftRealm === next) return
  previousRealm = visibleRealm
  ownerId = parent.id
  draftRealm = next
  try {
    localStorage.setItem('recorder-last-realm', next)
  } catch {
    /* Keep the in-memory selection. */
  }
}
</script>

{#snippet emptyMap(message: string)}
  <div
    class="grid min-h-48 flex-1 place-content-center justify-items-center gap-2 px-5 text-center"
  >
    <BuildingIllustration />
    <p class="text-muted max-w-64 text-sm" role="status">{message}</p>
  </div>
{/snippet}

<div
  inert={saving || updating}
  class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto"
>
  {#if !locked}
    <div class="grid grid-cols-[minmax(0,1fr)_auto] items-stretch gap-2">
      <Selector
        label={t('building')}
        autoOpen={chooseAddress && !id}
        showLabel={false}
        icon="building"
        options={buildings}
        value={parent?.id ?? ''}
        onchange={chooseOwner}
        searchable
      />
      <RealmSelector
        value={visibleRealm}
        disabled={!hasBuilding}
        onchange={changeRealm}
      />
    </div>
  {:else}
    <h2 class="text-xl font-semibold">{record?.title || t('location_map')}</h2>
  {/if}
  {#if visibleRealm === 'interior' && map}
    {#if mapOptions.length > 1 && !locked}
      <Selector
        label={t('drawing')}
        icon="layer"
        options={mapOptions}
        value={map.id}
        onchange={next => {
          floorCamera = null
          selectedMap = next
          indoor = null
          indoorId = parent?.id ?? ownerId
        }}
      />
    {/if}
    {#if activeTitle && !titleAlreadyShown}
      <h3 aria-live="polite" class="font-semibold">{activeTitle}</h3>
    {/if}
  {/if}
  <!-- Keep the outgoing view available for crossfade without reserving space for its controls. -->
  <div
    class="relative grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(14rem,1fr)_auto] gap-3"
    class:hidden={!visibleRealm}
  >
    {#if visibleRealm === 'interior' ||
      previousRealm === 'interior' ||
      (hasBuilding && map && parent?.exteriorUrl)}
      <div
        data-locator-panel="interior"
        inert={visibleRealm !== 'interior'}
        aria-hidden={visibleRealm !== 'interior'}
        class={[
          'grid min-h-0 gap-3 transition-opacity duration-500 motion-reduce:transition-none',
          visibleRealm === 'interior'
            ? 'col-start-1 row-span-2 row-start-1 grid-rows-subgrid'
            : 'absolute inset-0 grid-rows-[minmax(0,1fr)_auto]',
        ]}
        class:opacity-0={visibleRealm !== 'interior'}
        class:pointer-events-none={visibleRealm !== 'interior'}
        class:z-10={visibleRealm === 'interior'}
      >
        {#if map}
          {#key map.id + map.hash}
            <IndoorDrawing
              {map}
              controls={!locked}
              {modelCamera}
              {modelDimensions}
              active={visibleRealm === 'interior'}
              oncamera={camera => {
                floorCamera = camera
              }}
              street={parent?.streetName ?? ''}
              pin={indoor}
              {units}
              locationId={indoorId}
              buildingId={parent?.id || ownerId}
              onpick={locked
                ? undefined
                : (point, next) => {
                    indoor = point
                    indoorId = next
                  }}
            />
          {/key}
        {:else}
          {@render emptyMap(t('no_published_floor_plan_is_linked_to_this_location'))}
          {#if !record && parts.length}
            <Selector
              label={t('building_part')}
              icon="building_part"
              options={parts}
              value={indoorId}
              onchange={next => {
                indoorId = next
                indoor = null
              }}
            />
          {/if}
        {/if}
      </div>
    {/if}
    {#if visibleRealm === 'exterior' ||
      previousRealm === 'exterior' ||
      (hasBuilding && map && parent?.exteriorUrl)}
      <div
        data-locator-panel="exterior"
        inert={visibleRealm !== 'exterior'}
        aria-hidden={visibleRealm !== 'exterior'}
        class={[
          'grid min-h-0 gap-3 transition-opacity duration-500 motion-reduce:transition-none',
          visibleRealm === 'exterior'
            ? 'col-start-1 row-span-2 row-start-1 grid-rows-subgrid'
            : 'absolute inset-0 grid-rows-[minmax(0,1fr)_auto]',
        ]}
        class:opacity-0={visibleRealm !== 'exterior'}
        class:pointer-events-none={visibleRealm !== 'exterior'}
        class:z-10={visibleRealm === 'exterior'}
      >
        {#if record && outdoor && 'point' in outdoor}
          <ExteriorDrawing
            places={[]}
            locationId={id}
            point={outdoor.point}
            onpick={locked
              ? undefined
              : point => {
                  outdoor = { realm: 'exterior', point }
                }}
          />
        {:else if parent?.exteriorUrl}
          <BuildingModel
            url={parent.exteriorUrl}
            point={parent.point}
            active={visibleRealm === 'exterior'}
            {floorCamera}
            ondimensions={dimensions => {
              modelDimensions = dimensions
            }}
            oncamera={camera => {
              modelCamera = camera
            }}
            pin={facade}
            readonly={locked}
            onpick={point => {
              outdoor = point
            }}
          />
        {:else}
          {@render emptyMap(t('no_linked_building_model'))}
        {/if}
      </div>
    {/if}
  </div>
  {#if !visibleRealm && !locked}
    {@render emptyMap(
      hasBuilding ? t('choose_building_view') : t('choose_building_for_map'),
    )}
  {/if}
</div>
<footer
  class="bg-canvas mt-auto flex shrink-0 gap-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
>
  {#if failure}
    <p role="alert" class="text-danger">{failure}</p>
  {/if}
  <button
    type="button"
    class="border-line min-h-12 flex-1 rounded-xl border"
    disabled={saving || updating}
    onclick={locked ? editLocation : oncancel}
  >
    {locked ? t('edit') : t('cancel')}
  </button>
  {#if !locked}
    <button
      type="button"
      disabled={!id || saving || updating || !canCapture}
      aria-busy={saving || updating}
      class="bg-accent text-on-accent min-h-12 flex-1 rounded-xl font-semibold disabled:opacity-40"
      onclick={() =>
        record ? saveLocation() : onuse(id, visibleRealm, visibleRealm ? marker : null)}
    >
      {t('accept')}
    </button>
  {/if}
</footer>
