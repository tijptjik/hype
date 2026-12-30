<script lang="ts">
// API
import {
  eventSettings,
  eventVenues,
  saveEventPolicy,
  saveSpaceLimit,
  saveEventSchedule,
} from '#lib/api/event.remote.js'
// COMPONENTS
import EventHistory from './EventHistory.svelte'
// DOMAIN
import { type Schedule, planDay, scheduleContent } from '#lib/events/model.js'

let {
  projectId,
  date,
  refresh,
}: { projectId: string; date: string; refresh: () => Promise<void> } = $props()
const settings = $derived(eventSettings({ projectId }))
let limitKind = $state<'feature' | 'location'>('feature')
let limitId = $state('')
let limit = $state<number | undefined>()
async function setLimit(): Promise<void> {
  busy = true
  try {
    const saved = await saveSpaceLimit({
      projectId,
      id: limitId,
      kind: limitKind,
      capacity: limit ?? null,
    })
    notice = saved ? 'Capacity saved' : 'Check the target ID'
  } catch (e) {
    notice =
      (e as { body?: { message: string } }).body?.message ?? 'Could not update capacity'
  } finally {
    busy = false
  }
}
let scope = $state<'project' | 'layer' | 'feature'>('project')
let target = $state('')
const ownerId = $derived(scope === 'project' ? projectId : target)
const policy = $derived(
  settings.current?.policies.find(p => p.scope === scope && p.ownerId === ownerId),
)
let exclusive = $state<boolean | null>(null)
let notice = $state('')
let busy = $state(false)
let reason = $state('')
let id = $state('')
let previousRevisionId = $state<string | null>(null)
let documentText = $state('')
let preview = $state<string[]>([])
const field = 'w-full rounded-md border border-border bg-panel p-2'
let specialDay = $state('')
let specialFrom = $state('19:00')
let specialUntil = $state('20:00')
let search = $state('')
const simple = $derived.by(() => {
  try {
    const data: Schedule = JSON.parse(documentText)
    if (
      data.purpose !== 'openingHours' &&
      Array.isArray(data.featureIds) &&
      data.translations.en &&
      data.rules.length === 1 &&
      data.rules[0].kind === 'weekly' &&
      data.rules[0].windows.length === 1
    )
      return data
  } catch {
    return null
  }
  return null
})
const venues = $derived(simple ? eventVenues({ projectId, search }) : null)
function modify(edit: (s: Schedule) => void) {
  const data = JSON.parse(documentText)
  edit(data)
  documentText = JSON.stringify(data, null, 2)
  preview = []
}
function create(purpose: string) {
  id = crypto.randomUUID()
  previousRevisionId = null
  preview = []
  documentText = JSON.stringify(
    {
      purpose,
      active: true,
      publish: false,
      featureIds: [],
      translations: {
        en: {
          title: purpose === 'pickupWindow' ? 'Bread collection' : 'Bread delivery',
        },
      },
      rules: [
        {
          kind: 'weekly',
          weekday: 1,
          windows: [{ key: 'evening', from: '19:00', until: '20:00' }],
        },
      ],
      holidays: [],
      exceptions: {},
    },
    null,
    2,
  )
}
async function run(action: 'policy' | 'schedule' | 'preview') {
  busy = true
  notice = ''
  try {
    if (action === 'policy') {
      await saveEventPolicy({
        projectId,
        previousRevisionId: policy?.revisionId ?? null,
        reason,
        content: { scope, ownerId, exclusive },
      })
      notice = 'Booking policy saved.'
    } else {
      const content = scheduleContent.parse(JSON.parse(documentText))
      if (action === 'preview') {
        preview =
          content.starts
            ?.filter(s => !s.cancelled && s.start.startsWith(date))
            .map(s => s.start) ??
          planDay(content, date).map(w => w.start + ' – ' + w.end)
        notice = preview.length ? '' : 'No windows on this date.'
        return
      }
      const result = await saveEventSchedule({
        projectId,
        id,
        previousRevisionId,
        reason,
        content,
      })
      previousRevisionId = result.revisionId
      preview = []
      notice = 'Schedule saved. Availability is calculated when you open a date.'
    }
    await Promise.all([settings.refresh(), refresh()])
  } catch (e) {
    notice = (e as { body?: { message: string } }).body?.message ?? String(e)
  } finally {
    busy = false
  }
}
</script>
<div class="border-border bg-raised grid gap-4 rounded-xl border p-4">
  <h2 class="text-lg font-semibold">Booking defaults</h2>
  <div class="grid items-end gap-2 sm:grid-cols-3">
    <label
      >Scope<select class={field} bind:value={scope}>
        <option>project</option>
        <option>layer</option>
        <option>feature</option>
      </select></label
    >
    {#if scope !== 'project'}
      <label>Owner ID<input class={field} bind:value={target}></label>
    {/if}
    <label
      >New policy<select class={field} bind:value={exclusive}>
        <option value={null}>Inherit</option>
        <option value={true}>Exclusive</option>
        <option value={false}>Allow parallel</option>
      </select></label
    >
  </div>
  <p>
    Current policy ·
    {policy?.exclusive == null
      ? 'Inherited'
      : policy.exclusive
        ? 'Exclusive'
        : 'Parallel'}
  </p>
  <label>Reason for change<input class={field} bind:value={reason}></label>
  <button
    type="button"
    class="border-border justify-self-start rounded-md border px-3 py-2"
    disabled={busy || !reason.trim() || !ownerId}
    onclick={() => run('policy')}
  >
    Save policy
  </button>
  {#if policy}
    <details>
      <summary>Booking policy history</summary>
      <EventHistory
        {projectId}
        kind="policy"
        resourceId={scope + ':' + ownerId}
        head={policy.revisionId}
      />
    </details>
  {/if}
  <details>
    <summary>Shared occupancy limits</summary>
    <label
      >Target<select bind:value={limitKind} class={field}>
        <option value="feature">Feature setup</option>
        <option value="location">Physical location · system administrator</option>
      </select></label
    >
    <label>Target ID<input class={field} bind:value={limitId}></label>
    <label
      >Maximum people (blank clears limit)<input
        type="number"
        min="0"
        class={field}
        bind:value={limit}
      ></label
    >
    <button type="button" disabled={busy || !limitId} onclick={setLimit}>
      Save capacity
    </button>
  </details>
  <h2 class="text-lg font-semibold">Recurring schedules</h2>
  {#each settings.current?.schedules ?? [] as item}
    <button
      type="button"
      class="text-left break-words underline"
      onclick={() => {
        id = item.id
        previousRevisionId = item.revisionId
        documentText = JSON.stringify(JSON.parse(item.content), null, 2)
        preview = []
      }}
    >
      {item.id} · {JSON.parse(item.content).active ? 'Active' : 'Inactive'}
    </button>
  {/each}
  <div class="flex gap-4">
    <button type="button" onclick={() => create('pickupWindow')}>
      + Pickup schedule
    </button><button type="button" onclick={() => create('dropoffWindow')}>
      + Drop-off schedule
    </button>
  </div>
  {#if id}
    {#if previousRevisionId}
      <details>
        <summary>Schedule history</summary>
        <EventHistory
          {projectId}
          kind="schedule"
          resourceId={id}
          head={previousRevisionId}
        />
      </details>
    {/if}
    {#if simple}
      <div class="grid gap-3 sm:grid-cols-2">
        <label
          >Schedule title<input
            class={field}
            value={simple.translations.en.title}
            onchange={e =>
              modify(s => {
                s.translations.en.title = e.currentTarget.value
              })}
          ></label
        >
        <label
          >Programme ID (optional)<input
            class={field}
            value={simple.programmeId ?? ''}
            onchange={e =>
              modify(s => {
                s.programmeId = e.currentTarget.value.trim() || undefined
              })}
          ></label
        >
        <label
          >Weekday<select
            class={field}
            value={simple.rules[0].weekday}
            onchange={e =>
              modify(s => {
                s.rules[0].weekday = Number(e.currentTarget.value)
              })}
          >
            {#each [
              'Monday',
              'Tuesday',
              'Wednesday',
              'Thursday',
              'Friday',
              'Saturday',
              'Sunday',
            ] as day, i}
              <option value={i + 1}>{day}</option>
            {/each}
          </select></label
        >
        <label
          >Window start<input
            class={field}
            type="time"
            value={simple.rules[0].windows[0].from}
            onchange={e =>
              modify(s => {
                s.rules[0].windows[0].from = e.currentTarget.value
              })}
          ></label
        >
        <label
          >Window end<input
            class={field}
            type="time"
            value={simple.rules[0].windows[0].until}
            onchange={e =>
              modify(s => {
                s.rules[0].windows[0].until = e.currentTarget.value
              })}
          ></label
        >
        <label
          ><input
            type="checkbox"
            checked={!!simple.rules[0].windows[0].untilDayOffset}
            onchange={e =>
              modify(s => {
                s.rules[0].windows[0].untilDayOffset = e.currentTarget.checked ? 1 : 0
              })}
          >
          Ends next day</label
        >
        <label
          ><input
            type="checkbox"
            checked={simple.active}
            onchange={e =>
              modify(s => {
                s.active = e.currentTarget.checked
              })}
          >
          Active</label
        >
        <label
          ><input
            type="checkbox"
            checked={simple.publish}
            onchange={e =>
              modify(s => {
                s.publish = e.currentTarget.checked
              })}
          >
          Show availability publicly</label
        >
      </div>
      <fieldset class="grid gap-2">
        <legend>Holidays and individual changes</legend>
        <p>
          Saved pickups keep their reservations. Edit saved windows in the calendar.
        </p>
        <label
          >Service date<input class={field} type="date" bind:value={specialDay}></label
        >
        <label
          >Special start<input
            class={field}
            type="time"
            bind:value={specialFrom}
          ></label
        >
        <label
          >Special end<input class={field} type="time" bind:value={specialUntil}></label
        >
        <div class="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={!specialDay}
            onclick={() =>
              modify(s => {
                s.exceptions ??= {}
                s.exceptions[specialDay] = { windows: [] }
              })}
          >
            Skip date
          </button>
          <button
            type="button"
            disabled={!specialDay}
            onclick={() =>
              modify(s => {
                s.holidays = [...new Set([...(s.holidays ?? []), specialDay])]
                s.exceptions ??= {}
                s.exceptions[specialDay] = { labels: { en: 'Holiday' }, windows: [] }
              })}
          >
            Close for holiday
          </button>
          <button
            type="button"
            disabled={!specialDay ||
              !specialFrom ||
              !specialUntil ||
              specialUntil === specialFrom}
            onclick={() =>
              modify(s => {
                s.exceptions ??= {}
                s.exceptions[specialDay] = {
                  windows: [
                    {
                      key: s.rules[0].windows[0].key,
                      from: specialFrom,
                      until: specialUntil,
                      untilDayOffset: specialUntil < specialFrom ? 1 : 0,
                    },
                  ],
                }
              })}
          >
            Replace window
          </button>
        </div>
        {#each Object.entries(simple.exceptions ?? {}) as [day, exception]}
          <div>
            {day} ·
            {exception.windows.map(w => w.from + ' – ' + w.until).join(', ') ||
              exception.labels?.en ||
              'Skipped'}
            <button
              type="button"
              onclick={() =>
                modify(s => {
                  delete s.exceptions[day]
                  s.holidays = s.holidays?.filter(d => d !== day) ?? []
                })}
            >
              Restore regular hours
            </button>
          </div>
        {/each}
      </fieldset>
      <label
        >Find schedule venues<input
          class={field}
          bind:value={search}
          placeholder="Feature name or ID"
        ></label
      >
      <div class="max-h-36 overflow-auto">
        {#each venues?.current ?? [] as item}
          <label class="flex gap-2 py-1"
            ><input
              type="checkbox"
              checked={simple.featureIds.includes(item.id)}
              onchange={e =>
                modify(s => {
                  s.featureIds = e.currentTarget.checked
                    ? [...s.featureIds, item.id]
                    : s.featureIds.filter(id => id !== item.id)
                })}
            >{item.title} · {item.id}</label
          >
        {/each}
      </div>
      <p class="break-words">
        Selected Features · {simple.featureIds.join(', ') || 'None'}
      </p>
    {/if}
    <details open={!simple}>
      <summary>Advanced schedule rules</summary>
      <p>
        Set the Feature IDs and windows below. Weekdays start at 1 for Monday. Keep the
        same window key when changing a time. Empty windows close a date.
      </p>
      <label
        >Schedule definition<textarea
          class="bg-panel h-72 w-full rounded-md p-3 font-mono text-sm"
          bind:value={documentText}
          oninput={() => {
            preview = []
          }}
        ></textarea></label
      >
    </details>
    <div class="flex items-center gap-4">
      <button type="button" onclick={() => run('preview')}>
        Preview rules for {date}
      </button><button
        type="button"
        disabled={busy || !reason.trim()}
        class="bg-foreground text-panel rounded-md px-3 py-2"
        onclick={() => run('schedule')}
      >
        Save schedule
      </button>
    </div>
    {#each preview as window}
      <p>{window}</p>
    {/each}
  {/if}
  <p role="status" class="break-words">{notice}</p>
</div>
