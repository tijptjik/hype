<script lang="ts">
// SVELTE
import { onMount } from 'svelte'
// API
import {
  donorPickups,
  claimOccurrence,
  changeEventAttendance,
} from '#lib/api/event.remote.js'
// DOMAIN
import { localMinute } from '#lib/events/model.js'
// COMPONENTS
import EventMap from './EventMap.svelte'
let { projectId, featureId }: { projectId: string; featureId?: string } = $props()
const query = $derived(donorPickups({ projectId, featureId }))
const donors = $derived(query.current?.donors ?? [])
let selected = $state('')
let tick = $state(Date.now())
const now = $derived(localMinute(tick, query.current?.zone))
let busy = $state(false)
let message = $state('')
type Pickup = (typeof donors)[number]['windows'][number]
onMount(() => {
  const timer = setInterval(() => {
    tick = Date.now()
    void query.refresh()
  }, 30000)
  return () => clearInterval(timer)
})
/** @param pickup Server-resolved potential or saved event */
async function claim(pickup: Pickup) {
  if (busy) return
  busy = true
  try {
    if (pickup.occurrence)
      await claimOccurrence({ projectId, occurrence: pickup.occurrence })
    else if (pickup.id && pickup.eventRevisionId)
      await changeEventAttendance({
        projectId,
        id: pickup.id,
        eventRevisionId: pickup.eventRevisionId,
        previousRevisionId: pickup.previousRevisionId,
        action: 'claim',
      })
    message = 'Pickup reserved'
  } catch {
    message = 'Could not reserve this pickup. Check the latest availability.'
  } finally {
    busy = false
    await query.refresh()
  }
}
</script>
{#if query.error}
  <button type="button" onclick={() => query.refresh()}>Retry availability</button>
{:else if !query.current}
  <div
    class="animate-pulse rounded-lg bg-neutral-200"
    class:h-72={!featureId}
    class:h-16={!!featureId}
  ></div>
{:else if donors.length}
  <section class="grid gap-3 p-3">
    <h2 class="font-bold">Pickups · Next 31 days</h2>
    {#if !featureId}
      <EventMap
        points={donors.map(d => ({
          id: d.id,
          name: d.name,
          center: d.center,
          claimed: d.windows.some(w => w.mine),
          full: !d.windows.some(w => !w.mine),
          drop: false,
        }))}
        select={id => (selected = id)}
      />
      {#if selected}
        <button type="button" onclick={() => (selected = '')}>All donors</button>
      {/if}
    {/if}
    <p role="status">{message}</p>
    {#each donors.filter(d => !selected || selected === d.id) as donor}
      {@const next = donor.windows.find(w => !w.mine && w.end > now)}
      <details class="border-t py-2" open={!!selected || !!featureId}>
        <summary>
          {donor.name} ·
          {next
            ? next.start <= now
              ? 'Available now'
              : 'Next available ' + next.start.replace('T', ' ')
            : 'No upcoming pickups'}{donor.windows.some(w => w.mine)
            ? ' · Reserved'
            : ''}
        </summary>
        {#if !featureId}
          <p>{donor.address ?? ''}</p>
          <p>{donor.instructions ?? ''}</p>
        {/if}
        {#each donor.windows as w}
          <div class="flex flex-wrap justify-between gap-2 py-2">
            <span
              >{w.start.replace('T', ' ')} –
              {w.end.slice(0, 10) === w.start.slice(0, 10)
                ? w.end.slice(11)
                : w.end.replace('T', ' ')}</span
            >
            {#if w.mine}
              <strong>Your reservation</strong>
            {:else if query.current.account}
              <button
                type="button"
                class="rounded-md border px-3"
                disabled={busy || w.end <= now}
                onclick={() => claim(w)}
              >
                Claim pickup
              </button>
            {:else}
              <span>Sign in to claim</span>
            {/if}
          </div>
        {/each}
      </details>
    {/each}
  </section>
{/if}
