<script lang="ts">
// COMPONENTS
import PlaceResultIcon from './PlaceResultIcon.svelte'
// I18N
import { getLocale, getLocaleKey, m } from '#lib/i18n.js'
// TYPES
import type { PlaceSelection } from '#lib/context/featureDraft.svelte.js'

let {
  term,
  onSelect,
  onPreview,
  settings,
}: {
  term: string
  onPreview: (row: PlaceSelection | null) => void
  onSelect: (rows: PlaceSelection[], index: number) => void
  settings: boolean
} = $props()

let establishments = $state(true)
let buildings = $state(true)
type SearchRow = PlaceSelection & { categories?: string[] }
let places = $state.raw<SearchRow[]>([])
let sites = $state.raw<SearchRow[]>([])
const rows = $derived([...places, ...sites])
let start = $state(0)
const visible = $derived(rows.slice(start, start + 6))
let pending = $state(0)
let partial = $state(false)
const query = $derived(term.trim())

function display(values: Record<string, string>): string {
  return (
    values[getLocale()] ||
    values[getLocaleKey()] ||
    Object.values(values).find(Boolean) ||
    ''
  )
}

// Each provider can render independently. Ignore late responses after editing or leaving search.
$effect(() => {
  const text = query
  const includePlaces = establishments
  const includeBuildings = buildings
  const locale = getLocaleKey()
  let current = true
  start = 0
  onPreview(null)
  places = []
  sites = []
  partial = false
  pending = text ? Number(includePlaces) + Number(includeBuildings) : 0
  if (!text) return

  const timer = setTimeout(() => {
    if (includePlaces) void loadPlaces()
    if (includeBuildings) void loadBuildings()
  }, 250)

  async function loadPlaces(): Promise<void> {
    try {
      const { searchDraftLocations } = await import('#lib/api/draftLocation.remote.js')
      if (!current) return
      const page = await searchDraftLocations({ q: text, limit: 20 })
      if (!current) return
      partial ||= page.partial
      places = page.rows.map(({ id, resourceReleaseId, facts }) => ({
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
    } catch {
      if (current) partial = true
    } finally {
      if (current) pending--
    }
  }

  async function loadBuildings(): Promise<void> {
    try {
      const { searchBuildingNames } = await import('#lib/locations/buildingSearch.js')
      const { getAddressDisplay } = await import('#lib/addresses/featureAddress.js')
      if (!current) return
      const rows = await searchBuildingNames(text, locale, () => current, {
        candidateLimit: 5,
      })
      if (!current) return
      sites = rows.flatMap(({ names, address }) =>
        address.coordinates
          ? [
              {
                names,
                address,
                coordinates: address.coordinates,
                addresses: {
                  en: getAddressDisplay(address, 'en'),
                  zhHant: getAddressDisplay(address, 'zhHant'),
                  zhHans: getAddressDisplay(address, 'zhHans'),
                },
              },
            ]
          : [],
      )
    } catch {
      if (current) partial = true
    } finally {
      if (current) pending--
    }
  }

  return () => {
    current = false
    clearTimeout(timer)
  }
})
</script>

{#if settings}
  <div class="flex shrink-0 flex-wrap gap-4 px-5 py-3 text-sm">
    <label class="flex items-center gap-2"
      ><input
        type="checkbox"
        bind:checked={establishments}
        disabled={!buildings}
      >{m.location_type_establishments()}</label
    >
    <label class="flex items-center gap-2"
      ><input
        type="checkbox"
        bind:checked={buildings}
        disabled={!establishments}
      >{m.location_type_buildings()}</label
    >
  </div>
{/if}
<div class="min-h-0 overflow-y-auto overscroll-contain" aria-busy={pending > 0}>
  {#each [
    {
      label: m.location_type_establishments(),
      rows: visible.filter(row => places.includes(row)),
    },
    {
      label: m.location_type_buildings(),
      rows: visible.filter(row => sites.includes(row)),
    },
  ] as section}
    {#if section.rows.length}
      <h3 class="text-muted-foreground px-5 pt-3 text-xs font-semibold uppercase">
        {section.label}
      </h3>
      {#each section.rows as row}
        <button
          type="button"
          data-omni-result
          data-place-result
          class="hover:bg-raised focus:bg-raised grid w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1 px-5 py-3 text-left"
          onfocus={() => onPreview(row)}
          onclick={event => {
            event.stopPropagation()
            onSelect(rows, rows.indexOf(row))
          }}
        >
          <span class="text-muted-foreground row-span-2">
            <PlaceResultIcon categories={row.categories} />
          </span>
          <span class="min-w-0 text-sm font-semibold break-words whitespace-normal"
            >{display(row.names)}</span
          >
          <span
            class="text-muted-foreground min-w-0 text-xs break-words whitespace-normal"
            >{display(row.addresses)}</span
          >
        </button>
      {/each}
    {/if}
  {/each}
  {#if pending}
    <div aria-hidden="true" class="animate-pulse space-y-2 px-5 py-4">
      <div class="bg-raised h-4 w-1/2 rounded"></div>
      <div class="bg-raised h-3 w-3/4 rounded"></div>
    </div>
  {:else if partial}
    <p role="status" class="text-muted-foreground px-5 py-4 text-sm">
      {m.feature_location_search_partial()}
    </p>
  {:else if query && !places.length && !sites.length}
    <p role="status" class="text-muted-foreground px-5 py-4 text-sm">
      {m.omni__no_results()}
    </p>
  {/if}
</div>
{#if rows.length > 6}
  <div
    class="border-border flex shrink-0 items-center justify-between border-t px-4 text-sm"
  >
    <button
      type="button"
      class="min-h-11 px-2 disabled:opacity-40"
      disabled={!start}
      onclick={() => {
        start -= 6
        onPreview(null)
      }}
    >
      {m.linked_events_previous()}
    </button>
    <span>{start + 1}–{start + visible.length} / {rows.length}</span>
    <button
      type="button"
      class="min-h-11 px-2 disabled:opacity-40"
      disabled={start + 6 >= rows.length}
      onclick={() => {
        start += 6
        onPreview(null)
      }}
    >
      {m.linked_events_next()}
    </button>
  </div>
{/if}
