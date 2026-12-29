<script lang="ts">
// SVELTE
import { onMount } from 'svelte'
// API
import { editionTimetables } from '#lib/api/event.remote.js'
// DOMAIN
import { localMinute } from '#lib/events/model.js'
// COMPONENTS
import EventMap from './EventMap.svelte'
let { projectId }: { projectId: string } = $props()
const query = $derived(editionTimetables({ projectId }))
let selected = $state('')
let feature = $state('')
let tick = $state(Date.now())
const edition = $derived(
  query.current?.find(i => i.id === selected) ?? query.current?.[0],
)
const now = $derived(localMinute(tick, edition?.zone))
onMount(() => {
  const timer = setInterval(() => (tick = Date.now()), 15000)
  return () => clearInterval(timer)
})
</script>
{#if query.error}
  <button type="button" onclick={() => query.refresh()}>Retry timetable</button>
{:else if query.loading && !edition}
  <div class="h-72 animate-pulse rounded-xl bg-neutral-200"></div>
{:else if edition}
  <section class="grid gap-3">
    <nav class="flex flex-wrap gap-4">
      {#each query.current ?? [] as item}
        <button
          type="button"
          aria-pressed={edition.id === item.id}
          class="aria-pressed:font-bold"
          onclick={() => {
            selected = item.id
            feature = ''
          }}
        >
          {item.start.slice(0, 10)}
        </button>
      {/each}
    </nav>
    <h2 class="text-xl font-bold">{edition.title}</h2>
    {#if edition.image}
      <img src={edition.image} alt={edition.title}>
    {/if}
    <p>{edition.description ?? ''}</p>
    {#if edition.stops.some(s => s.center)}
      <EventMap
        points={edition.stops.flatMap(s =>
          s.center
            ? [
                {
                  ...s,
                  center: s.center,
                  claimed: false,
                  full: false,
                  drop: false,
                },
              ]
            : [],
        )}
        select={id => (feature = id)}
      />
    {/if}
    {#if feature}
      <button type="button" onclick={() => (feature = '')}>All stops</button>
    {/if}
    {#each edition.stops.filter(s => !feature || s.id === feature) as stop (stop.id)}
      {@const current = stop.times.find(t =>
        t.end ? t.start <= now && now < t.end : t.start === now,
      )}
      {@const next = stop.times.find(t => t.start > now)}
      <details open={!!feature} class="border-t p-2">
        <summary>
          {stop.name} {stop.reader ?? ''}
          {#if current}
            · {current.end ? 'Now until ' + current.end.slice(11) : 'Starting now'}
          {/if}{#if next}
            · Next {next.start.slice(11)}
          {/if}
        </summary>
        <div class="flex flex-wrap gap-3 py-2">
          {#each stop.times as time}
            <span
              >{time.start.slice(11)}{time.end ? ' – ' + time.end.slice(11) : ''}</span
            >
          {:else}
            No sessions
          {/each}
        </div>
      </details>
    {/each}
  </section>
{/if}
