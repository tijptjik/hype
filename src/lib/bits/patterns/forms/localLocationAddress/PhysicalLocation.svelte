<script lang="ts">
// SVELTE
import { dev } from '$app/environment'
// INDOOR REVIEW
import { wyndhamReview } from '#lib/indoor/mapEntry.js'
// API
import {
  getVenueAreas,
  findVenueBuildings,
  linkVenueBuilding,
  saveVenueArea,
} from '#lib/api/venueArea.remote.js'
// ADDRESS
import { formatFloor } from '#lib/addresses/address3d.js'
let {
  venueId,
  organisationId,
  areasEnabled,
  editable,
}: {
  venueId: string
  organisationId: string | null
  areasEnabled: boolean
  editable: boolean
} = $props()
const scope = $derived({ venueId, organisationId })
const query = $derived(getVenueAreas(scope))
let text = $state('')
let busy = $state(false)
let message = $state('')
let chosen = $state<Record<string, string>>({})
const results = $derived(
  text.trim().length >= 2 ? findVenueBuildings({ ...scope, q: text.trim() }) : null,
)
async function save(action: () => Promise<unknown>): Promise<void> {
  busy = true
  message = ''
  try {
    await action()
    await query.refresh()
    chosen = {}
    text = ''
    message = 'Saved'
  } catch {
    message = 'Could not save. Refresh and check the current building and Area.'
  } finally {
    busy = false
  }
}
</script>
<section class="min-h-0 space-y-5 overflow-y-auto p-6" aria-label="Physical location">
  {#await query}
    <div class="bg-muted h-36 animate-pulse rounded-lg" aria-busy="true"></div>
  {:then data}
    {@const canEdit = editable && data.canEdit}
    {@const suffix = organisationId
      ? '?organisation=' + encodeURIComponent(organisationId)
      : ''}
    <h2 class="text-lg font-semibold">Building</h2>
    {#if data.host}
      <a
        class="text-primary underline"
        href={'/admin/locations/' + data.host.id + suffix}
        >{data.host.name}</a
      >
    {:else if data.occupancies.length}
      <p>Review existing occupancy in Relationships before linking a building.</p>
    {/if}
    {#if canEdit &&
      (data.host ? data.host.owner === organisationId : !data.occupancies.length)}
      <fieldset disabled={busy} class="max-w-xl space-y-2">
        <label class="grid gap-1 text-sm"
          >{data.host ? 'Change building' : 'Link building'}
          <input
            class="rounded-md border p-2"
            placeholder="Search buildings by name or address"
            bind:value={text}
          ></label
        >
        {#if results}
          {#await results}
            <div class="bg-muted h-12 animate-pulse rounded"></div>
          {:then buildings}
            {#each buildings.filter(b => b.id !== data.host?.id) as b}
              <button
                type="button"
                class="text-primary block rounded border p-2"
                onclick={() =>
                  save(() =>
                    linkVenueBuilding({
                      ...scope,
                      expected: data.host?.lease ?? null,
                      buildingId: b.id,
                    }),
                  )}
              >
                Link {b.name} · {b.id}
              </button>
            {:else}
              <p>No other buildings found.</p>
            {/each}
          {/await}
          {#if data.host}
            <p>
              Changing building ends the current placement. Relink the Areas to parts of
              the new building.
            </p>
          {/if}
        {/if}
      </fieldset>
    {/if}
    {#if data.host && areasEnabled}
      <h3 class="font-semibold">Building parts</h3>
      {#each data.parts as part (part.id)}
        {@const linked = data.areas.filter(a => a.partId === part.id && !a.expired)}
        <fieldset disabled={busy} class="grid max-w-2xl gap-3 rounded-lg border p-4">
          <a
            class="text-primary font-medium hover:underline"
            href={'/admin/locations/' + part.id + suffix}
            >{part.level ? formatFloor(part.level, 'en') + ' · ' : ''}{part.name}</a
          >
          {#if dev && data.host.id === 'wyndham33Bld' && part.unitId}
            <a
              class="text-primary text-sm hover:underline"
              href={`${wyndhamReview.path}?area=${encodeURIComponent(part.unitId)}`}
              >View {part.name} on map</a
            >
          {/if}
          {#each linked as area}
            <p>Linked Area · {area.names.en || Object.values(area.names)[0]}</p>
          {/each}
          {#if canEdit}
            {@const selected = data.areas.find(a => a.id === chosen[part.id])}
            <div class="flex flex-wrap items-center gap-3">
              <select
                class="bg-panel rounded border p-2"
                aria-label={'Area for ' + part.name}
                bind:value={chosen[part.id]}
              >
                <option value="">Choose Area</option>
                {#each data.areas.filter(
                  a =>
                    a.organisationId === organisationId &&
                    (!a.occupancyId || a.partId) &&
                    (!a.geometry || a.partId),
                ) as a}
                  <option value={a.id}>
                    {a.names.en || Object.values(a.names)[0]}
                  </option>
                {/each}
                {#if !linked.length}
                  <option value="new">New Area from part</option>
                {/if}
              </select>

              <button
                type="button"
                class="bg-primary text-primary-foreground rounded px-3 py-2 disabled:opacity-40"
                disabled={!selected && chosen[part.id] !== 'new'}
                onclick={() =>
                  save(() =>
                    saveVenueArea({
                      ...scope,
                      existing: selected
                        ? { id: selected.id, version: selected.version }
                        : null,
                      names: selected?.names ?? { en: part.name },
                      description: selected?.description ?? '',
                      geometry: null,
                      level: selected?.levelOverride ?? null,
                      occupancyId: data.host!.lease,
                      partId: part.id,
                      partVersion: part.version,
                    }),
                  )}
              >
                {chosen[part.id] === 'new' ? 'Use as Area' : 'Link Area'}
              </button>
            </div>
          {/if}
        </fieldset>
      {:else}
        <p>No mapped parts in this building.</p>
      {/each}
    {/if}
    {#if message}
      <p role="status">{message}</p>
    {/if}
  {/await}
</section>
