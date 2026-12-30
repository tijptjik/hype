<script lang="ts">
// SVELTE
import { page } from '$app/state'
import { onMount } from 'svelte'
// API
import {
  discoverListings,
  registrationOptions,
  submitListing,
  changeListingStatus,
} from '#lib/api/event.remote.js'
// COMPONENTS
import FreeRegistration from '#lib/bits/patterns/events/FreeRegistration.svelte'
import EventMap from '#lib/bits/patterns/events/EventMap.svelte'

let filter = $state<'' | 'nightlife' | 'arts'>('')
let venue = $state('')
let message = $state('')
let busy = $state(false)
const results = $derived(
  discoverListings({
    category: filter || undefined,
    id: page.url.searchParams.get('listing') ?? undefined,
  }),
)
const data = $derived(results.current)
type Item = NonNullable<typeof data>['list'][number]
let editing = $state<Item | null>(null)
let parent = $state<Item | null>(null)
let category = $state<'nightlife' | 'arts'>('nightlife')
let accessMode = $state<Item['accessMode']>('registration')
let capacity = $state<number | undefined>()
/** Refresh cached admission scopes and seats after a listing or attendance change. */
async function refreshRegistrations(): Promise<void> {
  await results.refresh()
  if (!data) return
  const visible = data.list.filter(i => !venue || i.locationId === venue)
  const acts = data.acts.filter(a => visible.some(i => i.id === a.parentId))
  await Promise.all(
    [...visible, ...acts].map(({ id }) =>
      registrationOptions({ projectId: 'hypeIndex001', id }).refresh(),
    ),
  )
}
const blank = {
  image: '',
  title: '',
  description: '',
  organiser: '',
  admission: '',
  locationId: '',
  start: '',
  end: '',
}
let form = $state({ ...blank })
const field = 'rounded-md border border-border bg-panel p-2 w-full'
onMount(() => {
  const timer = setInterval(() => void results.refresh(), 30000)
  return () => clearInterval(timer)
})
/** @param item Existing submission or a new draft */
function edit(item: Item | null) {
  editing = item
  accessMode = item?.accessMode ?? 'registration'
  capacity = item?.capacity ?? undefined
  parent = data?.queue.find(i => i.id === item?.parentId) ?? null
  category = item?.layerId === 'hypeArts0001' ? 'arts' : 'nightlife'
  form = item
    ? {
        image: item.image ?? '',
        title: item.title,
        description: item.description,
        organiser: item.organiser,
        admission: item.admission,
        locationId: item.override ? item.locationId : '',
        start: item.start,
        end: item.end,
      }
    : { ...blank }
}
/** @param action Revision write to run before refreshing both lists */
async function write(action: () => Promise<unknown>) {
  if (busy) return
  busy = true
  try {
    await action()
    edit(null)
    await refreshRegistrations()
    message = 'Listing updated'
  } catch (cause) {
    const reason = (cause as { body?: { message?: string } }).body?.message
    message =
      reason === 'Space capacity exceeded' || reason === 'Capacity below claims'
        ? 'The new time, venue or limit cannot accommodate existing reservations. No changes were saved.'
        : 'Could not save. Check the times and refresh before retrying.'
  } finally {
    busy = false
  }
}
</script>
<svelte:head><title>Hype Index</title></svelte:head>
<main class="mx-auto grid max-w-3xl gap-5 p-5">
  <h1 class="text-3xl font-bold"><a href="/events">Hype Index</a></h1>
  {#if results.error}
    <button type="button" onclick={() => results.refresh()}>Retry listings</button>
  {:else if !data}
    <div class="h-72 animate-pulse rounded-xl bg-neutral-200"></div>
    <div class="h-32 animate-pulse bg-neutral-200"></div>
  {:else}
    <label
      >Browse category<select
        class={field}
        bind:value={filter}
        onchange={() => (venue = '')}
      >
        <option value="">All categories</option>
        <option value="nightlife">Nightlife</option>
        <option value="arts">Arts and Culture</option>
      </select></label
    >
    {#if data.list.length}
      <EventMap
        points={[
          ...new Map(
            data.list.map(i => [
              i.locationId,
              {
                id: i.locationId,
                center: i.center,
                name: i.name,
                claimed: false,
                full: false,
                drop: false,
              },
            ]),
          ).values(),
        ]}
        select={id => (venue = id)}
      />
      {#if venue}
        <button type="button" onclick={() => (venue = '')}>All venues</button>
      {/if}
      {#each data.list.filter(i => !venue || i.locationId === venue) as item}
        <article class="rounded-xl border p-4">
          <h2 class="text-xl font-bold">
            <a href={'/events?listing=' + item.id}>{item.title}</a>
          </h2>
          <p>
            {item.name} · {item.start.replace('T', ' ')} –
            {item.end.replace('T', ' ')}
          </p>
          <p>{item.organiser} · {item.admission}</p>
          <p class="whitespace-pre-line">{item.description}</p>
          {#key item.id}
            <FreeRegistration
              projectId="hypeIndex001"
              id={item.id}
              changed={refreshRegistrations}
            />
          {/key}
          {#if item.image}
            <img class="max-h-72 rounded-lg" src={item.image} alt={item.title}>
          {/if}
          {#if item.type === 'programme'}
            {@const acts = data.acts.filter(a => a.parentId === item.id)}
            <h3 class="mt-4 font-bold">Running order</h3>
            {#each acts as act, index}
              {@const last = acts
                .slice(0, index)
                .reduce((end, a) => (a.end > end ? a.end : end), item.start)}
              {#if last < act.start}
                <p class="text-sm">Break · {last.slice(11)} – {act.start.slice(11)}</p>
              {/if}
              <p class="border-t py-2">
                {#if act.start <= data.now && data.now < act.end}
                  <strong>Now · </strong>
                {:else if acts.find(a => a.start > data.now)?.id === act.id}
                  <strong>Next · </strong>
                {/if}
                {act.start.replace('T', ' ')} – {act.end.slice(11)} · {act.title} ·
                {act.override ? 'Venue override · ' : ''}{act.name}
              </p>
              {#key act.id}
                <FreeRegistration
                  projectId="hypeIndex001"
                  id={act.id}
                  changed={refreshRegistrations}
                />
              {/key}
            {/each}
          {/if}
        </article>
      {/each}
    {:else}
      <p>No current or upcoming listings.</p>
    {/if}
    {#if data.account}
      <p role="status">{message}</p>
      <details open={!!editing || !!parent}>
        <summary class="cursor-pointer font-bold">
          {editing ? 'Edit listing' : 'Submit a listing'}
        </summary>
        <form
          class="grid gap-3 py-3"
          onsubmit={e => {
            e.preventDefault()
            void write(() =>
              submitListing({
                ...form,
                accessMode,
                capacity: capacity ?? null,
                status:
                  (e.submitter as HTMLButtonElement)?.value === 'draft'
                    ? 'draft'
                    : 'published',
                category,
                parentId: parent?.id,
                locationId: form.locationId || undefined,
                image: form.image || undefined,
                id: editing?.id,
                previousRevisionId: editing?.revisionId ?? null,
              }),
            )
          }}
        >
          <label
            >Category<select
              disabled={!!editing || !!parent}
              bind:value={category}
              class={field}
            >
              <option value="nightlife">Nightlife</option>
              <option value="arts">Arts and Culture · Programme</option>
            </select></label
          >
          <label
            >Venue<select class={field} required={!parent} bind:value={form.locationId}>
              <option value="">
                {parent ? 'Use ' + parent.name : 'Choose a venue'}
              </option>
              {#each data.venues as v}
                <option value={v.id}>{v.name}</option>
              {/each}
            </select></label
          >
          {#if parent}
            <p>Act in {parent.title}</p>
          {/if}
          {#if category === 'arts'}
            <label
              >Artwork URL<input
                type="url"
                class={field}
                bind:value={form.image}
              ></label
            >
          {/if}
          <label>Title<input required class={field} bind:value={form.title}></label>
          <label
            >Description<textarea
              class={field}
              bind:value={form.description}
            ></textarea></label
          >
          <label
            >Organiser<input required class={field} bind:value={form.organiser}></label
          >
          <label
            >Access<select class={field} bind:value={accessMode}>
              <option value="walkIn">Walk-in</option>
              <option value="registration">Free registration with admission</option>
              {#if parent}
                <option value="included">Included with programme registration</option>
                <option value="reservation">
                  Programme registration and separate seat
                </option>
              {/if}
            </select></label
          >
          {#if accessMode === 'registration' || accessMode === 'reservation'}
            <label
              >Registration limit (optional)<input
                type="number"
                min="1"
                class={field}
                bind:value={capacity}
              ></label
            >
          {/if}
          <label>Admission<input class={field} bind:value={form.admission}></label>
          <label
            >Start<input
              required
              type="datetime-local"
              class={field}
              bind:value={form.start}
            ></label
          >
          <label
            >End<input
              required
              type="datetime-local"
              class={field}
              bind:value={form.end}
            ></label
          >
          <button type="submit" class={field} disabled={busy} value="published">
            Publish listing
          </button>
          <button type="submit" class={field} disabled={busy} value="draft">
            Save draft
          </button>
          {#if editing || parent}
            <button type="button" onclick={() => edit(null)}>Discard changes</button>
          {/if}
        </form>
      </details>
      <h2 class="text-lg font-bold">My listings</h2>
      {#each data.queue as i}
        <div class="flex flex-wrap gap-3 border-t py-3">
          <span>{i.title} · {i.name} · {i.start} · {i.status}</span>
          <details class="w-full">
            <summary>Submission details</summary>
            <p>{i.organiser} · {i.admission} · Ends {i.end}</p>
            <p>{i.description}</p>
            {#if i.image}
              <a class="underline" href={i.image}>View artwork</a>
            {/if}
          </details>
          {#if i.mine}
            <button type="button" onclick={() => edit(i)}>Edit</button>
            {#if i.type === 'programme' && i.status !== 'cancelled'}
              <button
                type="button"
                onclick={() => {
                  edit(null)
                  parent = i
                  category = 'arts'
                  form.organiser = i.organiser
                  form.admission = i.admission
                }}
              >
                Add act
              </button>
            {/if}
          {/if}
          {#if i.status === 'draft' && i.mine}
            <button
              type="button"
              disabled={busy}
              onclick={() =>
                write(() =>
                  changeListingStatus({
                    id: i.id,
                    previousRevisionId: i.revisionId,
                    status: 'published',
                  }),
                )}
            >
              Publish
            </button>
          {/if}
          {#if i.status !== 'cancelled'}
            <button
              type="button"
              disabled={busy}
              onclick={() =>
                write(() =>
                  changeListingStatus({
                    id: i.id,
                    previousRevisionId: i.revisionId,
                    status: 'cancelled',
                  }),
                )}
            >
              Cancel listing
            </button>
          {/if}
        </div>
      {/each}
    {:else}
      <p>Sign in to submit a listing.</p>
    {/if}
  {/if}
</main>
