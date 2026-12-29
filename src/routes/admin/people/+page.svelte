<script lang="ts">
// SVELTE
import { onDestroy } from 'svelte'
// ICONS
import PeopleIcon from 'virtual:icons/lucide/contact-round'
// API
import {
  peopleProjects,
  directory,
  savePerson,
  saveAppearance,
} from '#lib/api/people.remote.js'
// CONTEXT
import { getAdminCtx } from '#lib/context/admin.svelte.js'
import { getHeaderCtrl } from '#lib/context/header.svelte.js'
// COMPONENTS
import PersonFields from '#lib/bits/patterns/people/PersonFields.svelte'
// TYPES
import type { Profile, Appearance, Role } from '#lib/people/model.js'

const admin = getAdminCtx()
const header = getHeaderCtrl()
admin.setResourceType(false)
const meta = { isAdminRequest: true } as const
const projects = peopleProjects({ meta })
let projectId = $state('')
const query = $derived(projectId ? directory({ projectId, meta }) : null)
const data = $derived(query?.current)
let filter = $state('')
let person = $state<{ id?: string; version: number; profile: Profile }>()
let role = $state<Role>('author')
let target = $state('')
let busy = $state(false)
let notice = $state('')
const stop = $derived(data?.stops.find(s => s.edition + '/' + s.featureId === target))
const existing = $derived(
  data?.credits.find(
    c =>
      c.role === role && c.featureId === stop?.featureId && c.edition === stop?.edition,
  ),
)
let settings = $state<Appearance>({ published: false, socials: {} })
$effect(() => {
  header.setHeaderForIndex('People', PeopleIcon, {
    showNew: false,
    showFilter: false,
    showViewActions: false,
    showLayoutToggle: false,
    showControlBarToggle: false,
  })
  header.clearFooter()
})
onDestroy(() => header.clearFooter())
$effect(() => {
  settings =
    existing && existing.personId === person?.id
      ? structuredClone(existing.overrides)
      : { published: false, socials: {} }
})

/** Persist the displayed version. Never retry stale data automatically. */
async function save(credit = false): Promise<void> {
  if (!person || !query || busy) return
  busy = true
  notice = ''
  try {
    if (credit && stop && person.id) {
      if (
        existing?.personId &&
        existing.personId !== person.id &&
        !confirm('Replace the existing credit for this role?')
      )
        return
      await saveAppearance({
        meta,
        projectId,
        edition: stop.edition,
        featureId: stop.featureId,
        role,
        personId: person.id,
        version: existing?.version ?? 0,
        overrides: $state.snapshot(settings),
      })
    } else {
      const key = await savePerson({ meta, projectId, ...$state.snapshot(person) })
      person = { ...person, id: key, version: person.version + 1 }
    }
    await query.refresh()
    notice = credit ? 'Appearance saved' : 'Profile saved'
  } catch {
    notice =
      'Could not save. Check names, links and permissions. Reload if the record changed.'
  } finally {
    busy = false
  }
}
</script>
<svelte:head><title>People · Hype</title></svelte:head>
<div class="mx-auto h-full w-full max-w-6xl overflow-y-auto p-5 pb-32">
  <h1 class="text-2xl font-semibold">People</h1>
  {#if projects.current}
    <label
      >Project
      <select
        class="my-3 w-full rounded-md border p-2"
        bind:value={projectId}
        disabled={busy}
        onchange={() => {
          person = undefined
          target = ''
          filter = ''
          notice = ''
        }}
      >
        <option value="">Choose project</option>
        {#each projects.current as p (p.id)}
          <option value={p.id}>{p.code}</option>
        {/each}
      </select>
    </label>
  {:else}
    <div class="bg-muted h-12 animate-pulse"></div>
  {/if}
  {#if data}
    <div class="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <div class="grid min-w-0 gap-2">
        <button
          type="button"
          class="bg-primary text-primary-content rounded-md p-3"
          disabled={busy}
          onclick={() => {
            person = {
              version: 0,
              profile: {
                name: {},
                bio: {},
                portrait: '',
                socials: {},
                published: false,
              },
            }
            target = ''
            notice = ''
          }}
        >
          New person
        </button>
        <input
          aria-label="Search people"
          placeholder="Search people"
          class="min-w-0 rounded-md border p-2"
          bind:value={filter}
        >
        <div class="max-h-64 overflow-y-auto md:max-h-[60vh]">
          {#each data.people.filter(p =>
            Object.values(p.profile.name).some(n =>
              n.toLowerCase().includes(filter.toLowerCase()),
            ),
          ) as p (p.id)}
            <button
              type="button"
              class="hover:bg-muted aria-pressed:bg-muted block w-full rounded-md p-2 text-left break-words"
              aria-pressed={p.id === person?.id}
              disabled={busy}
              onclick={() => {
                person = structuredClone(p)
                target = ''
                notice = ''
              }}
            >
              {p.profile.name.en || Object.values(p.profile.name).find(Boolean)}
              <small class="block">{p.id}</small>
            </button>
          {/each}
        </div>
      </div>
      {#if person}
        <fieldset class="grid min-w-0 gap-4" disabled={busy}>
          {#key person.id}
            <PersonFields value={person.profile} />
          {/key}
          <button
            class="bg-primary text-primary-content rounded-md p-3"
            type="button"
            onclick={() => save()}
          >
            Save profile
          </button>
          <output>{notice}</output>
          {#if person.id}
            <h2 class="text-xl font-semibold">Appearances</h2>
            {#each data.credits.filter(c => c.personId === person?.id) as c}
              <button
                type="button"
                class="text-left underline"
                onclick={() => {
                  target = c.edition + '/' + c.featureId
                  role = c.role
                }}
              >
                {c.role} · {c.edition} ·
                {data.stops.find(
                  s => s.featureId === c.featureId && s.edition === c.edition,
                )?.title || c.featureId}
              </button>
            {/each}
            <label
              >Event listing
              <select class="w-full min-w-0 rounded-md border p-2" bind:value={target}>
                <option value="">Choose a listing</option>
                {#each data.stops as s}
                  <option value={s.edition + '/' + s.featureId}>
                    {s.edition} · {s.title}
                  </option>
                {/each}
              </select>
            </label>
            {#if stop}
              <label
                >Role
                <select class="rounded-md border p-2" bind:value={role}>
                  <option value="author">Author</option>
                  <option value="reader">Reader</option>
                  <option value="performer">Performer</option>
                </select>
              </label>
              {#if existing?.personId && existing.personId !== person.id}
                <strong>Saving replaces an existing credit.</strong>
              {/if}
              {#key target + role}
                <PersonFields value={settings} override />
              {/key}
              <button
                class="rounded-md border p-3"
                type="button"
                onclick={() => save(true)}
              >
                Save appearance
              </button>
            {/if}
          {/if}
        </fieldset>
      {/if}
    </div>
  {:else if projectId}
    <div class="bg-muted h-72 animate-pulse rounded-md"></div>
  {/if}
</div>
