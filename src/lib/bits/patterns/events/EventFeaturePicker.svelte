<script lang="ts">
// SVELTE
import { goto } from '$app/navigation'
import { untrack } from 'svelte'
// CONTEXT
import { getAdminCtx } from '#lib/context/admin.svelte.js'
// API
import { eventVenues } from '#lib/api/event.remote.js'
// DOMAIN
import { eventSetupUrl } from '#lib/events/onboarding.js'
import { eventContent, localMinute, type EventContent } from '#lib/events/model.js'
// COMPONENTS
import EventEditor from './EventEditor.svelte'
// ICONS
import PlusIcon from 'virtual:icons/proicons/add'
import ArrowRight from 'virtual:icons/lucide/arrow-right'

type Venue = { id: string; title: string }
let {
  map,
  selected,
}: {
  map: { layerId: string; projectId: string; organisationId: string; name: string }
  selected: Venue[]
} = $props()
let choices = $state<Venue[]>(untrack(() => [...selected]))
const admin = getAdminCtx()
let search = $state('')
const results = $derived(
  eventVenues({
    projectId: map.projectId,
    layerId: map.layerId,
    search: search.trim(),
  }),
)
const ids = $derived(choices.map(row => row.id))
let editor = $state<{ id: string; initial: EventContent } | null>(null)

/** Defer creation until the calendar form is saved.
 * @returns Nothing
 */
function continueToForm(): void {
  if (!choices.length) return
  const date = localMinute().slice(0, 10)
  const initial = eventContent.parse({
    type: 'event',
    status: 'draft',
    featureIds: ids,
    start: `${date}T18:00`,
    end: `${date}T19:00`,
    translations: { en: { title: 'New event' } },
  })
  initial.translations.en.title = ''
  editor = { id: crypto.randomUUID(), initial }
}
</script>

<div class="flex min-h-0 flex-1 flex-col overflow-y-auto p-8">
  <div
    class="bg-panel border-border mx-auto my-auto w-full max-w-3xl rounded-2xl border shadow-sm"
  >
    <nav
      aria-label="Event setup"
      class="border-border flex items-center gap-3 border-b px-8 py-4 text-sm"
    >
      <a class="text-primary hover:underline" href="/admin/events/new">{map.name}</a>
      <ArrowRight class="size-4" />
      <button type="button" disabled={!editor} onclick={() => (editor = null)}>
        Features ({choices.length})
      </button>
      {#if editor}
        <ArrowRight class="size-4" />Event details
      {/if}
    </nav>
    {#if editor}
      <EventEditor
        id={editor.id}
        projectId={map.projectId}
        initial={editor.initial}
        revisionId={null}
        manager
        publisher
        selectedVenues={choices}
        close={() => (editor = null)}
        saved={async () => {
          if (!editor) return
          void admin.eventCountQuery.refresh().catch(() => {})
          await goto(`/admin/events/${editor.id}`, { replace: true })
        }}
      />
    {:else}
      <section class="grid gap-4 p-8">
        <h2 class="text-3xl font-semibold tracking-tight">
          Which features host this event?
        </h2>
        <label class="text-muted-foreground grid gap-2 text-sm"
          >Choose one or more features on this map.
          <input
            type="search"
            class="bg-panel text-base-content border-border focus-visible:outline-primary rounded-lg border p-3"
            aria-label="Search features"
            placeholder="Search by name or ID"
            maxlength="120"
            bind:value={search}
          >
        </label>
        {#if choices.length}
          <div class="flex flex-wrap gap-2">
            {#each choices as choice (choice.id)}
              <button
                type="button"
                aria-label={`Remove ${choice.title}`}
                class="bg-primary/10 text-primary rounded-full px-3 py-1 text-sm"
                onclick={() => (choices = choices.filter(c => c.id !== choice.id))}
              >
                {choice.title} ×
              </button>
            {/each}
          </div>
        {/if}
        <div class="grid max-h-72 gap-2 overflow-y-auto" aria-busy={results.loading}>
          {#if results.error}
            <p role="alert">
              Could not load features.
              <button type="button" class="underline" onclick={() => results.refresh()}>
                Retry
              </button>
            </p>
          {:else if !results.current}
            {#each Array(4) as _}
              <div class="skeleton h-14 rounded-lg"></div>
            {/each}
          {:else}
            {#each results.current as item (item.id)}
              <label
                class="border-border hover:border-primary flex cursor-pointer items-center gap-3 rounded-lg border p-3"
              >
                <input
                  type="checkbox"
                  checked={ids.includes(item.id)}
                  disabled={!ids.includes(item.id) && ids.length >= 100}
                  onchange={e =>
                    (choices = e.currentTarget.checked
                      ? [...choices, item]
                      : choices.filter(row => row.id !== item.id))}
                >
                <span class="min-w-0 flex-1 break-words">{item.title}</span
                ><small class="text-muted-foreground">{item.id}</small>
              </label>
            {:else}
              <p class="text-muted-foreground py-4">
                No matching features on this map.
              </p>
            {/each}
            {#if results.current.length === 40}
              <p class="text-muted-foreground text-sm">
                Showing 40 results. Refine your search to find more.
              </p>
            {/if}
          {/if}
        </div>
        <div class="flex items-center justify-between gap-4">
          {#if ids.length < 100}
            <a
              class="text-primary flex items-center gap-2 hover:underline"
              href={eventSetupUrl(map, ids, true)}
              ><PlusIcon class="size-5" />New feature</a
            >
          {/if}
          <button
            type="button"
            class="bg-primary text-primary-content ml-auto flex items-center gap-2 rounded-lg px-4 py-2 disabled:opacity-40"
            disabled={!choices.length}
            onclick={continueToForm}
          >
            Continue <ArrowRight class="size-4" />
          </button>
        </div>
      </section>
    {/if}
  </div>
</div>
