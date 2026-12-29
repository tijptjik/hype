<script lang="ts">
// BITS
import Row from '#lib/bits/custom/rows/Row.svelte'
import {
  IndexCard,
  IndexCardPrimitive,
} from '#lib/bits/patterns/cards/indexCard/index.js'
// ICONS
import CalendarIcon from 'virtual:icons/proicons/calendar'
import Chevron from 'virtual:icons/proicons/chevron-right'
// DOMAIN
import { eventLabels, purposeLabels } from '#lib/events/indexQuery.js'
// TYPES
import type { getEventIndexPage } from '#lib/api/eventIndex.remote.js'

type Summary = Awaited<ReturnType<typeof getEventIndexPage>>['rows'][number]
let {
  entity,
  index,
  open,
  card,
  toggle,
}: {
  entity: { id: string; members: Summary[] }
  index: number
  open: boolean
  card: boolean
  toggle: () => void
} = $props()
const first = $derived(entity.members[0])
const grouped = $derived(entity.members.length > 1)
const label = $derived(grouped ? first.featureName || first.title : first.title)
const image = $derived(grouped ? first.cover : first.image)
const count = $derived(entity.members.length + ' events')
const description = $derived(
  first.projectName + ' · ' + (grouped ? count : kind(first)),
)

function kind(row: Summary): string {
  return (
    (row.purpose ? purposeLabels[row.purpose] : eventLabels[row.type]) +
    (row.parentId ? ' · In programme' : '')
  )
}
function time(row: Summary): string {
  return (
    row.start.replace('T', ' ') +
    ' – ' +
    (row.start.slice(0, 10) === row.end.slice(0, 10)
      ? row.end.slice(11)
      : row.end.replace('T', ' '))
  )
}
</script>
{#snippet timings()}
  {#each entity.members as row (row.id)}
    <a
      class="hover:bg-base-200 focus-visible:outline-primary flex flex-wrap items-center justify-between gap-x-3 rounded-lg px-3 py-2 text-sm"
      href={`/admin/events/${row.id}`}
    >
      {#if row.title !== label}
        <span class="min-w-0 break-words">{row.title}</span>
      {/if}
      <span class="tabular-nums">{time(row)}</span>
      <span class="text-base-content/65 text-xs"
        >{row.purpose ? purposeLabels[row.purpose] + ' · ' : ''}{row.status}</span
      >
    </a>
  {/each}
{/snippet}
{#snippet target()}
  {#if grouped}
    <button
      data-index-action
      class="focus-visible:ring-primary absolute inset-0 z-10 cursor-pointer rounded-[inherit] focus-visible:ring-2 focus-visible:ring-inset"
      style:top={card && open ? '80cqw' : undefined}
      type="button"
      aria-expanded={open}
      aria-label={label + ' · ' + count}
      onclick={toggle}
    ></button>
  {:else}
    <a
      data-index-action
      class="focus-visible:ring-primary absolute inset-0 z-10 rounded-[inherit] focus-visible:ring-2 focus-visible:ring-inset"
      href={`/admin/events/${first.id}`}
      ><span class="sr-only">{label} · {time(first)}</span></a
    >
  {/if}
{/snippet}

{#if card}
  <!-- Leave the shared 10:8 image area available for timing links when expanded. -->
  <div
    class="[container-type:inline-size] relative rounded-2xl"
    data-event-item={entity.id}
  >
    <IndexCard
      title={label}
      {description}
      imageAlt=""
      imageSrc={image ?? ''}
      breadcrumbs={[{ label: grouped ? count : time(first) }]}
      footerStatus={{ label: grouped ? (open ? 'Collapse' : 'Expand') : first.status }}
    >
      {#snippet header()}
        {#if open && grouped}
          <div class="bits-index-card__header">
            <div class="bg-panel absolute inset-0 z-20 overflow-y-auto p-2">
              {@render timings()}
            </div>
          </div>
        {:else if image}
          <IndexCardPrimitive.Header imageSrc={image} imageAlt="" imageLayout="cover" />
        {:else}
          <div
            class="bits-index-card__header bg-base-200 flex items-center justify-center"
          >
            <CalendarIcon class="text-base-content/50 size-12" />
          </div>
        {/if}
      {/snippet}
    </IndexCard>
    {@render target()}
  </div>
{:else}
  <div data-event-item={entity.id}>
    <div class="relative rounded-lg">
      <Row
        {index}
        entityId={entity.id}
        interactive={false}
        isSelected={open && grouped}
        class="hover:bg-base-200 grid-cols-[minmax(0,1fr)_auto] pr-5"
        title={label}
        {description}
        imageSrc={image ?? undefined}
      >
        {#snippet imageFallback()}
          <CalendarIcon class="text-base-content/50 size-6" />
        {/snippet}
        <div class="flex items-center gap-4 text-sm tabular-nums">
          {#if grouped}
            <span>{first.start.replace('T', ' ')}</span>
            <Chevron class={open ? 'size-5 rotate-90' : 'size-5'} />
          {:else}
            <span>{time(first)}</span>
            <span class="bg-base-300 rounded-full px-3 py-1 text-xs capitalize"
              >{first.status}</span
            >
          {/if}
        </div>
      </Row>
      {@render target()}
    </div>
    {#if open && grouped}
      <div class="border-base-content/15 ml-9 border-l py-1 pl-9">
        {@render timings()}
      </div>
    {/if}
  </div>
{/if}
