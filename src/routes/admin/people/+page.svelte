<script lang="ts">
// SVELTE
import { onDestroy } from 'svelte'
// ICONS
import PeopleIcon from 'virtual:icons/lucide/contact-round'
// API
import {
  peopleProjects,
  peopleIndex,
  directory,
  savePerson,
  saveAppearance,
} from '#lib/api/people.remote.js'
// CONTEXT
import { getAdminCtx } from '#lib/context/admin.svelte.js'
import { getHeaderCtrl } from '#lib/context/header.svelte.js'
// COMPONENTS
import PeopleControls from '#lib/bits/patterns/people/PeopleControls.svelte'
import PersonFields from '#lib/bits/patterns/people/PersonFields.svelte'
// TYPES
import type { Profile, Appearance, Role } from '#lib/people/model.js'

const admin = getAdminCtx()
const header = getHeaderCtrl()
admin.setResourceType(false)
const meta = { isAdminRequest: true } as const
const projects = $derived(peopleProjects({ meta }))
let projectId = $state('')
const query = $derived(projectId ? directory({ projectId, meta }) : null)
const data = $derived(query?.current)
const index = $derived(peopleIndex({ meta, prisms: admin.view.scope.prisms }))
let visible = $state(true)
let filter = $state('')
let cards = $state(true)
let missingPhotos = $state<Record<string, boolean>>({})
let descending = $state(false)
let byRole = $state('')
const matches = $derived(
  (index.current ?? [])
    .filter(
      p =>
        (!byRole || p.roles.some(r => r === byRole)) &&
        (p.code?.includes(filter.trim().toLowerCase()) ||
          Object.values(p.profile.name).some(n =>
            n.toLowerCase().includes(filter.toLowerCase()),
          )),
    )
    .sort(
      (a, b) =>
        (descending ? -1 : 1) *
        (a.profile.name.en || Object.values(a.profile.name)[0]).localeCompare(
          b.profile.name.en || Object.values(b.profile.name)[0],
        ),
    ),
)
$effect(() => {
  header.setSearch({
    query: filter,
    indexControls: {
      layout: cards ? 'card' : 'table',
      visible,
      toggleLayout: () => (cards = !cards),
      toggleFilters: () => (visible = !visible),
    },
    placeholder: 'Search people',
    onFilter: value => (filter = value),
  })
  header.clearControlBar()
})
onDestroy(() => {
  header.setSearch(null)
  header.clearControlBar()
})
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
    showFilter: true,
    showViewActions: true,
    showLayoutToggle: true,
    showControlBarToggle: true,
  })
  header.clearFooter()
})
onDestroy(() => header.clearFooter())
$effect(() => {
  settings =
    existing && existing.personId === person?.id
      ? structuredClone($state.snapshot(existing.overrides))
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
    await Promise.all([query.refresh(), index.refresh()])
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
  {#if visible}
    <PeopleControls
      count={matches.length}
      role={byRole}
      {descending}
      change={(r, d) => {
        byRole = r
        descending = d
      }}
    />
  {/if}
  {#if index.error || projects.error}
    <button
      type="button"
      onclick={() => Promise.all([index.refresh(), projects.refresh()])}
    >
      Retry loading people
    </button>
  {:else if index.current && projects.current}
    <div
      class={person
        ? 'grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]'
        : 'grid'}
    >
      <div class="grid min-w-0 gap-2">
        <button
          type="button"
          class="bg-primary text-primary-content rounded-md p-3"
          disabled={busy || !projects.current.length}
          onclick={() => {
            projectId =
              projects.current?.find(p =>
                admin.view.scope.prisms.project.includes(p.id),
              )?.id || (projects.current?.length === 1 ? projects.current[0].id : '')
            person = {
              version: 0,
              profile: {
                name: {},
                title: {},
                images: [],
                email: '',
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
        <div class="flex items-center gap-3">
          <strong>{matches.length} {matches.length === 1 ? 'person' : 'people'}</strong>
        </div>
        <div
          class={[
            cards
              ? 'grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-3'
              : 'divide-y',
            person ? 'max-h-52 overflow-y-auto md:max-h-[60vh]' : '',
          ]}
        >
          {#each matches as p (p.id)}
            <button
              type="button"
              class="hover:bg-muted aria-pressed:bg-muted block w-full rounded-md p-2 text-left break-words"
              aria-pressed={p.id === person?.id}
              disabled={busy}
              onclick={() => {
                projectId = p.projectId
                person = {
                  id: p.id,
                  version: p.version,
                  profile: structuredClone($state.snapshot(p.profile)),
                }
                target = ''
                notice = ''
              }}
            >
              {#if cards}
                {#if p.profile.portrait &&
                  !missingPhotos[p.profile.portrait] &&
                  p.approved}
                  <img
                    src={'/api/images/revisions/' +
                      p.profile.portrait +
                      '?t=c_fill,h_256,w_256'}
                    class="mb-2 aspect-square w-full rounded-lg object-cover"
                    alt={p.profile.name.en || 'Profile'}
                    loading="lazy"
                    onerror={() => (missingPhotos[p.profile.portrait] = true)}
                  >
                {:else}
                  <span
                    class="bg-muted mb-2 grid aspect-square w-full place-items-center rounded-lg text-4xl"
                    aria-hidden="true"
                    >{(p.profile.name.en || Object.values(p.profile.name)[0]).slice(
                      0,
                      1,
                    )}</span
                  >
                {/if}
              {/if}
              {p.profile.name.en || Object.values(p.profile.name).find(Boolean)}
              <small class="block">{p.profile.title.en || p.code}</small>
            </button>
          {:else}
            <p>No people match your selection.</p>
          {/each}
        </div>
      </div>
      {#if person}
        <fieldset
          class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 break-words"
          disabled={busy}
        >
          <button
            type="button"
            class="text-left underline"
            onclick={() => (person = undefined)}
          >
            Back to people
          </button>
          {#if !person.id}
            <label
              >Project
              <select
                class="w-full rounded-md border p-2"
                bind:value={projectId}
                onchange={() => {
                  if (person) {
                    person.profile.images = []
                    person.profile.portrait = ''
                  }
                }}
              >
                <option value="">Select a project for this profile</option>
                {#each projects.current as p (p.id)}
                  <option value={p.id}>{p.code}</option>
                {/each}
              </select>
            </label>
          {/if}
          {#if data}
            {#key person.id}
              <PersonFields images={data.images} bind:value={person.profile} />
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
                <select
                  class="w-full min-w-0 rounded-md border p-2"
                  bind:value={target}
                >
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
                  <PersonFields images={data.images} bind:value={settings} override />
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
          {:else if projectId}
            <div class="bg-muted h-72 animate-pulse"></div>
          {/if}
        </fieldset>
      {/if}
    </div>
  {:else}
    <div class="bg-muted h-72 animate-pulse rounded-md"></div>
  {/if}
</div>
