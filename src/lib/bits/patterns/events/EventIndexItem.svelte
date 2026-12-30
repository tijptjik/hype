<script lang="ts">
// BITS
import Row from '#lib/bits/custom/rows/Row.svelte'
import {
  IndexCard,
  IndexCardPrimitive,
} from '#lib/bits/patterns/cards/indexCard/index.js'
import ResourceStatusBadge from '#lib/bits/patterns/resource/components/ResourceStatusBadge.svelte'
import StatsPips from '#lib/bits/custom/featureStats/components/StatsPips.svelte'
// ICONS
import TextIcon from 'virtual:icons/lucide/file-text'
import TitleIcon from 'virtual:icons/lucide/heading'
import TranslationIcon from 'virtual:icons/lucide/languages'
import ImageIcon from 'virtual:icons/lucide/image'
import ClockIcon from 'virtual:icons/lucide/clock'
import CalendarIcon from 'virtual:icons/proicons/calendar'
import Chevron from 'virtual:icons/proicons/chevron-right'
// DOMAIN
import { eventDate } from '#lib/events/displayDate.js'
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

// A group spans only matching sessions, independent of the current sort direction.
const start = $derived(
  entity.members.reduce((v, row) => (row.start < v ? row.start : v), first.start),
)
const end = $derived(
  entity.members.reduce((v, row) => (row.end > v ? row.end : v), first.end),
)
const status = $derived(
  entity.members.every(row => row.status === first.status) ? first.status : 'mixed',
)
const tone = {
  draft: 'warning',
  published: 'success',
  cancelled: 'error',
  archived: 'neutral',
  mixed: 'neutral',
} as const

// Keep sessions in local chronological order even when groups are sorted by name.
const sessions = $derived(
  open
    ? [...entity.members].sort(
        (a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id),
      )
    : [],
)
function completeness(test: (row: Summary, index: number) => boolean): boolean | null {
  const count = entity.members.filter(test).length
  return count === 0 ? false : count === entity.members.length ? true : null
}
// Use only stored fields, never the localized display title or Feature fallback.
const translations = $derived(
  entity.members.map(
    row =>
      JSON.parse(row.translationFields ?? '{}') as Record<string, [number, number]>,
  ),
)
const languages: Record<string, string> = {
  en: 'English',
  'zh-hant': 'Traditional Chinese',
  'zh-hans': 'Simplified Chinese',
}
const locales = $derived([
  ...new Set([
    ...Object.keys(languages),
    ...translations.flatMap(fields => Object.keys(fields)).sort(),
  ]),
])
function translationStates(
  field: 'Title' | 'Description',
): Record<string, boolean | null> {
  return Object.fromEntries(
    locales.map(locale => {
      const present = translations.filter(
        fields => fields[locale]?.[field === 'Title' ? 0 : 1],
      ).length
      const label = `${field} · ${languages[locale] ?? locale}${grouped ? ` · ${present} of ${translations.length}` : ''}`
      return [
        label,
        present === 0 ? false : present === translations.length ? true : null,
      ]
    }),
  )
}
const titles = $derived(translationStates('Title'))
const descriptions = $derived(translationStates('Description'))
const content = $derived({
  'Has title': completeness(row => !!row.title),
  'Has description': completeness((_, i) =>
    Object.values(translations[i]).some(field => field[1]),
  ),
})
const media = $derived({
  'Has event artwork': completeness(row => !!row.image),
  ...(entity.members.some(row => row.image)
    ? { 'Has image description': completeness(row => !!row.image && !!row.hasAlt) }
    : {}),
})

function kind(row: Summary): string {
  return (
    (row.purpose ? purposeLabels[row.purpose] : eventLabels[row.type]) +
    (row.parentId ? ' · In programme' : '')
  )
}
function time(row: Summary): string {
  return (
    eventDate(row.start) +
    ' - ' +
    (row.start.slice(0, 10) === row.end.slice(0, 10)
      ? row.end.slice(11)
      : eventDate(row.end))
  )
}
// Group adjacent readings only so interleaved programmes retain chronological order.
const runs = $derived.by(() => {
  const result: { date: string; first: Summary; rows: Summary[] }[] = []
  for (const row of sessions) {
    const date = row.start.slice(0, 10)
    const last = result.at(-1)
    if (
      last &&
      last.date === date &&
      last.first.title === row.title &&
      last.first.status === row.status &&
      last.first.type === row.type &&
      last.first.purpose === row.purpose &&
      last.first.parentId === row.parentId
    )
      last.rows.push(row)
    else result.push({ date, first: row, rows: [row] })
  }
  return result
})
</script>
{#snippet timings()}
  {#each runs as run, i (run.first.id)}
    {#if !i || runs[i - 1].date !== run.date}
      <h3 class="text-base-content/75 px-3 pt-3 pb-1 text-sm font-semibold">
        {eventDate(run.date)}
      </h3>
    {/if}
    <div class="grid gap-2 py-2 pr-3 pl-7 text-sm">
      <div class="flex flex-wrap items-center gap-x-3">
        {#if run.first.title !== label}
          <span class="min-w-0 break-words">{run.first.title}</span>
        {/if}
        <span class="text-base-content/65 text-xs"
          >{kind(run.first)} · {run.first.status}</span
        >
      </div>
      <div class="flex flex-wrap gap-2">
        {#each run.rows as row (row.id)}
          <a
            class="border-base-content/30 hover:bg-base-100 focus-visible:outline-primary rounded-md border px-3 py-1.5 text-sm tabular-nums"
            href={`/admin/events/${row.id}`}
            aria-label={`${row.title || label} · ${time(row)} · ${row.status}`}
          >
            <span
              >{row.start.slice(11)} -
              {run.date === row.end.slice(0, 10)
                ? row.end.slice(11)
                : eventDate(row.end)}</span
            >
          </a>
        {/each}
      </div>
    </div>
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
      breadcrumbs={[{ label: time({ ...first, start, end }) }]}
      footerStatus={{ label: grouped ? (open ? 'Collapse' : 'Expand') : first.status }}
    >
      {#snippet header()}
        {#if open && grouped}
          <div class="bits-index-card__header">
            <div class="bg-base-200 absolute inset-0 z-20 overflow-y-auto p-2">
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
        class="grid-cols-[minmax(0,1fr)_15rem_minmax(12rem,21%)_7rem]"
        title={label}
        {description}
        imageSrc={image ?? undefined}
      >
        {#snippet imageFallback()}
          <CalendarIcon class="text-base-content/50 size-6" />
        {/snippet}
        <div
          class="relative flex items-center justify-center gap-2 pl-4 text-center text-xs tabular-nums"
        >
          {#if grouped}
            <Chevron
              class={open
                ? 'absolute left-0 size-4 rotate-90'
                : 'absolute left-0 size-4'}
            />
          {/if}
          <div class="grid w-32 justify-items-center gap-1">
            <CalendarIcon class="text-base-content/60 size-4" aria-hidden="true" />
            <span>{eventDate(start.slice(0, 10))}</span>
            {#if start.slice(0, 10) !== end.slice(0, 10)}
              <span>to {eventDate(end.slice(0, 10))}</span>
            {/if}
          </div>
          <div class="grid w-20 justify-items-center gap-1 whitespace-nowrap">
            <ClockIcon class="text-base-content/60 size-4" aria-hidden="true" />
            <span>{start.slice(11)} - {end.slice(11)}</span>
          </div>
        </div>
        <div
          class="relative z-20 flex flex-wrap items-center justify-center gap-x-4 gap-y-1"
        >
          <StatsPips
            icon={TextIcon}
            title="Event content"
            statuses={content}
            showTitle={false}
            tooltipMode="native"
          />
          <StatsPips
            icon={TitleIcon}
            title="Title translations"
            statuses={titles}
            showTitle={false}
            tooltipMode="native"
          />
          <StatsPips
            icon={TranslationIcon}
            title="Description translations"
            statuses={descriptions}
            showTitle={false}
            tooltipMode="native"
          />
          <StatsPips
            icon={ImageIcon}
            title="Event artwork"
            statuses={media}
            showTitle={false}
            tooltipMode="native"
          />
        </div>
        <div class="bits-resource-row__status">
          <ResourceStatusBadge
            label={status[0].toUpperCase() + status.slice(1)}
            tone={tone[status]}
          />
        </div>
      </Row>
      {@render target()}
    </div>
    {#if open && grouped}
      <div
        class="bg-base-200 text-base-content border-base-content/10 mt-1 rounded-xl border px-5 pb-2"
      >
        {@render timings()}
      </div>
    {/if}
  </div>
{/if}
