<script lang="ts">
// I18N
import { m } from '#lib/i18n.js'
// DOMAIN
import { eventPageSize } from '#lib/events/indexQuery.js'
// TYPES
import type { getEventIndexPage } from '#lib/api/eventIndex.remote.js'
let {
  query,
  offset,
  onPage,
}: {
  query: ReturnType<typeof getEventIndexPage> | null
  offset: number
  onPage: (offset: number) => void
} = $props()
const statuses = $derived({
  draft: m.location_publication_draft(),
  published: m.published(),
  cancelled: m.linked_events_cancelled(),
  archived: m.location_linked_feature_archived(),
})
</script>
<section
  class="mx-auto w-full max-w-4xl px-4 py-6"
  aria-label={m.linked_events()}
  aria-busy={query?.loading}
>
  {#if query?.current}
    {@const pageData = query.current}
    <h2 class="mb-4 text-xl font-semibold">
      {m.import_data_events()} ({pageData.totalCount})
    </h2>
    {#if !pageData.totalCount}
      <p class="text-muted-foreground">{m.linked_events_empty()}</p>
    {/if}
    {#each pageData.rows as row, i (row.id)}
      {#if !i || row.past !== pageData.rows[i - 1].past}
        <h3 class="text-base-content/70 mt-5 mb-2 text-sm font-medium">
          {row.past ? m.linked_events_past() : m.linked_events_current()}
        </h3>
      {/if}
      <a
        data-event-link={row.viaFeature === undefined
          ? undefined
          : row.viaFeature
            ? 'feature'
            : 'direct'}
        href={`/admin/events/${row.id}`}
        class="border-border hover:bg-base-200 focus-visible:outline-primary flex flex-wrap items-center justify-between gap-3 border-b px-3 py-4"
      >
        <span class="min-w-0 flex-1 break-words"
          >{row.title}
          <span class="text-base-content/65 block text-sm"
            >{row.purpose
              ? row.purpose === 'pickupWindow'
                ? m.linked_events_pickup()
                : m.linked_events_dropoff()
              : row.type === 'programme'
                ? m.linked_events_programme()
                : m.linked_events_event()}
            · {statuses[row.status]}
            {#if row.viaFeature !== undefined}
              · {row.viaFeature ? m.linked_events_via() : m.linked_events_direct()}
            {/if}</span
          >
        </span>
        <span class="text-sm tabular-nums"
          >{row.start.replace('T', ' ')} –
          {row.start.slice(0, 10) === row.end.slice(0, 10)
            ? row.end.slice(11)
            : row.end.replace('T', ' ')}</span
        >
      </a>
    {/each}
    {#if pageData.totalCount > eventPageSize || offset}
      <nav class="flex justify-center gap-4 py-4" aria-label={m.linked_events_pages()}>
        {#each [-1, 1] as direction}
          <button
            type="button"
            class="disabled:opacity-40"
            disabled={direction < 0
              ? !offset
              : offset + eventPageSize >= pageData.totalCount}
            onclick={() => onPage(offset + direction * eventPageSize)}
          >
            {direction < 0 ? m.linked_events_previous() : m.linked_events_next()}
          </button>
        {/each}
      </nav>
    {/if}
  {:else if query?.error}
    <p role="alert">
      {m.bootstrap__error()}
      <button class="underline" type="button" onclick={() => query?.refresh()}>
        {m.retry()}
      </button>
    </p>
  {:else}
    {#each Array(5) as _}
      <div class="skeleton mb-2 h-20 rounded-lg"></div>
    {/each}
  {/if}
</section>
