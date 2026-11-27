<script lang="ts">
// SVELTE
import { onDestroy, untrack } from 'svelte'
import { longPress } from './longPress'
import type { PhotoAction } from './RecordActions.svelte'
import { flip } from 'svelte/animate'
import { fly, fade, slide } from 'svelte/transition'
import { fuzzyRecordMatch } from './recordSearch'
// I18N
import { t } from './i18n'
// COMPONENTS
import Choice from './Choice.svelte'
import RecordIdentity from './RecordIdentity.svelte'
import RecordMapButtons from './RecordMapButtons.svelte'
import RecordFiltersPanel from './RecordFilters.svelte'
import { selectorIcons } from './selectorIcons'
import {
  emptyFilters,
  activeFilterCount,
  matchesRecord,
  needsDetails,
  type RecordFilters,
  type RecordFilterDetails,
} from './recordFilters'
import { accessLost } from './recordCache'
import { recorderEditor } from './api/recorderEditor.remote'
import type { RecorderEditor } from '../../../../src/lib/fieldResearch/recorderEditor'
// API
import PhotoViewer, { type ViewerPhoto } from './PhotoViewer.svelte'
import Thumbnail from './Thumbnail.svelte'
import { readRecorderPlan } from './recorderPlan'
// DOMAIN
import { value } from '../../../../src/lib/indoor/model'
import {
  recordGroups,
  recordSortFields,
  sortRecordRows,
  type IndexRow,
  type IndexView,
  type PlanFloor,
  type RecordSection,
} from './recordGroups'
// TYPES
import type {
  RecorderRecord,
  RecorderLocation,
} from '../../../../src/lib/fieldResearch/recorder'

let {
  stickyTop = 0,
  projectImageRevision,
  records,
  filterDetails = $bindable(),
  sessionUpdatedAt,
  places,
  view = $bindable(),
  filters = $bindable(),
  recordAddress,
  onedit,
  onmap,
  onactions,
  ondetail,
  pendingActions,
}: {
  stickyTop?: number
  projectImageRevision?: string | null
  filterDetails?: RecordFilterDetails
  sessionUpdatedAt: string
  records: RecorderRecord[]
  places: RecorderLocation[]
  view: IndexView
  filters: RecordFilters
  recordAddress: (record: RecorderRecord) => string
  onedit: (id: string) => void
  onmap: (id: string) => void
  ondetail: (id: string, detail: RecorderEditor | null) => void
  onactions: (row: RecorderRecord, photo?: PhotoAction) => void
  pendingActions: ReadonlyMap<string, string>
} = $props()

let photoViewer: PhotoViewer
let galleryRoot: HTMLElement

/** Walk only the photo buttons rendered by the current sort, search and expanded groups.
 * @param selected Thumbnail used to enter the viewer.
 * @returns Once the full-screen gallery has opened at the selected feature.
 */
async function openPhotos(selected: HTMLButtonElement): Promise<void> {
  const byId = new Map(rows.map(row => [row.record.id, row]))
  const photos: ViewerPhoto[] = []
  let start = -1
  for (const button of galleryRoot.querySelectorAll<HTMLButtonElement>(
    'button[data-photo-record]:enabled',
  )) {
    const row = byId.get(button.dataset.photoRecord ?? '')
    if (!row?.record.thumbnailRevision) continue
    const { record, number } = row
    const cover = row.record.thumbnailRevision
    const title = record.title || t('record_number', { number })
    const feature = { id: record.featureId ?? record.id, title }
    const revisions = [
      cover,
      ...(record.photoRevisions ?? []).filter(id => id !== cover),
    ]
    if (button === selected) start = photos.length
    for (const [i, revision] of revisions.entries()) {
      photos.push({
        button,
        revision,
        feature,
        onactions: onremoved => onactions(record, { name: title, revision, onremoved }),
        name: i ? title + ' · ' + t('saved_photo', { number: i + 1 }) : title,
        useThumbnail: i === 0,
      })
    }
  }
  await photoViewer.openGallery(photos, start)
}
let sortDialog: HTMLDialogElement
let filterDialog: HTMLDialogElement
let toolbarLabel = $state('')
let labelTimer: ReturnType<typeof setTimeout> | undefined
/** Show the resulting mode beside the controls, then fade after two seconds.
 * @param label Current selection. @returns Nothing.
 */
function announceMode(label: string): void {
  clearTimeout(labelTimer)
  toolbarLabel = label
  labelTimer = setTimeout(() => {
    toolbarLabel = ''
  }, 2000)
}
let filterOpen = $state(false)
let draftSort = $state<IndexView['sort']>('update_time')
let draftAscending = $state(false)
let draftFilters = $state(emptyFilters())
const activeCount = $derived(activeFilterCount(filters))
const draftCount = $derived(activeFilterCount(draftFilters))
let searchOpen = $state(Boolean(view.search))
const layouts = ['card', 'list', 'grid'] as const
let detailLoading = $state(false)
let detailFailure = $state('')
let floorsLoading = $state(false)

/** @returns Whether the index is still resolving details or floor labels for the current view. */
export function isLoading(): boolean {
  return detailLoading || floorsLoading
}
// Versioned indexes can reuse a completed catalogue after returning from a map or editor.
const detailSource = $derived.by(() => {
  const linked = records.filter(row => row.featureId)
  if (linked.some(row => !row.updatedAt && !row.actionRevision)) return records
  return JSON.stringify([
    sessionUpdatedAt,
    linked.map(row => [
      row.id,
      row.featureId,
      row.updatedAt,
      row.actionRevision?.revisionId,
      row.actionRevision?.version,
      row.archived,
    ]),
  ])
})
const details = $derived(filterDetails?.records ?? new Map<string, RecorderEditor>())
let attemptedSource = $state.raw<RecordFilterDetails['source']>()

/** @returns Whether the current index still needs its background filter read. */
export function needsFilterPreload(): boolean {
  return (
    attemptedSource !== detailSource &&
    (!filterDetails?.complete || filterDetails.source !== detailSource)
  )
}

let generation = 0
onDestroy(() => {
  generation++
  clearTimeout(labelTimer)
})
/** Load the configured fields and saved values once for this index, sharing work with the open sheet.
 * @param retry Whether to retry a previous failure.
 * @returns After publishing the completed catalogue for the current records.
 */
export async function loadDetails(retry = false): Promise<void> {
  if (!needsFilterPreload() && !(retry && detailFailure && !detailLoading)) return
  const source = detailSource
  attemptedSource = source
  const token = ++generation
  detailLoading = true
  detailFailure = ''
  const result = new Map<string, RecorderEditor>()
  const stamps = new Map<string, string | RecorderRecord>()
  const prior = filterDetails
  const pending = records.filter(row => {
    if (!row.featureId) return false
    const stamp =
      row.updatedAt || row.actionRevision
        ? JSON.stringify([
            row.featureId,
            row.updatedAt,
            row.actionRevision,
            row.archived,
          ])
        : row
    stamps.set(row.id, stamp)
    const cached = prior?.records.get(row.id)
    if (
      cached &&
      prior?.sessionUpdatedAt === sessionUpdatedAt &&
      prior.stamps.get(row.id) === stamp
    ) {
      result.set(row.id, cached)
      return false
    }
    return true
  })
  const queue = pending.values()
  let failed = false
  // Read metadata for the entire session, independent of visible rows and scroll position.
  // Bound concurrent editor reads while loading persisted values for the filter catalogue.
  await Promise.all(
    Array.from({ length: Math.min(4, pending.length) }, async () => {
      while (token === generation && source === detailSource) {
        const row = queue.next().value
        if (!row) break
        try {
          const query = recorderEditor(row.id)
          await query.refresh()
          const detail = await query
          if (token === generation && source === detailSource) {
            ondetail(row.id, detail)
            result.set(row.id, detail)
          }
        } catch (cause) {
          failed = true
          if (token === generation && source === detailSource && accessLost(cause))
            ondetail(row.id, null)
        }
      }
    }),
  )
  if (token === generation) {
    detailLoading = false
    if (source === detailSource) {
      filterDetails = {
        source,
        records: result,
        stamps,
        sessionUpdatedAt,
        complete: !failed,
      }
      if (failed) detailFailure = t('load_failed_records')
    }
  }
}
$effect(() => {
  detailSource
  if (filterOpen || needsDetails(filters)) untrack(() => void loadDetails())
})
function openSheet(dialog: HTMLDialogElement): void {
  dialog.showModal()
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    dialog.animate(
      [{ transform: 'translateY(100%)' }, { transform: 'translateY(0)' }],
      { duration: 180, easing: 'ease-out' },
    )
}
let rows = $derived.by(() => {
  const numbered = records.map((record, i) => ({ record, number: i + 1 }))
  const visible = numbered.filter(
    ({ record }) =>
      matchesRecord(record, details.get(record.id), filters) &&
      fuzzyRecordMatch(view.search ?? '', [
        record.title,
        recordAddress(record),
        record.description,
      ]),
  )
  return sortRecordRows(visible, places, view)
})
let plans = $state.raw(new Map<string, Map<string, PlanFloor>>())
$effect(() => {
  if (view.mode !== 'floor') return
  const releases = new Map<string, string>()
  for (const { pin } of records) {
    if (pin?.realm === 'interior') releases.set(pin.hash, pin.mapId)
  }
  const controller = new AbortController()
  // Read each pinned release once per view, sequentially to limit memory on the phone.
  async function loadFloors() {
    for (const [hash, id] of releases) {
      if (controller.signal.aborted) return
      if (plans.has(hash)) continue
      try {
        const plan = await readRecorderPlan({ id, hash }, controller.signal)
        if (!plan || controller.signal.aborted) continue
        const levels = new Map<string, PlanFloor>()
        for (const { properties } of plan.data.level_polygon.features) {
          levels.set(value(properties, 'level_id'), {
            label:
              value(properties, 'level_name_en') ||
              value(properties, 'level_name_zh') ||
              value(properties, 'level_short_name_en'),
            ordinal:
              typeof properties.level_ordinal === 'number'
                ? properties.level_ordinal
                : undefined,
          })
        }
        plans = new Map(plans).set(hash, levels)
      } catch {
        // Keep every record accessible even when its immutable drawing is unavailable.
      }
    }
  }
  floorsLoading = true
  untrack(
    () =>
      void loadFloors().finally(() => {
        if (!controller.signal.aborted) floorsLoading = false
      }),
  )
  return () => {
    controller.abort()
    floorsLoading = false
  }
})
let buildings = $derived(
  view.mode === 'all' ? [] : recordGroups(rows, places, view.mode === 'floor', plans),
)
let sections = $derived(buildings.flatMap(b => [b.key, ...b.floors.map(f => f.key)]))
let closed = $derived(new Set(view.collapsed))
let allClosed = $derived(sections.length > 0 && sections.every(key => closed.has(key)))
const thumbnailSizes = {
  list: 'size-8',
  card: 'size-16',
  grid: 'aspect-square w-full',
} as const
const toolbarButton =
  'grid h-11 w-full min-w-0 place-items-center rounded-lg disabled:cursor-default disabled:opacity-35'
const modes = ['all', 'building', 'floor'] as const
const modeLabels = {
  all: 'ungrouped_records',
  building: 'building',
  floor: 'building_and_floor',
} as const
function toggle(key: string): void {
  view.collapsed = closed.has(key)
    ? view.collapsed.filter(id => id !== key)
    : [...view.collapsed, key]
}
</script>

{#snippet cards(items: IndexRow[])}
  <ol class={['grid gap-2', view.layout === 'grid' && 'grid-cols-3']}>
    {#each items as { record: row, number } (row.id)}
      {@const address = recordAddress(row)}
      {@const tags = row.identifierTags ?? []}
      {@const label = row.title || t('record_number', { number })}
      <li
        animate:flip={{ duration: 180 }}
        in:fly={{ y: 12, duration: 180 }}
        class={[
          'bg-panel relative overflow-hidden rounded-2xl',
          row.thumbnailRevision &&
            (view.layout === 'grid'
              ? 'flex flex-col gap-3 p-2'
              : view.layout === 'list'
                ? 'flex items-center gap-3 py-2 pr-14 pl-3'
                : 'flex items-center gap-3 py-3 pr-14 pl-4'),
        ]}
      >
        {#if row.thumbnailRevision}
          <button
            type="button"
            aria-haspopup="dialog"
            data-photo-record={row.id}
            aria-label={t('view_photo', { name: label })}
            class={[
              'relative z-1 shrink-0 rounded-lg',
              thumbnailSizes[view.layout ?? 'card'],
            ]}
            disabled={pendingActions.has(row.id)}
            use:longPress={() =>
              onactions(row, { name: label, revision: row.thumbnailRevision! })}
            onclick={event => openPhotos(event.currentTarget)}
          >
            <Thumbnail
              revision={row.thumbnailRevision}
              alt=""
              class="size-full rounded-lg"
            />
          </button>
        {/if}
        <button
          type="button"
          class={[
            'flex gap-3 text-left',
            row.thumbnailRevision
              ? 'min-w-0 flex-1 items-center after:absolute after:inset-0'
              : view.layout === 'grid'
                ? 'w-full flex-col p-2'
                : view.layout === 'list'
                  ? 'min-h-12 w-full items-center py-2 pr-14 pl-3'
                  : 'min-h-16 w-full items-center py-3 pr-14 pl-4',
          ]}
          aria-label={tags.length ? [address, ...tags].join(' · ') : label}
          disabled={pendingActions.has(row.id)}
          use:longPress={() => onactions(row)}
          onclick={() => onedit(row.id)}
        >
          {#if !row.thumbnailRevision}
            <Thumbnail
              project
              revision={projectImageRevision}
              alt={t('no_photo')}
              class={['shrink-0 rounded-lg', thumbnailSizes[view.layout ?? 'card']]}
            />
          {/if}
          {#if view.layout === 'grid'}
            <span class="w-full text-sm font-medium break-words">{label}</span>
          {:else}
            <RecordIdentity
              {address}
              {tags}
              title={label}
              realm={row.spatialRealm}
              archived={row.archived}
            />
          {/if}
        </button>
        {#if view.layout !== 'grid'}
          <div class="absolute top-1 right-1">
            <RecordMapButtons
              locator={Boolean(row.locationId && row.spatialRealm)}
              onlocator={() => onmap(row.id)}
            />
          </div>
        {/if}
      </li>
    {:else}
      <li class="text-muted">
        {t(records.length ? 'no_matching_records' : 'no_records_yet')}
      </li>
    {/each}
  </ol>
{/snippet}

{#snippet header(section: RecordSection, floor: boolean)}
  <svelte:element this={floor ? 'h4' : 'h3'}>
    <button
      type="button"
      aria-expanded={!closed.has(section.key)}
      onclick={() => toggle(section.key)}
      class={[
        'flex min-h-11 w-full items-center gap-2 text-left',
        floor ? 'text-muted text-sm' : 'border-line border-t font-semibold',
      ]}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        class={['size-4 shrink-0', !closed.has(section.key) && 'rotate-90']}
      >
        <path d="m9 5 7 7-7 7" />
      </svg>
      <svg
        aria-hidden="true"
        class="size-5 shrink-0"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.7"
      >
        <path d={floor ? selectorIcons.layer : selectorIcons.building} />
      </svg>
      <span class="min-w-0 flex-1 break-words">{section.label}</span>
      <span class="text-muted px-1 font-mono text-xs">{section.rows.length}</span>
    </button>
  </svelte:element>
{/snippet}

{#snippet toolIcon(path: string, flip = false)}
  <svg
    aria-hidden="true"
    class={['size-5', flip && 'rotate-180']}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path d={path} />
  </svg>
{/snippet}

<div class="bg-canvas @container sticky z-10 grid py-1" style:top={stickyTop + 'px'}>
  <fieldset
    aria-label={t('record_controls')}
    class="text-muted grid min-w-0 grid-cols-6 items-center @min-[22rem]:grid-cols-[minmax(0,1fr)_repeat(6,2.75rem)]"
  >
    <span
      class="order-last col-span-full min-h-4 min-w-0 text-left text-xs leading-tight @min-[22rem]:order-first @min-[22rem]:col-span-1"
      aria-live="polite"
    >
      {#if toolbarLabel}
        <span out:fade={{ duration: 150 }}>{toolbarLabel}</span>
      {/if}
    </span>
    <button
      type="button"
      class={toolbarButton}
      aria-label={t('record_view', { mode: t(view.layout ?? 'card') })}
      onclick={() => {
        view.layout =
          layouts[(layouts.indexOf(view.layout ?? 'card') + 1) % layouts.length]
        announceMode(
          view.layout === 'grid' ? 'Grid' : view.layout === 'list' ? 'List' : 'Card',
        )
      }}
    >
      {@render toolIcon(
        view.layout === 'grid'
          ? 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'
          : view.layout === 'list'
            ? 'M3 5h18M3 12h18M3 19h18'
            : 'M3 3h18v7H3zM3 14h18v7H3z',
      )}
    </button>
    <button
      type="button"
      aria-label={t('group_records', { mode: t(modeLabels[view.mode]) })}
      onclick={() => {
        view.mode = modes[(modes.indexOf(view.mode) + 1) % modes.length]
        announceMode(
          view.mode === 'floor'
            ? 'Building + Floor'
            : view.mode === 'building'
              ? 'Building'
              : 'Ungrouped',
        )
      }}
      class={toolbarButton}
    >
      {@render toolIcon('M3 4h6v5H3zM15 15h6v5h-6zM3 15h6v5H3zM6 9v3h12v3M6 12v3')}
    </button>
    <button
      type="button"
      class={toolbarButton}
      disabled={!sections.length}
      aria-label={t(allClosed ? 'expand_sections' : 'collapse_sections')}
      title={t(allClosed ? 'expand_sections' : 'collapse_sections')}
      onclick={() => {
        const visible = new Set(sections)
        view.collapsed = allClosed
          ? view.collapsed.filter(key => !visible.has(key))
          : [...new Set([...view.collapsed, ...sections])]
      }}
    >
      {@render toolIcon(
        allClosed ? 'm6 8 6-5 6 5M6 16l6 5 6-5' : 'm6 3 6 5 6-5M6 21l6-5 6 5',
      )}
    </button>
    <button
      type="button"
      aria-label={t('filters')}
      aria-describedby={activeCount ? 'applied-filter-count' : undefined}
      aria-haspopup="dialog"
      class={[toolbarButton, 'relative']}
      onclick={() => {
        draftFilters = structuredClone($state.snapshot(filters))
        filterOpen = true
        openSheet(filterDialog)
      }}
    >
      {@render toolIcon('M3 5h18M6 12h12M9 19h6')}
      {#if activeCount}
        <span id="applied-filter-count" class="sr-only"
          >{t('active_filters', { count: activeCount })}</span
        >
        <span
          aria-hidden="true"
          class="bg-accent text-on-accent absolute top-0.5 right-0.5 grid min-w-4 place-items-center rounded-full px-1 text-[0.65rem] leading-4 font-semibold"
          >{activeCount}</span
        >
      {/if}
    </button>
    <button
      type="button"
      aria-label={t('sort_records')}
      aria-haspopup="dialog"
      onclick={() => {
        draftSort = view.sort
        draftAscending = view.ascending
        openSheet(sortDialog)
      }}
      class={toolbarButton}
    >
      {@render toolIcon('M7 3v18m-4-4 4 4 4-4M13 5h8m-8 6h6m-6 6h4', view.ascending)}
    </button>
    <button
      type="button"
      class={toolbarButton}
      aria-label={t('search_records')}
      aria-expanded={searchOpen}
      onclick={() => {
        searchOpen = !searchOpen
      }}
    >
      {@render toolIcon('M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Zm-2 5.5 5 5')}
    </button>
  </fieldset>
  {#if searchOpen}
    <div
      class="pt-1"
      transition:slide={{
        duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 0
          : 180,
      }}
    >
      <input
        type="search"
        aria-label={t('search_records')}
        placeholder={t('search_records')}
        class="border-line bg-panel min-h-12 w-full rounded-xl border px-3"
        value={view.search ?? ''}
        oninput={event => (view.search = event.currentTarget.value)}
      >
    </div>
  {/if}
</div>
<div bind:this={galleryRoot} class="contents">
  {#if needsDetails(filters) && detailLoading && !details.size}
    <div
      role="status"
      aria-label={t('loading_records')}
      class="bg-panel h-40 animate-pulse rounded-xl"
    ></div>
  {:else if needsDetails(filters) && detailFailure}
    <p role="alert">{detailFailure}</p>
  {:else if view.mode === 'all' || !rows.length}
    {@render cards(rows)}
  {:else}
    {#each buildings as building (building.key)}
      <section>
        {@render header(building, false)}
        {#if !closed.has(building.key)}
          {#if view.mode === 'building'}
            {@render cards(building.rows)}
          {:else}
            <div class="border-line ml-2 grid gap-1 border-l pl-3">
              {#each building.floors as floor (floor.key)}
                <section>
                  {@render header(floor, true)}
                  {#if !closed.has(floor.key)}
                    {@render cards(floor.rows)}
                  {/if}
                </section>
              {/each}
            </div>
          {/if}
        {/if}
      </section>
    {/each}
  {/if}
</div>

<dialog
  closedby="any"
  bind:this={sortDialog}
  aria-labelledby="sort-title"
  class="border-line bg-panel text-ink fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[85dvh] w-full max-w-lg overflow-hidden rounded-t-2xl border pb-[env(safe-area-inset-bottom)] backdrop:bg-black/60 open:flex open:flex-col"
>
  <div
    class="bg-panel sticky top-0 z-10 flex items-center justify-between gap-3 px-4 pt-4 pb-3"
  >
    <h2 id="sort-title" class="text-xl font-semibold">{t('sort_records')}</h2>
    <button
      type="button"
      class="grid size-11 place-items-center text-xl"
      aria-label={t('close')}
      onclick={() => sortDialog.close()}
    >
      ×
    </button>
  </div>
  <div class="grid min-h-0 gap-4 overflow-y-auto overscroll-contain px-4 pb-4">
    <Choice
      label={t('sort_by')}
      value={draftSort}
      options={recordSortFields.map(value => ({
        value,
        label: t(value),
        path: selectorIcons[value === 'street_address' ? 'location' : value],
      }))}
      onchange={value => {
        const field = recordSortFields.find(key => key === value)
        if (field) draftSort = field
      }}
    />
    <Choice
      label={t('sort_direction')}
      value={draftAscending ? 'ascending' : 'descending'}
      options={(['ascending', 'descending'] as const).map(value => ({
        value,
        label: t(value),
        path: selectorIcons[value],
      }))}
      onchange={value => (draftAscending = value === 'ascending')}
    />
  </div>
  <div class="border-line grid shrink-0 grid-cols-2 gap-2 border-t px-4 py-2">
    <button
      type="button"
      class="border-line min-h-12 rounded-xl border"
      onclick={() => sortDialog.close()}
    >
      {t('cancel')}
    </button>
    <button
      type="button"
      class="bg-accent text-on-accent min-h-12 rounded-xl font-semibold"
      onclick={() => {
        view.sort = draftSort
        view.ascending = draftAscending
        sortDialog.close()
      }}
    >
      {t('apply')}
    </button>
  </div>
</dialog>
<dialog
  closedby="any"
  bind:this={filterDialog}
  onclose={() => (filterOpen = false)}
  aria-labelledby="filter-title"
  class="border-line bg-panel text-ink fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[85dvh] w-full max-w-lg overflow-hidden rounded-t-2xl border pb-[env(safe-area-inset-bottom)] backdrop:bg-black/60 open:flex open:flex-col"
>
  <div class="bg-panel flex shrink-0 items-center justify-between gap-3 px-4 pt-4 pb-3">
    <h2 id="filter-title" class="text-xl font-semibold">{t('filters')}</h2>
    <button
      type="button"
      class="grid size-11 place-items-center text-xl"
      aria-label={t('close')}
      onclick={() => filterDialog.close()}
    >
      ×
    </button>
  </div>
  <div class="min-h-0 overflow-y-auto overscroll-contain px-4 pb-4">
    <RecordFiltersPanel
      bind:filters={draftFilters}
      details={[...details.values()]}
      loading={detailLoading}
      failure={detailFailure}
      onretry={() => void loadDetails(true)}
    />
  </div>
  {#if draftCount || activeCount}
    <div
      class="border-line bg-panel grid shrink-0 grid-cols-2 gap-2 border-t px-4 py-2"
      transition:fly={{
        y: '100%',
        opacity: 1,
        duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 0
          : 160,
      }}
    >
      <button
        type="button"
        class="border-line min-h-12 w-full rounded-xl border"
        disabled={!draftCount}
        onclick={() => (draftFilters = emptyFilters())}
      >
        {t('clear_filters')}
      </button>
      <button
        type="button"
        class="bg-accent text-on-accent min-h-12 rounded-xl font-semibold"
        onclick={() => {
          filters = draftFilters
          filterDialog.close()
        }}
      >
        {t('apply')}
      </button>
    </div>
  {/if}
</dialog>
<PhotoViewer bind:this={photoViewer} />
