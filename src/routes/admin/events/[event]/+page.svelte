<script lang="ts">
// SVELTE
import { page } from '$app/state'
// API
import { getAdminEvent, saveEventArtwork } from '#lib/api/event.remote.js'
// COMPONENTS
import EventArtwork from '#lib/bits/patterns/events/EventArtwork.svelte'
import ProgrammeTemplate from '#lib/bits/patterns/events/ProgrammeTemplate.svelte'
// CONTEXT
import { getAdminCtx } from '#lib/context/admin.svelte.js'
import { getHeaderCtrl } from '#lib/context/header.svelte.js'
// DOMAIN
import { purposeLabels, eventLabels } from '#lib/events/indexQuery.js'
import { getLocale } from '#lib/i18n.js'
// ICONS
import CalendarIcon from 'virtual:icons/proicons/calendar'

const admin = getAdminCtx()
const header = getHeaderCtrl()
admin.setResourceType(false)
const query = $derived(
  getAdminEvent({
    id: page.params.event ?? '',
    meta: { ...admin.view.resources.queryMeta },
  }),
)
const row = $derived(query.current)
let artwork = $derived(row?.artworkRevisionId)
let busy = $state(false)
let notice = $state('')

/** Persist a manager's selection against the displayed revision.
 * @returns Resolves when the detail view has refreshed.
 */
async function saveArtwork(): Promise<void> {
  const id = page.params.event
  if (!id || !row?.canManageArtwork || busy) return
  busy = true
  notice = ''
  try {
    await saveEventArtwork({
      id,
      projectId: row.projectId,
      previousRevisionId: row.revisionId,
      artworkRevisionId: artwork,
    })
    await query.refresh()
  } catch {
    notice = 'Unable to save artwork. Reload to check for changes.'
  } finally {
    busy = false
  }
}
const translation = $derived(
  row &&
    (row.translations[getLocale()] ??
      row.translations.en ??
      Object.values(row.translations)[0]),
)
$effect(() => {
  header.setHeaderForEntity(translation?.title ?? 'Event', CalendarIcon, new Map(), {
    showFormActions: false,
  })
  header.setCrumbs([{ name: 'Events', href: '/admin/events' }])
})
</script>
<section
  aria-label="Event details"
  class="bg-base-200 min-h-0 flex-1 overflow-y-auto p-8"
>
  <article
    class="bg-panel border-border mx-auto grid max-w-3xl gap-5 rounded-2xl border p-8"
  >
    {#if query.error}
      <p role="alert">
        Event unavailable. <a class="underline" href="/admin/events">Back to events</a>
      </p>
    {:else if row && translation}
      <div class="text-muted-foreground flex justify-between text-sm">
        <span
          >{eventLabels[row.type]}{row.purpose
            ? ' · ' + purposeLabels[row.purpose]
            : ''}{row.parentId ? ' · In programme' : ''}</span
        ><span class="capitalize">{row.status}</span>
      </div>
      <h1 class="text-3xl font-semibold break-words">{translation.title}</h1>
      <p>{row.start.replace('T', ' ')} – {row.end.replace('T', ' ')}</p>
      {#if row.canManageArtwork}
        <fieldset disabled={busy} class="grid gap-2">
          <EventArtwork
            projectId={row.projectId}
            value={artwork}
            change={value => (artwork = value)}
          />
          {#if artwork !== row.artworkRevisionId}
            <button
              type="button"
              class="bg-primary text-primary-content justify-self-start rounded-full px-4 py-2"
              onclick={saveArtwork}
            >
              Save artwork
            </button>
          {/if}
          {#if notice}
            <p role="alert">{notice}</p>
          {/if}
        </fieldset>
      {:else if row.artworkRevisionId}
        <img
          class="max-h-64 rounded-lg"
          src={`/api/images/revisions/${row.artworkRevisionId}?t=c_fit,h_1024,w_1024`}
          alt={translation.alt ?? ''}
        >
      {/if}
      {#if !row.artworkRevisionId && translation.image}
        <img
          class="max-h-64 rounded-lg"
          src={translation.image}
          alt={translation.alt ?? ''}
          referrerpolicy="no-referrer"
        >
      {/if}
      {#if row.type === 'programme' && page.params.event}
        {#key page.params.event}
          <ProgrammeTemplate id={page.params.event} />
        {/key}
      {/if}
      {#if translation.description}
        <p class="whitespace-pre-wrap">{translation.description}</p>
      {/if}
      {#if row.capacity !== null}
        <p>Capacity · {row.capacity}</p>
      {/if}
      {#each row.locations as location}
        <p>{location.name}{location.inherited ? ' · Programme venue' : ''}</p>
      {/each}
      {#if row.venues.length}
        <h2 class="font-semibold">Features</h2>
        {#each row.venues as venue}
          <a class="text-primary hover:underline" href={`/admin/features/${venue.id}`}
            >{venue.title}</a
          >
        {/each}
      {/if}
      <a
        class="text-primary hover:underline"
        href={`/events/${row.projectId}?date=${row.start.slice(0, 10)}`}
        >Open event calendar</a
      >
    {:else}
      <div class="skeleton h-8 w-2/3"></div>
      {#each Array(4) as _}
        <div class="skeleton h-6"></div>
      {/each}
    {/if}
  </article>
</section>
