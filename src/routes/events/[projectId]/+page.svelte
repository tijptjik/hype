<script lang="ts">
// SVELTE
import { page } from '$app/state'
import { untrack } from 'svelte'
// I18N
import { getLocale } from '#lib/i18n.js'
// API
import {
  getEvents,
  changeEventAttendance,
  claimOccurrence,
  eventRoster,
  reportPickup,
} from '#lib/api/event.remote.js'
// COMPONENTS
import FreeRegistration from '#lib/bits/patterns/events/FreeRegistration.svelte'
import EventHistory from '#lib/bits/patterns/events/EventHistory.svelte'
import EventEditor from '#lib/bits/patterns/events/EventEditor.svelte'
import EventPlanning from '#lib/bits/patterns/events/EventPlanning.svelte'
import DonorPickups from '#lib/bits/patterns/events/DonorPickups.svelte'
import EditionTimetable from '#lib/bits/patterns/events/EditionTimetable.svelte'
import EventMap from '#lib/bits/patterns/events/EventMap.svelte'
// DOMAIN
import {
  eventContent,
  localMinute,
  day,
  type EventContent,
  type OccurrenceRef,
} from '#lib/events/model.js'

const projectId = $derived(page.params.projectId ?? '')
let date = $state(
  untrack(
    () =>
      day.safeParse(page.url.searchParams.get('date')).data ??
      localMinute().slice(0, 10),
  ),
)
let venue = $state(untrack(() => page.url.searchParams.get('feature') ?? ''))
let from = $state('00:00')
let until = $state('23:59')
let mine = $state(false)
let planning = $state(false)
let notice = $state('')
let activeRoster = $state('')
let historyId = $state('')
let attendanceHistory = $state('')
let busy = $state(false)
let registrationVersion = $state(0)
async function refreshRegistrations(): Promise<void> {
  registrationVersion++
  await calendar.refresh()
}
let editor = $state<{
  id: string
  revisionId: string | null
  occurrence?: OccurrenceRef
  initial: EventContent
  publisher: boolean
} | null>(null)
const calendar = $derived(
  getEvents({ projectId, date: date || localMinute().slice(0, 10) }),
)
const roster = $derived(
  activeRoster ? eventRoster({ projectId, id: activeRoster }) : null,
)
const all = $derived(calendar.current?.events ?? [])
type Item = (typeof all)[number]
const matches = $derived(
  all.filter(
    e =>
      (!mine || e.mine?.claimed) &&
      e.start < date + 'T' + until &&
      e.end > date + 'T' + from,
  ),
)
const items = $derived(
  matches
    .filter(e => !venue || e.venues.some(v => v.id === venue))
    .sort((a, b) =>
      mine
        ? Number(a.content.purpose === 'dropoffWindow') -
            Number(b.content.purpose === 'dropoffWindow') ||
          (a.mine?.rank ?? 0) - (b.mine?.rank ?? 0)
        : Number(!!a.content.parentId) - Number(!!b.content.parentId),
    ),
)
const points = $derived.by(() => {
  const pins = new Map<
    string,
    {
      id: string
      name: string
      center: [number, number]
      claimed: boolean
      full: boolean
      drop: boolean
    }
  >()
  for (const e of matches) {
    // The persistent donor map already contains the pickup venues, even on closed days.
    if (projectId === 'UMsz5DHb29Lx' && e.content.purpose === 'pickupWindow') continue
    for (const v of e.venues) {
      if (
        e.content.parentId &&
        v.id === 'location-' + v.locationId &&
        !e.content.layerIds.length
      )
        continue
      if (v.geometry?.type !== 'Point' || !v.geometry.coordinates.length) continue
      const old = pins.get(v.id)
      pins.set(v.id, {
        id: v.id,
        name: v.name,
        center: [v.geometry.coordinates[0], v.geometry.coordinates[1]],
        claimed: !!e.mine?.claimed || !!old?.claimed,
        full:
          (old?.full ?? true) &&
          e.content.capacity !== null &&
          e.claims >= e.content.capacity,
        drop: e.content.purpose === 'dropoffWindow',
      })
    }
  }
  return [...pins.values()]
})
function title(data: EventContent) {
  return (
    data.translations[getLocale()] ??
    data.translations.en ??
    Object.values(data.translations)[0]
  )
}
function create(parent?: Item) {
  const initial = eventContent.parse({
    type: 'event',
    parentId: parent?.id ?? null,
    status: 'draft',
    featureIds: [],
    start: parent?.content.start ?? date + 'T18:00',
    end: parent?.content.end ?? date + 'T19:00',
    translations: { en: { title: 'New event' } },
  })
  initial.translations.en.title = ''
  editor = { id: crypto.randomUUID(), revisionId: null, initial, publisher: true }
}
async function update(action: () => Promise<unknown>) {
  if (busy) return
  busy = true
  notice = ''
  try {
    await action()
    await Promise.all([calendar.refresh(), roster?.refresh()])
  } catch (e) {
    notice = (e as { body?: { message: string } }).body?.message ?? String(e)
  } finally {
    busy = false
  }
}
function attend(
  e: Item,
  action: 'claim' | 'release' | 'confirm' | 'abandon' | 'reset' | 'rank',
  user?: { userId: string; revisionId: string },
  rank?: number,
) {
  const occurrence = e.occurrence
  if (occurrence && action === 'claim')
    return update(() => claimOccurrence({ projectId, occurrence }))
  const eventRevisionId = e.revisionId
  if (!eventRevisionId) return
  return update(() =>
    changeEventAttendance({
      projectId,
      id: e.id,
      eventRevisionId,
      previousRevisionId: user?.revisionId ?? e.mine?.revisionId ?? null,
      userId: user?.userId,
      action,
      rank,
    }),
  )
}
const kindLabels = {
  programme: 'Programme',
  event: 'Event',
  pickupWindow: 'Pickup',
  dropoffWindow: 'Drop-off',
}
const control = 'rounded-md border border-border bg-panel px-3 py-2 text-sm'
</script>
<svelte:head><title>Event calendar · Hype</title></svelte:head>
<main class="bg-panel text-foreground h-full w-full overflow-auto">
  <div class="mx-auto grid max-w-5xl gap-5 px-4 py-6 sm:px-8">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-semibold tracking-tight">Event calendar</h1>
      {#if calendar.current?.manager}
        <div class="flex items-center gap-3">
          <button
            type="button"
            class={control}
            onclick={() => {
              planning = !planning
              editor = null
            }}
          >
            Schedules & policies
          </button>
          <button
            type="button"
            class="bg-foreground text-panel rounded-md px-3 py-2 text-sm"
            onclick={() => {
              planning = false
              create()
            }}
          >
            New event
          </button>
        </div>
      {/if}
    </header>
    <EditionTimetable {projectId} />
    {#if projectId === 'UMsz5DHb29Lx'}
      <DonorPickups {projectId} />
    {/if}
    <div class="flex flex-wrap items-end gap-3 text-sm">
      <label
        >Date<input
          class="border-border block rounded-md border p-2"
          type="date"
          bind:value={date}
        ></label
      >
      <label
        >From<input
          class="border-border block rounded-md border p-2"
          type="time"
          bind:value={from}
        ></label
      >
      <label
        >Until<input
          class="border-border block rounded-md border p-2"
          type="time"
          bind:value={until}
        ></label
      >
      <button
        type="button"
        class={control}
        aria-pressed={mine}
        onclick={() => {
          mine = !mine
        }}
      >
        {mine ? 'All events' : 'My itinerary'}
      </button>
      {#if venue}
        <button
          type="button"
          class={control}
          onclick={() => {
            venue = ''
          }}
        >
          Clear venue ×
        </button>
      {/if}
    </div>
    {#if notice}
      <p role="alert">{notice}</p>
    {/if}
    {#if editor}
      {#key editor.id}
        <EventEditor
          {...editor}
          {projectId}
          manager={!!calendar.current?.manager}
          close={() => {
            editor = null
          }}
          saved={async next => {
            editor = null
            date = next
            await calendar.refresh()
          }}
        />
      {/key}
    {:else if planning && calendar.current?.manager}
      <EventPlanning
        {projectId}
        {date}
        refresh={async () => {
          await calendar.refresh()
        }}
      />
    {:else if calendar.error}
      <p role="alert">This calendar is unavailable. Check your project access.</p>
    {:else if !calendar.current}
      <div aria-busy="true" class="grid gap-3">
        {#each [1, 2, 3] as n (n)}
          <div class="bg-raised h-32 animate-pulse rounded-xl"></div>
        {/each}
      </div>
    {:else}
      {#if points.length}
        <EventMap
          {points}
          select={id => {
            venue = venue === id ? '' : id
          }}
        />
      {/if}
      {#each items as e (e.id)}
        <article class="border-border grid gap-3 rounded-xl border p-4">
          <div class="flex flex-wrap justify-between gap-2 text-sm">
            <span
              >{#if e.content.dateOnly}
                {e.start.slice(0, 10)}
              {:else}
                {e.start.slice(11)} –
                {e.end.slice(0, 10) === date
                  ? e.end.slice(11)
                  : e.end.replace('T', ' ')}
              {/if}</span
            >
            <span
              >{kindLabels[e.content.purpose ?? e.content.type]} ·
              {e.content.status}{e.occurrence ? ' · Potential' : ''}</span
            >
          </div>
          {#if e.content.parentId}
            <p class="text-sm">
              {all.find(p => p.id === e.content.parentId)?.content.translations.en
                ?.title ?? 'Programme'}
            </p>
          {/if}
          <h2 class="text-xl font-semibold">{title(e.content).title}</h2>
          {#if e.content.artworkRevisionId || title(e.content).image}
            <img
              class="max-h-52 rounded-lg object-contain"
              src={e.content.artworkRevisionId
                ? `/api/images/revisions/${e.content.artworkRevisionId}?t=c_fit,h_1024,w_1024`
                : title(e.content).image}
              alt={title(e.content).alt ?? ''}
              referrerpolicy="no-referrer"
            >
          {/if}
          {#if title(e.content).description}
            <p class="whitespace-pre-line">{title(e.content).description}</p>
          {/if}
          <div class="flex flex-wrap gap-3">
            {#each e.venues as v}
              <button
                type="button"
                class="text-left underline"
                onclick={() => {
                  venue = v.id
                }}
              >
                {v.name}
              </button>
            {/each}
          </div>
          {#each Object.entries(e.content.properties) as [key, property]}
            <p>{key} · {String(property.value)}</p>
          {/each}
          {#if e.content.purpose === 'pickupWindow' || e.totals}
            <p>
              Expected {e.totals?.expected ?? e.content.expectedAmount ?? '—'} ·
              Collected {e.totals?.collected ?? e.content.collectedAmount ?? '—'}
            </p>
          {/if}
          <div class="flex flex-wrap items-center gap-2 text-sm">
            <span
              >{e.claims}{e.content.capacity === null ? '' : ' / ' + e.content.capacity}
              attending</span
            >
            {#if e.revisionId &&
              e.visible &&
              e.content.purpose !== 'pickupWindow' &&
              e.content.purpose !== 'dropoffWindow'}
              {#key e.id + registrationVersion}
                <FreeRegistration
                  {projectId}
                  id={e.id}
                  changed={refreshRegistrations}
                />
              {/key}
            {:else if calendar.current.account &&
              e.visible &&
              e.end > localMinute(Date.now(), calendar.current.zone) &&
              e.mine?.hasAttended == null}
              <button
                type="button"
                class={control}
                disabled={busy ||
                  (!!e.mine?.claimed && e.content.collectedAmount !== null) ||
                  (!e.mine?.claimed &&
                    e.content.capacity !== null &&
                    e.claims >= e.content.capacity)}
                onclick={() => attend(e, e.mine?.claimed ? 'release' : 'claim')}
              >
                {e.mine?.claimed ? 'Release' : 'Claim'}
              </button>
              {#if e.mine?.claimed}
                <label
                  >Order
                  <input
                    class="w-16"
                    type="number"
                    min="0"
                    value={e.mine.rank}
                    onchange={ev =>
                      attend(e, 'rank', undefined, ev.currentTarget.valueAsNumber)}
                  ></label
                >
                {#if e.content.purpose === 'pickupWindow'}
                  <form
                    onsubmit={ev => {
                      ev.preventDefault()
                      const revisionId = e.revisionId
                      if (!revisionId) return
                      const amount = Number(
                        new FormData(ev.currentTarget).get('quantity'),
                      )
                      void update(() =>
                        reportPickup({
                          projectId,
                          id: e.id,
                          revisionId,
                          amount,
                        }),
                      )
                    }}
                  >
                    <input
                      type="number"
                      aria-label="Collected buns"
                      class="w-20"
                      required
                      min="0"
                      name="quantity"
                    ><button type="submit" class={control}>Report collection</button>
                  </form>
                {/if}
              {/if}
            {/if}
            {#if e.canEdit}
              <button
                type="button"
                class={control}
                onclick={() => {
                  editor = {
                    id: e.occurrence ? crypto.randomUUID() : e.id,
                    occurrence: e.occurrence ?? undefined,
                    revisionId: e.revisionId,
                    initial: e.content,
                    publisher: e.canPublish,
                  }
                }}
              >
                Edit
              </button>
            {/if}
            {#if e.canCheck}
              <button
                type="button"
                class={control}
                onclick={() => {
                  activeRoster = activeRoster === e.id ? '' : e.id
                }}
              >
                Attendance
              </button>
            {/if}
            {#if calendar.current.manager && e.revisionId}
              <button
                type="button"
                class={control}
                onclick={() => {
                  historyId = historyId === e.id ? '' : e.id
                }}
              >
                History
              </button>
              {#if e.content.type === 'programme'}
                <button type="button" class={control} onclick={() => create(e)}>
                  Add event
                </button>
              {/if}
            {/if}
          </div>
          {#if activeRoster === e.id}
            {#each roster?.current ?? [] as user}
              <div class="flex flex-wrap items-center gap-2">
                {user.name ?? user.userId} ·
                {user.hasAttended === null
                  ? 'Unconfirmed'
                  : user.hasAttended
                    ? 'Attended'
                    : 'Absent'}
                <button
                  type="button"
                  class={control}
                  onclick={() => attend(e, 'confirm', user)}
                >
                  Confirm
                </button>
                <button
                  type="button"
                  class={control}
                  onclick={() => attend(e, 'abandon', user)}
                >
                  Absent
                </button>
                <button
                  type="button"
                  class={control}
                  onclick={() => attend(e, 'reset', user)}
                >
                  Reset
                </button>
              </div>
              {#if calendar.current.manager}
                <details>
                  <summary>Attendance history</summary>
                  {#if attendanceHistory === user.revisionId}
                    <EventHistory
                      {projectId}
                      kind="attendance"
                      resourceId={e.id + ':' + user.userId}
                      head={user.revisionId}
                    />
                  {:else}
                    <button
                      type="button"
                      onclick={() => {
                        attendanceHistory = user.revisionId
                      }}
                    >
                      Show changes
                    </button>
                  {/if}
                </details>
              {/if}
            {:else}
              <p>No current claims</p>
            {/each}
          {/if}
          {#if e.revisionId && historyId === e.id}
            <EventHistory
              {projectId}
              kind="event"
              resourceId={e.id}
              head={e.revisionId}
            />
          {/if}
        </article>
      {:else}
        <p class="border-border rounded-xl border p-6">
          No events match this date and time.
        </p>
      {/each}
    {/if}
  </div>
</main>
