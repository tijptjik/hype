<script lang="ts">
// ICONS
import PlusIcon from 'virtual:icons/lucide/plus'
// SVELTE
import { tick } from 'svelte'
// I18N
import { getLocaleKey, m } from '#lib/i18n.js'
// COMPONENTS
import LocationIcon from '#lib/bits/custom/locationIcon/LocationIcon.svelte'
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
  disabled = false,
  editing = false,
  areaId,
}: {
  venueId: string
  organisationId: string | null
  disabled?: boolean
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

/** Show creation only after the scoped query completes.
 * @returns Whether this editor can manage the establishment.
 */
function canManage(): boolean {
  return editing && !areaId && Boolean(query.current?.canEdit)
}
/** Prevent an active child edit from being discarded by another creation action.
 * @returns Whether creation is unavailable.
 */
function isBusy(): boolean {
  return disabled || busy || Boolean(draft)
}
/** Start an independent Area draft beside the Areas heading.
 * @returns Completion once the first name is focused.
 */
async function addArea(): Promise<void> {
  if (!canManage() || isBusy()) return
  edit()
  await tick()
  newName?.focus()
}
function edit(area?: Area): void {
  draft = area
    ? structuredClone($state.snapshot(area))
    : {
        unitOverride: '',
        partId: null,
        partVersion: undefined,
        unitId: undefined,
        unit: undefined,
        levelOverride: null,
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
  const value = area?.partId ? area.levelOverride : area?.level
  levelText = value ? formatFloor(value, 'en') : ''
  shape = area?.geometry && !area.partId ? JSON.stringify(area.geometry) : ''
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
      partId: draft.partId,
      unitOverride: draft.unitOverride,
      partVersion: draft.partVersion,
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
  <div
    class="col-span-full grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-3"
    aria-busy="true"
  >
    {#each [1, 2, 3] as placeholder (placeholder)}
      <div class="bg-muted h-32 animate-pulse rounded-xl"></div>
    {/each}
  </div>
{:then data}
  {#if data.areas.length || canManage()}
    <section class="col-span-full min-w-0 space-y-2" data-venue-areas>
      <div class="flex min-h-10 items-center gap-2">
        <h3 class="flex min-h-10 items-center gap-2 text-lg font-semibold">
          <LocationIcon kind="area" class="text-primary size-5" aria-hidden="true" />
          {areaId ? 'Area' : 'Areas'}
        </h3>
        {#if canManage()}
          <button
            type="button"
            class="text-primary hover:bg-muted inline-flex min-h-8 items-center gap-1 rounded px-1.5 text-xs font-medium disabled:opacity-40"
            disabled={isBusy()}
            onclick={addArea}
          >
            <PlusIcon class="size-3.5" aria-hidden="true" />{m.location_contact_new()}
          </button>
        {/if}
      </div>
      <div class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-3">
        {#each data.areas.filter(a => !areaId || a.id === areaId) as area (area.id)}
          <!-- The venue supplies the postal address. An Area selects one level, even in a multi-level venue. -->
          {@const level = area.level && formatFloor(area.level, getLocaleKey())}
          <article
            class="border-border bg-panel min-w-0 space-y-2 rounded-xl border p-4"
          >
            <div class="flex items-start justify-between gap-2">
              <a
                class="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-2 font-medium hover:underline"
                href={`/admin/locations/${area.id}${area.organisationId ? `?organisation=${encodeURIComponent(area.organisationId)}` : ''}`}
              >
                <LocationIcon
                  kind="area"
                  class="text-muted-foreground mt-1 size-4"
                  aria-hidden="true"
                />
                <span class="min-w-0 break-words whitespace-normal"
                  >{recordedBuildingName(area.names)}</span
                >
              </a>
              {#if editing &&
                data.canEdit &&
                area.organisationId === organisationId &&
                !area.expired &&
                !draft}
                <button
                  type="button"
                  class="text-primary shrink-0 rounded-md px-1 text-sm leading-6 hover:underline"
                  aria-label={`Edit ${recordedBuildingName(area.names)}`}
                  onclick={() => edit(area)}
                >
                  Edit
                </button>
              {/if}
            </div>
            {#if area.expired}
              <p class="text-muted-foreground text-sm">Placement ended</p>
            {:else if level &&
              (data.levels.length !== 1 ||
                formatFloor(data.levels[0], getLocaleKey()) !== level)}
              <p class="text-primary text-sm font-semibold break-words">{level}</p>
            {/if}
            {#if area.description}
              <p
                class="text-muted-foreground text-[0.8125rem] leading-5 break-words whitespace-pre-wrap"
              >
                {area.description}
              </p>
            {/if}
            {#if area.partId && !area.expired}
              <a
                class="text-primary text-sm hover:underline"
                href={'/admin/locations/' +
                  area.partId +
                  (organisationId
                    ? '?organisation=' + encodeURIComponent(organisationId)
                    : '')}
                >Edit physical part · {area.address.en || level || 'View'}</a
              >
            {:else if area.geometry}
              <p class="text-muted-foreground text-xs break-words">
                {area.geometry.type} ·
                {data.occupancies.find(o => o.id === area.occupancyId)?.label}
              </p>
            {/if}
          </article>
        {/each}
      </div>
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
            >{draft.partId ? 'Override inherited level (optional)' : 'Level (optional)'}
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
          {#if draft.partId}
            <label class="grid gap-1"
              >Override inherited unit (optional)<input
                class="bg-panel rounded-md border px-3 py-2"
                maxlength="100"
                bind:value={draft.unitOverride}
              ></label
            >
            <p>
              Floor and marker come from the mapped part. Change the link in Physical
              location.
            </p>
          {:else if data.occupancies.length}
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
