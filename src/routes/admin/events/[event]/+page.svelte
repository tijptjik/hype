<script lang="ts">
// SVELTE
import { page } from '$app/state'
// API
import { getAdminEvent } from '#lib/api/event.remote.js'
// COMPONENTS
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
