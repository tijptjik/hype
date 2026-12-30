<script lang="ts">
// SVELTE
import { tick } from 'svelte'
// API
import { getVenueAreas, saveVenueArea } from '#lib/api/venueArea.remote.js'
// DOMAIN
import { formatFloor } from '#lib/addresses/address3d.js'
import { parseVenueLevel } from '#lib/locations/venueLevel.js'
import { LocationFootprintGeometrySchema } from '#lib/locations/footprint.js'
import { recordedBuildingName } from '#lib/locations/kinds.i18n.js'
let {
  venueId,
  organisationId,
  editing = false,
  areaId,
}: {
  venueId: string
  organisationId: string | null
  editing?: boolean
  areaId?: string
} = $props()
const query = $derived(getVenueAreas({ venueId, organisationId }))
type Area = Awaited<ReturnType<typeof getVenueAreas>>['areas'][number]
let draft = $state<Area | null>(null)
let levelText = $state('')
let shape = $state('')
let busy = $state(false)
let failure = $state('')

let newName = $state<HTMLInputElement>()

/** Expose the authorized Fields actions only after the scoped query completes.
 * @returns Whether this editor can manage the establishment.
 */
export function canManage(): boolean {
  return editing && Boolean(query.current?.canEdit)
}
/** Prevent an active child edit from being discarded by another Fields action.
 * @returns Whether creation is unavailable.
 */
export function isBusy(): boolean {
  return busy || Boolean(draft)
}
/** Start an independent Area draft from the Location Fields rail.
 * @returns Completion once the first name is focused.
 */
export async function addArea(): Promise<void> {
  if (!canManage() || isBusy()) return
  edit()
  await tick()
  newName?.focus()
}
function edit(area?: Area): void {
  draft = area
    ? structuredClone($state.snapshot(area))
    : {
        level: null,
        address: {},
        id: '',
        venueId,
        organisationId,
        version: 0,
        names: {},
        description: '',
        occupancyId: null,
        expired: false,
        geometry: null,
      }
  levelText = area?.level ? formatFloor(area.level, 'en') : ''
  shape = area?.geometry ? JSON.stringify(area.geometry) : ''
  failure = ''
}
async function save(): Promise<void> {
  if (!draft || busy) return
  busy = true
  failure = ''
  try {
    const parsed = draft.occupancyId && shape.trim() ? JSON.parse(shape) : null
    const geometry =
      parsed?.type === 'Point'
        ? parsed
        : parsed
          ? LocationFootprintGeometrySchema.parse(parsed)
          : null
    const names = Object.fromEntries(
      Object.entries(draft.names).filter(([, v]) => v?.trim()),
    )
    if (!Object.keys(names).length) {
      failure = 'Enter at least one name.'
      return
    }
    await saveVenueArea({
      venueId,
      organisationId,
      existing: draft.id ? { id: draft.id, version: draft.version } : null,
      names,
      level: parseVenueLevel(levelText),
      description: draft.description,
      geometry,
      occupancyId: draft.occupancyId,
    })
    draft = null
    await query.refresh()
  } catch {
    failure =
      'Could not save this area. Check the name, placement and geometry, then try again.'
  } finally {
    busy = false
  }
}
</script>
{#await query}
  <div class="bg-muted h-16 animate-pulse rounded-lg" aria-busy="true"></div>
{:then data}
  {#if data.areas.length || (editing && draft)}
    <section class="col-span-full min-w-0 space-y-3" data-venue-areas>
      <div class="flex items-center justify-between gap-3">
        <h3 class="text-lg font-semibold">{areaId ? 'Area' : 'Areas'}</h3>
      </div>

      {#each data.areas.filter(a => !areaId || a.id === areaId) as area (area.id)}
        <div
          class="border-border flex items-start justify-between gap-3 rounded-lg border p-4"
        >
          <div class="min-w-0 space-y-1 break-words">
            <a
              class="font-medium hover:underline"
              href={`/admin/locations/${area.id}${area.organisationId ? `?organisation=${encodeURIComponent(area.organisationId)}` : ''}`}
              >{recordedBuildingName(area.names)}</a
            >
            <p class="text-muted-foreground text-sm">
              {area.expired
                ? 'Placement ended'
                : `Area address · ${recordedBuildingName(area.address)}`}
            </p>
            {#if area.description}
              <p class="text-sm whitespace-pre-wrap">{area.description}</p>
            {/if}
            {#if area.geometry}
              <p class="text-muted-foreground text-xs">
                {area.geometry.type} ·
                {data.occupancies.find(o => o.id === area.occupancyId)?.label}
              </p>
            {/if}
          </div>
          {#if editing &&
            data.canEdit &&
            area.organisationId === organisationId &&
            !area.expired &&
            !draft}
            <button
              type="button"
              class="text-primary shrink-0 rounded-md px-2 py-1 text-sm"
              aria-label={`Edit ${recordedBuildingName(area.names)}`}
              onclick={() => edit(area)}
            >
              Edit
            </button>
          {/if}
        </div>
      {/each}
      {#if editing && draft}
        <fieldset
          disabled={busy}
          class="border-border grid min-w-0 gap-3 rounded-lg border p-4 text-sm"
        >
          <legend class="px-1 font-medium">
            {draft.id ? 'Edit area' : 'New area'}
          </legend>
          {#each ['en', 'zh-hant', 'zh-hans'] as tag}
            <label class="grid gap-1"
              >Area name · {tag}<input
                class="bg-panel rounded-md border px-3 py-2"
                maxlength="1000"
                bind:this={
                  () => (tag === 'en' ? newName : undefined),
                  node => {
                    if (tag === 'en') newName = node
                  }
                }
                bind:value={draft.names[tag]}
              ></label
            >
          {/each}
          <label class="grid gap-1"
            >Level (optional)
            <input
              class="bg-panel rounded-md border px-3 py-2"
              maxlength="100"
              placeholder="e.g. G/F, 2/F, B1"
              bind:value={levelText}
            >
          </label>
          <label class="grid gap-1"
            >Description<textarea
              class="bg-panel rounded-md border px-3 py-2"
              maxlength="4000"
              bind:value={draft.description}
            ></textarea></label
          >
          {#if data.occupancies.length}
            <label class="grid gap-1"
              >Physical occupancy<select
                class="bg-panel rounded-md border px-3 py-2"
                disabled={Boolean(
                  data.areas.find(a => a.id === draft?.id)?.occupancyId,
                )}
                bind:value={draft.occupancyId}
              >
                <option value={null}>No placement</option>
                {#each data.occupancies as o}
                  <option value={o.id}>{o.label}</option>
                {/each}
              </select></label
            >
            {#if draft.occupancyId}
              <label class="grid gap-1"
                >Optional GeoJSON point or polygon<textarea
                  class="bg-panel rounded-md border px-3 py-2 font-mono"
                  bind:value={shape}
                ></textarea></label
              >
            {/if}
          {:else}
            <p class="text-muted-foreground">
              The venue supplies the address. Add a current occupancy to place geometry.
            </p>
          {/if}
          {#if failure}
            <p role="alert" class="text-destructive">{failure}</p>
          {/if}
          <div class="flex gap-2">
            <button
              class="bg-primary rounded-md px-3 py-2 text-white"
              type="button"
              onclick={save}
            >
              Save area
            </button>
            <button
              class="rounded-md border px-3 py-2"
              type="button"
              onclick={() => (draft = null)}
            >
              Cancel
            </button>
          </div>
        </fieldset>
      {/if}
    </section>
  {/if}
{:catch}
  <p role="alert">Areas unavailable.</p>
{/await}
