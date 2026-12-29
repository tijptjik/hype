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
import ResourceIndex from '#lib/bits/patterns/resource/resourceIndex/ResourceIndex.svelte'
import PeopleIndexItem from '#lib/bits/patterns/people/PeopleIndexItem.svelte'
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
  header.setCreateAction(null)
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
    showNew: Boolean(projects.current?.length),
    showFilter: true,
    showViewActions: true,
    showLayoutToggle: true,
    showControlBarToggle: true,
  })
  header.setCreateAction(createPerson, { label: 'New person', disabled: busy })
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
/** Open a new profile within an authorized project.
 * @returns Nothing. Project choice is deferred until creation when several are available.
 */
function createPerson(): void {
  if (busy || !projects.current?.length) return
  projectId =
    projects.current?.find(p => admin.view.scope.prisms.project.includes(p.id))?.id ||
    (projects.current?.length === 1 ? projects.current[0].id : '')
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
}

/** Open the selected directory entry without changing the current scope.
 * @param entry Authorized people index entry.
 * @returns Nothing.
 */
function editPerson(entry: (typeof matches)[number]): void {
  projectId = entry.projectId
  person = {
    id: entry.id,
    version: entry.version,
    profile: structuredClone($state.snapshot(entry.profile)),
  }
  target = ''
  notice = ''
}
</script>
<svelte:head><title>People · Hype</title></svelte:head>
<section
  class="flex min-h-0 flex-1 flex-col"
  aria-label="People"
  aria-busy={index.loading}
>
  {#if visible}
    <div class="bits-theme bg-base-200 px-4">
      <PeopleControls
        count={index.current ? matches.length : null}
        role={byRole}
        {descending}
        change={(r, d) => {
          byRole = r
          descending = d
        }}
      />
    </div>
  {/if}
  {#if index.error || projects.error}
    <button
      type="button"
      onclick={() => Promise.all([index.refresh(), projects.refresh()])}
    >
      Retry loading people
    </button>
  {:else}
    <div
      class={person
        ? 'grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_minmax(0,3fr)] md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:grid-rows-1'
        : 'contents'}
    >
      {#if index.current && !matches.length}
        <p class="text-base-content/65 p-8 text-center">
          No people match your selection.
        </p>
      {:else}
        {#key JSON.stringify([filter, byRole, descending, admin.view.scope.prisms])}
          <ResourceIndex
            entities={matches}
            layout={cards ? 'card' : 'table'}
            isInitialised={!!index.current && !!projects.current}
          >
            {#snippet row(entity, position)}
              <PeopleIndexItem
                {entity}
                index={position}
                card={false}
                selected={person?.id === entity.id}
                {busy}
                open={editPerson}
              />
            {/snippet}
            {#snippet card(entity, position)}
              <PeopleIndexItem
                {entity}
                index={position}
                card
                selected={person?.id === entity.id}
                {busy}
                open={editPerson}
              />
            {/snippet}
          </ResourceIndex>
        {/key}
      {/if}
      {#if person && projects.current}
        <div class="min-h-0 overflow-y-auto p-5 pb-32">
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
        </div>
      {/if}
    </div>
  {/if}
</section>
