<script lang="ts">
// SVELTE
import { goto } from '$app/navigation'
import { onDestroy } from 'svelte'
// CONTEXT
import { getAdminCtx } from '#lib/context/admin.svelte.js'
import { getHeaderCtrl } from '#lib/context/header.svelte.js'
// API
import { eventCreationProjects } from '#lib/api/event.remote.js'
import { getEventIndexPage } from '#lib/api/eventIndex.remote.js'
import { refreshRemoteQuery } from '#lib/remote/index.js'
// BITS
import ResourceIndex from '#lib/bits/patterns/resource/resourceIndex/ResourceIndex.svelte'
import EventIndexItem from '#lib/bits/patterns/events/EventIndexItem.svelte'
import EventDateFilters from '#lib/bits/patterns/events/EventDateFilters.svelte'
import EventIndexControls from '#lib/bits/patterns/events/EventIndexControls.svelte'
// ICONS
import CalendarIcon from 'virtual:icons/proicons/calendar'
// DOMAIN
import { eventPageSize, type EventFilters } from '#lib/events/indexQuery.js'

const admin = getAdminCtx()
const header = getHeaderCtrl()
admin.setResourceType(false)
const destinations = $derived(
  eventCreationProjects({ meta: { ...admin.view.resources.queryMeta } }),
)
// Ignore retired UI criteria in long-lived admin sessions, including the badge.
const filters = $derived({ ...admin.eventFilters, purpose: undefined } as EventFilters)
const prisms = $derived(admin.view.scope.prisms)
const key = $derived(JSON.stringify([filters, prisms, admin.view.resources.queryMeta]))
let layout = $state<'card' | 'table'>('table')
let visible = $state(true)
const request = $derived({
  prisms,
  filters,
  meta: { ...admin.view.resources.queryMeta },
})
const query = $derived(getEventIndexPage({ ...request, offset: 0 }))
const result = $derived(query.current)
type Summary = NonNullable<typeof result>['rows'][number]
let more = $state.raw<{
  key: string
  rows: Summary[]
  offset: number
  groupCount: number
} | null>(null)
let pending = $state(false)
let failed = $state(false)
let expanded = $state<string[]>([])
const appended = $derived(more?.key === key ? more : null)
const hasMore = $derived(
  (appended?.offset ?? eventPageSize) <
    (appended?.groupCount ?? result?.groupCount ?? 0),
)
$effect(() => {
  key
  more = null
  failed = false
  expanded = []
})

/** Append the next group page while keeping settled rows mounted.
 * @returns Resolves after discarding stale responses or updating the active scope.
 */
async function loadMore(): Promise<void> {
  if (pending || !hasMore) return
  const signature = key
  const offset = appended?.offset ?? eventPageSize
  pending = true
  failed = false
  try {
    const next = await refreshRemoteQuery(getEventIndexPage({ ...request, offset }))
    if (signature !== key) return
    more = {
      key,
      rows: [...(appended?.rows ?? []), ...next.rows],
      offset: offset + eventPageSize,
      groupCount: next.groupCount,
    }
  } catch {
    if (signature === key) failed = true
  } finally {
    pending = false
  }
}

// An expanded Feature owns compact timing links within its virtual row or card.
const groups = $derived.by(() => {
  const grouped = new Map<string, Summary[]>()
  const seen = new Set<string>()
  for (const row of [...(result?.rows ?? []), ...(appended?.rows ?? [])]) {
    if (seen.has(row.id)) continue
    seen.add(row.id)
    const id = row.featureId ? 'feature:' + row.featureId : 'event:' + row.id
    const members = grouped.get(id)
    if (members) members.push(row)
    else grouped.set(id, [row])
  }
  return Array.from(grouped, ([id, members]) => ({ id, members }))
})
const count = $derived(result?.totalCount ?? null)

/** Keep pagination and the navigation badge aligned with the active filters.
 * @param next Complete filter state
 * @returns Nothing
 */
function change(next: EventFilters): void {
  admin.eventFilters = next
}

$effect(() => {
  header.setHeaderForIndex('Events', CalendarIcon, {
    showNew: Boolean(destinations.current?.length),
    showFilter: true,
    showViewActions: true,
    showLayoutToggle: true,
    showControlBarToggle: true,
  })
  header.setCreateAction(() => void goto('/admin/events/new'))
  header.clearControlBar()
  header.clearFooter()
  header.setViewActionContent(EventDateFilters, { filters, change })
  header.setSearch({
    query: filters.q ?? '',
    placeholder: 'Search events',
    indexControls: {
      layout,
      visible,
      toggleLayout: () => (layout = layout === 'card' ? 'table' : 'card'),
      toggleFilters: () => (visible = !visible),
    },
    onFilter: value => change({ ...filters, q: value.trim().slice(0, 240) }),
  })
})
$effect(() => {
  admin.eventIndexCount = count
})
onDestroy(() => {
  admin.eventIndexCount = null
  header.setCreateAction(null)
  header.setViewActionContent(null, {})
  header.setSearch(null)
  header.clearControlBar()
})
</script>

<section
  class="flex min-h-0 flex-1 flex-col"
  aria-label="Events"
  aria-busy={query.loading}
>
  {#if visible}
    <div class="bits-theme bg-base-200 px-4">
      <EventIndexControls {filters} {count} {change} />
    </div>
  {/if}
  {#if query.error}
    <div class="p-6 text-center">
      Could not load events.
      <button type="button" class="underline" onclick={() => query.refresh()}>
        Retry
      </button>
    </div>
  {:else if result && !result.totalCount}
    <p class="text-base-content/65 p-8 text-center">No events match your selection.</p>
  {:else}
    {#key key}
      <ResourceIndex
        entities={groups}
        {layout}
        isInitialised={!!result}
        hasMore={hasMore && !failed}
        isLoadingMore={pending}
        onNearEnd={() => void loadMore()}
      >
        {#snippet row(entity, index)}
          {@render item(entity, index, false)}
        {/snippet}
        {#snippet card(entity, index)}
          {@render item(entity, index, true)}
        {/snippet}
      </ResourceIndex>
    {/key}
    {#if failed}
      <button type="button" class="py-2 underline" onclick={() => void loadMore()}>
        Retry loading more events
      </button>
    {/if}
  {/if}
</section>

{#snippet item(entity: (typeof groups)[number], index: number, card: boolean)}
  <EventIndexItem
    {entity}
    {index}
    {card}
    open={expanded.includes(entity.id)}
    toggle={() =>
      (expanded = expanded.includes(entity.id)
        ? expanded.filter(id => id !== entity.id)
        : [...expanded, entity.id])}
  />
{/snippet}
