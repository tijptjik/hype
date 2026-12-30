<script lang="ts">
// ICONS
import Store from 'virtual:icons/lucide/store'
import List from 'virtual:icons/lucide/list'
// COMPONENTS
import PlaceResultIcon from './PlaceResultIcon.svelte'
// I18N
import { getLocale, getLocaleKey, m } from '#lib/i18n.js'
// TYPES
import type { PlaceSelection } from '#lib/context/featureDraft.svelte.js'

let {
  activeIndex = $bindable(),
  term,
  onSelect,
  onPreview,
  settings,
}: {
  activeIndex: number
  term: string
  onPreview: (row: PlaceSelection | null) => void
  onSelect: (rows: PlaceSelection[], index: number) => void
  settings: boolean
} = $props()

let operatingStatus = $state<'open' | 'any'>('open')
type SearchRow = PlaceSelection & { categories: string[] }
let places = $state.raw<SearchRow[]>([])
let pending = $state(false)
let retrySearch: (() => void) | undefined
let partial = $state(false)
let more = $state(false)
let scrollBox = $state<HTMLDivElement>()
let loadNext: (() => void) | undefined
const query = $derived(term.trim())

function activate(index: number): void {
  activeIndex = index
  onPreview(places[index])
}

function display(values: Record<string, string>): string {
  return (
    values[getLocale()] ||
    values[getLocaleKey()] ||
    Object.values(values).find(Boolean) ||
    ''
  )
}

// Keep a single cursor chain per query. Late pages cannot replace a new search.
$effect(() => {
  const text = query
  const status = operatingStatus
  let current = true
  let cursor: string | undefined
  let busy = false
  const seen = new Set<string>()
  places = []
  activeIndex = -1
  onPreview(null)
  partial = false
  more = false
  pending = Boolean(text)
  if (!text) return

  const timer = setTimeout(() => void load(), 250)
  retrySearch = () => {
    partial = false
    void load()
  }
  loadNext = () => {
    if (cursor) void load()
  }
  async function load(retry = true): Promise<void> {
    if (!current || busy) return
    busy = true
    pending = true
    try {
      const { searchDraftLocations } = await import('#lib/api/draftLocation.remote.js')
      if (!current) return
      const request = searchDraftLocations({
        q: text,
        limit: 20,
        filters: { operatingStatus: status },
        cursor,
      })
      if (!current) return
      // SvelteKit retains rejected queries by argument. Re-awaiting one never hits the network.
      if (request.error && !request.loading) await request.refresh()
      const page = await request
      if (!current) return
      partial ||= page.partial
      const batch = page.rows.map(({ id, resourceReleaseId, facts }) => ({
        placeRef: { ssId: id, resourceReleaseId },
        names: facts.names,
        categories: [
          facts.searchClassification?.taxonomyPrimary,
          ...(facts.classification?.taxonomy?.hierarchy ?? []).slice().reverse(),
          facts.searchClassification?.basicCategory,
        ].filter((name): name is string => Boolean(name)),
        addresses: facts.location.address.fallbackDisplay,
        coordinates: facts.location.geometry.coordinates,
      }))
      const first = !places.length
      places = [
        ...places,
        ...batch.filter(row => {
          if (seen.has(row.placeRef.ssId)) return false
          seen.add(row.placeRef.ssId)
          return true
        }),
      ]
      if (first && places.length) activate(0)
      more = Boolean(page.nextCursor && page.nextCursor !== cursor)
      cursor = more ? (page.nextCursor ?? undefined) : undefined
    } catch (cause) {
      if (!current) return
      // Retry one interrupted read while the same query is still active.
      const statusCode = (cause as { status?: number } | null)?.status
      if (retry && (!statusCode || statusCode >= 500)) {
        await new Promise(resolve => setTimeout(resolve, 400))
        if (!current) return
        busy = false
        await load(false)
      } else partial = true
    } finally {
      busy = false
      if (current) pending = false
    }
  }
  return () => {
    current = false
    retrySearch = undefined
    loadNext = undefined
    clearTimeout(timer)
  }
})
</script>

{#if settings}
  <div class="flex shrink-0 items-center gap-2 px-4 py-2 text-sm">
    <span class="text-muted-foreground">{m.feature_search_status()}</span>
    <button
      type="button"
      class="aria-pressed:bg-raised flex min-h-11 items-center gap-2 rounded-full px-3"
      aria-pressed={operatingStatus === 'open'}
      onclick={() => (operatingStatus = 'open')}
    >
      <Store class="size-4" />{m.feature_search_operating()}
    </button>
    <button
      type="button"
      class="aria-pressed:bg-raised flex min-h-11 items-center gap-2 rounded-full px-3"
      aria-pressed={operatingStatus === 'any'}
      onclick={() => (operatingStatus = 'any')}
    >
      <List class="size-4" />{m.feature_search_any()}
    </button>
  </div>
{/if}
<div
  bind:this={scrollBox}
  data-place-list
  class="max-h-96 min-h-0 overflow-y-auto overscroll-contain"
  aria-busy={pending}
  onscroll={() => {
    if (
      more &&
      scrollBox &&
      scrollBox.scrollHeight - scrollBox.scrollTop - scrollBox.clientHeight < 96
    )
      loadNext?.()
  }}
>
  {#each places as row, index (row.placeRef?.ssId)}
    <button
      type="button"
      data-omni-result
      data-place-result
      aria-current={activeIndex === index}
      class="aria-[current=true]:bg-raised aria-[current=true]:text-primary grid min-h-16 w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1 px-5 py-3 text-left"
      onfocus={event => {
        activate(index)
        event.currentTarget.scrollIntoView({ block: 'nearest' })
      }}
      onclick={event => {
        event.stopPropagation()
        onSelect(places, index)
      }}
    >
      <span class="row-span-2"><PlaceResultIcon categories={row.categories} /></span>
      <span class="min-w-0 text-sm font-semibold break-words whitespace-normal"
        >{display(row.names)}</span
      >
      <span class="text-muted-foreground min-w-0 text-xs break-words whitespace-normal"
        >{display(row.addresses)}</span
      >
    </button>
  {/each}
  {#if pending}
    <div aria-hidden="true" class="animate-pulse space-y-2 px-5 py-4">
      <div class="bg-raised h-4 w-1/2 rounded"></div>
      <div class="bg-raised h-3 w-3/4 rounded"></div>
    </div>
  {:else if partial && !places.length}
    <div role="status" class="text-muted-foreground px-5 py-4 text-sm">
      {m.feature_start_places_failed()}
      <button
        type="button"
        class="text-primary min-h-11 px-2"
        onclick={event => {
          event.stopPropagation()
          retrySearch?.()
        }}
      >
        {m.feature_start_retry()}
      </button>
    </div>
  {:else if partial}
    <p role="status" class="text-muted-foreground px-5 py-4 text-sm">
      {m.feature_location_search_partial()}
    </p>
  {:else if query && !places.length}
    <p role="status" class="text-muted-foreground px-5 py-4 text-sm">
      {m.omni__no_results()}
    </p>
  {/if}
  {#if more && !pending}
    <button
      type="button"
      class="min-h-11 w-full text-sm"
      onclick={event => {
        event.stopPropagation()
        loadNext?.()
      }}
    >
      {m.feature_search_load_more()}
    </button>
  {/if}
</div>
{#if places.length}
  <div
    class="border-border text-muted-foreground shrink-0 border-t px-4 py-3 text-center text-sm"
    data-place-count
  >
    {places.length}{more ? '+' : ''}
  </div>
{/if}
