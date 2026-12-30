<script lang="ts">
// SVELTE
import { untrack } from 'svelte'
// API
import {
  eventRelationships,
  eventFields,
  eventVenues,
  saveEvent,
} from '#lib/api/event.remote.js'
// BITS
// PEOPLE
import PeopleEditor from '#lib/bits/patterns/people/PeopleEditor.svelte'
import EventArtwork from './EventArtwork.svelte'
// DOMAIN
import {
  eventContent,
  type EventContent,
  type OccurrenceRef,
} from '#lib/events/model.js'
let {
  projectId,
  id,
  occurrence,
  revisionId,
  initial,
  manager,
  publisher,
  selectedVenues,
  close,
  saved,
}: {
  projectId: string
  id: string
  occurrence?: OccurrenceRef
  revisionId: string | null
  initial: EventContent
  manager: boolean
  publisher: boolean
  selectedVenues?: { id: string; title: string }[]
  close: () => void
  saved: (date: string) => Promise<void>
} = $props()
let draft = $state(untrack(() => structuredClone($state.snapshot(initial))))
let locale = $state(untrack(() => Object.keys(initial.translations)[0]))
const followsFeature = $derived(draft.type === 'event' && draft.featureIds.length === 1)
let search = $state('')
let reason = $state('')
let member = $state('')
let grant = $state<'editor' | 'publisher' | 'steward'>('editor')
const relationships = $derived(manager ? eventRelationships({ projectId }) : null)
const fields = $derived(manager ? eventFields({ projectId }) : null)
let notice = $state('')
let busy = $state(false)
const venues = $derived(
  manager && !selectedVenues ? eventVenues({ projectId, search }) : null,
)
const field = 'w-full rounded-md border border-border bg-panel p-2'
async function submit() {
  if (busy) return
  busy = true
  try {
    const content = eventContent.parse({
      ...draft,
      programmeLayerIds: draft.type === 'programme' ? draft.programmeLayerIds : [],
      capacity:
        draft.purpose === 'pickupWindow'
          ? 1
          : draft.purpose === 'dropoffWindow'
            ? null
            : (draft.capacity ?? null),
      parentId: draft.type === 'event' ? draft.parentId || null : null,
      purpose: draft.type === 'event' ? draft.purpose : null,
      accessMode:
        draft.type === 'event' && draft.purpose ? 'registration' : draft.accessMode,
      expectedAmount:
        draft.purpose === 'pickupWindow' ? (draft.expectedAmount ?? null) : null,
      collectedAmount:
        draft.purpose === 'pickupWindow' ? (draft.collectedAmount ?? null) : null,
    })
    await saveEvent({
      projectId,
      id,
      occurrence,
      previousRevisionId: revisionId,
      reason,
      content,
    })
    await saved(content.start.slice(0, 10))
  } catch (e) {
    notice = (e as { body?: { message: string } }).body?.message ?? String(e)
  } finally {
    busy = false
  }
}
</script>
<form
  class="border-border bg-raised grid gap-4 rounded-xl border p-4"
  onsubmit={e => {
    e.preventDefault()
    void submit()
  }}
>
  <h2 class="text-xl font-semibold">
    {occurrence ? 'Edit this occurrence' : revisionId ? 'Edit event' : 'New event'}
  </h2>
  <div class="grid gap-3 sm:grid-cols-2">
    <label
      >Type<select
        aria-label="Event type"
        class={field}
        disabled={!manager || !!revisionId || !!occurrence}
        onchange={() => {
          draft.purpose = null
          draft.parentId = null
          draft.accessMode = 'registration'
        }}
        bind:value={draft.type}
      >
        <option value="event">Event</option>
        <option value="programme">Programme</option>
      </select></label
    >
    <label
      >Publication<select
        aria-label="Publication"
        class={field}
        disabled={!publisher}
        bind:value={draft.status}
      >
        {#if followsFeature}
          <option value={draft.status === 'published' ? 'published' : 'draft'}>
            Follow feature publication
          </option>
        {:else}
          <option>draft</option>
          <option>published</option>
        {/if}
        <option>cancelled</option>
        <option>archived</option>
      </select></label
    >
    {#if draft.type === 'event'}
      <label
        >Purpose<select
          class={field}
          aria-label="Event purpose"
          disabled={!manager || !!revisionId || !!occurrence}
          bind:value={draft.purpose}
        >
          <option value={null}>None</option>
          <option value="pickupWindow">Pickup window</option>
          <option value="dropoffWindow">Drop-off window</option>
        </select></label
      >
      <label
        >Programme ID (optional)<input
          disabled={!manager || !!occurrence}
          class={field}
          bind:value={draft.parentId}
        ></label
      >
    {/if}
    <label
      >Starts<input
        type="datetime-local"
        required
        class={field}
        bind:value={draft.start}
      ></label
    >
    <label
      >Ends<input
        type="datetime-local"
        required
        class={field}
        bind:value={draft.end}
      ></label
    >
    {#if draft.purpose === 'pickupWindow'}
      <label
        >Expected buns<input
          min="0"
          type="number"
          class={field}
          bind:value={draft.expectedAmount}
        ></label
      >
      <label
        >Collected buns<input
          min="0"
          type="number"
          class={field}
          bind:value={draft.collectedAmount}
        ></label
      >
    {:else if draft.purpose !== 'dropoffWindow'}
      <label
        >Capacity<input
          type="number"
          min="1"
          placeholder="Unlimited"
          class={field}
          bind:value={draft.capacity}
        ></label
      >
    {/if}
    {#if manager && draft.type !== 'programme'}
      <label
        >Booking policy<select class={field} bind:value={draft.exclusive}>
          <option value={null}>Inherit</option>
          <option value={true}>Exclusive</option>
          <option value={false}>Allow parallel</option>
        </select></label
      >
    {/if}
  </div>
  <div class="flex flex-wrap gap-2">
    {#each [
      ...new Set([...Object.keys(draft.translations), 'en', 'zh-hant', 'zh-hans']),
    ] as lang}
      <button
        type="button"
        class="border-border aria-pressed:bg-foreground aria-pressed:text-panel rounded-md border px-3 py-1"
        aria-pressed={lang === locale}
        onclick={() => {
          draft.translations[lang] ??= { title: '' }
          locale = lang
        }}
      >
        {lang}
      </button>
    {/each}
    {#if Object.keys(draft.translations).length > 1}
      <button
        type="button"
        onclick={() => {
          delete draft.translations[locale]
          locale = Object.keys(draft.translations)[0]
        }}
      >
        Remove translation
      </button>
    {/if}
  </div>
  {#if manager}
    {#if relationships?.error}
      <button type="button" onclick={() => relationships?.refresh()}>
        Retry venue and layer choices
      </button>
    {:else if !relationships?.current}
      <div class="h-24 animate-pulse rounded-lg bg-neutral-200"></div>
    {:else}
      <details>
        <summary>Direct venues and layers</summary>
        <label
          >Direct locations<select
            multiple
            class={field}
            bind:value={draft.locationIds}
          >
            {#each relationships.current.venues as venue}
              <option value={venue.id}>{venue.name}</option>
            {/each}
          </select></label
        >
        {#if draft.type === 'event' && draft.parentId}
          <p>Leave empty to use the programme venue.</p>
        {/if}
        {#if relationships.current.layers.some(l => l.memberType === 'event')}
          <label
            >Event layer membership<select
              multiple
              class={field}
              bind:value={draft.layerIds}
            >
              {#each relationships.current.layers.filter(
                l => l.memberType === 'event',
              ) as l}
                <option value={l.id}>{l.name}</option>
              {/each}
            </select></label
          >
        {/if}
        {#if draft.type === 'programme'}
          <label
            >Presented layers<select
              multiple
              class={field}
              bind:value={draft.programmeLayerIds}
            >
              {#each relationships.current.layers as l}
                <option value={l.id}>{l.name}</option>
              {/each}
            </select></label
          >
        {/if}
      </details>
    {/if}
  {/if}
  {#if manager && draft.purpose !== 'pickupWindow' && draft.purpose !== 'dropoffWindow'}
    <label
      >Access<select
        class={field}
        value={draft.accessMode ?? 'registration'}
        onchange={e =>
          (draft.accessMode = e.currentTarget.value as EventContent['accessMode'])}
      >
        <option value="walkIn">Walk-in</option>
        <option value="registration">Free registration with admission</option>
        {#if draft.type === 'event' && draft.parentId}
          <option value="included">Included with programme registration</option>
          <option value="reservation">Programme registration and separate seat</option>
        {/if}
      </select></label
    >
  {/if}
  <label
    >Title<input
      required
      class={field}
      bind:value={draft.translations[locale].title}
    ></label
  >
  <label
    >Description<textarea
      class={field}
      bind:value={draft.translations[locale].description}
    ></textarea></label
  >
  {#if manager}
    <EventArtwork
      {projectId}
      value={draft.artworkRevisionId}
      change={value => (draft.artworkRevisionId = value)}
    />
  {/if}
  <label
    >Image URL<input
      type="url"
      placeholder="https://"
      class={field}
      value={draft.translations[locale].image ?? ''}
      oninput={e => {
        draft.translations[locale].image = e.currentTarget.value || undefined
      }}
    ></label
  >
  <label
    >Image description<input
      class={field}
      bind:value={draft.translations[locale].alt}
    ></label
  >
  {#if manager}
    {#if selectedVenues}
      <div>
        <h3 class="font-semibold">Features</h3>
        {#each selectedVenues as venue}
          <p>{venue.title}</p>
        {/each}
      </div>
    {:else}
      <fieldset class="grid gap-2">
        <legend>Venues · {draft.featureIds.length} selected</legend>
        <div class="flex flex-wrap gap-2">
          {#each draft.featureIds as featureId}
            <button
              type="button"
              class="bg-panel rounded p-2"
              onclick={() => {
                draft.featureIds = draft.featureIds.filter(v => v !== featureId)
              }}
            >
              {featureId} ×
            </button>
          {/each}
        </div>
        <input
          aria-label="Find venues"
          class={field}
          placeholder="Find a Feature by name or ID"
          bind:value={search}
        >
        <div class="max-h-36 overflow-auto">
          {#each venues?.current ?? [] as item}
            <label class="flex gap-2 py-1"
              ><input
                type="checkbox"
                checked={draft.featureIds.includes(item.id)}
                onchange={e => {
                  draft.featureIds = e.currentTarget.checked
                    ? [...draft.featureIds, item.id]
                    : draft.featureIds.filter(v => v !== item.id)
                }}
                value={item.id}
              >{item.title} · {item.id}</label
            >
          {/each}
        </div>
      </fieldset>
    {/if}
    <details>
      <summary>Properties and access</summary>
      <div class="grid gap-3 py-3">
        <label
          >Add a property<select
            class={field}
            aria-label="Add a property"
            value=""
            onchange={e => {
              const item = fields?.current?.find(p => p.id === e.currentTarget.value)
              if (!item) return
              const { id, dataType } = item
              if (dataType === 'dateRange' || dataType === 'timeRange')
                draft.properties[id] = { dataType, value: ['', ''] }
              else if (dataType === 'number')
                draft.properties[id] = { dataType, value: 0 }
              else if (dataType === 'boolean')
                draft.properties[id] = { dataType, value: false }
              else draft.properties[id] = { dataType, value: '' }
              e.currentTarget.value = ''
            }}
          >
            <option value="">Choose a project property</option>
            {#each fields?.current ?? [] as item}
              <option value={item.id} disabled={!!draft.properties[item.id]}>
                {item.key} · {item.dataType} · {item.audience}
              </option>
            {/each}
          </select></label
        >
        {#each Object.entries(draft.properties) as [key, property] (key)}
          <fieldset>
            <legend>{fields?.current?.find(p => p.id === key)?.key ?? key}</legend>
            {#if property.dataType === 'boolean'}
              <label
                ><input
                  type="checkbox"
                  checked={property.value}
                  onchange={e => {
                    draft.properties[key] = {
                      dataType: 'boolean',
                      value: e.currentTarget.checked,
                    }
                  }}
                >
                Yes</label
              >
            {:else if property.dataType === 'dateRange' ||
              property.dataType === 'timeRange'}
              {#each [0, 1] as index}
                <input
                  class={field}
                  aria-label={index ? 'Range end' : 'Range start'}
                  type={property.dataType === 'dateRange' ? 'date' : 'time'}
                  value={property.value[index]}
                  required
                  onchange={e => {
                    const target = draft.properties[key]
                    if (
                      target.dataType === 'dateRange' ||
                      target.dataType === 'timeRange'
                    )
                      target.value[index] = e.currentTarget.value
                  }}
                >
              {/each}
            {:else}
              <input
                class={field}
                aria-label={key}
                type={property.dataType === 'link' ? 'url' : property.dataType}
                step="any"
                required
                value={property.value}
                onchange={e => {
                  const target = draft.properties[key]
                  if (target.dataType === 'number')
                    target.value = e.currentTarget.valueAsNumber
                  else if (
                    target.dataType === 'text' ||
                    target.dataType === 'link' ||
                    target.dataType === 'date'
                  )
                    target.value = e.currentTarget.value
                }}
              >
            {/if}
            <button
              type="button"
              onclick={() => {
                delete draft.properties[key]
              }}
            >
              Remove property
            </button>
          </fieldset>
        {/each}
        <h3 class="font-semibold">Event access</h3>
        {#each Object.entries(draft.permissions) as [user, role]}
          <div class="flex flex-wrap justify-between gap-2">
            {user} · {role}<button
              type="button"
              onclick={() => {
                delete draft.permissions[user]
              }}
            >
              Revoke
            </button>
          </div>
        {/each}
        <label>User ID<input class={field} bind:value={member}></label>
        <label
          >Event role<select class={field} bind:value={grant}>
            <option>editor</option>
            <option>publisher</option>
            <option>steward</option>
          </select></label
        >
        <button
          type="button"
          class={field}
          disabled={!member.trim()}
          onclick={() => {
            draft.permissions[member.trim()] = grant
            member = ''
          }}
        >
          Add or update role
        </button>
      </div>
    </details>
  {/if}
  {#if manager && revisionId && id}
    <PeopleEditor {projectId} eventId={id} />
  {/if}
  <label>Reason for change<input required class={field} bind:value={reason}></label>
  {#if notice}
    <p role="alert" class="break-words text-red-600">{notice}</p>
  {/if}
  <div class="flex gap-3">
    <button
      type="submit"
      disabled={busy}
      class="bg-foreground text-panel rounded-md px-4 py-2"
    >
      Save event
    </button><button type="button" onclick={close}>Cancel</button>
  </div>
</form>
