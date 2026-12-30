<script lang="ts">
// SVELTE
import { page } from '$app/state'
import { goto } from '$app/navigation'
import { onDestroy } from 'svelte'
// ICONS
import PeopleIcon from 'virtual:icons/lucide/contact-round'
// API
import { peopleProjects, peopleIndex } from '#lib/api/people.remote.js'
// CONTEXT
import { getAdminCtx } from '#lib/context/admin.svelte.js'
import { getHeaderCtrl } from '#lib/context/header.svelte.js'
// COMPONENTS
import ResourceIndex from '#lib/bits/patterns/resource/resourceIndex/ResourceIndex.svelte'
import PeopleIndexItem from '#lib/bits/patterns/people/PeopleIndexItem.svelte'
import PeopleControls from '#lib/bits/patterns/people/PeopleControls.svelte'
const admin = getAdminCtx()
const header = getHeaderCtrl()
admin.setResourceType(false)
const meta = { isAdminRequest: true } as const
const projects = $derived(peopleProjects({ meta }))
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
$effect(() => {
  header.setHeaderForIndex('People', PeopleIcon, {
    showNew: Boolean(projects.current?.length),
    showFilter: true,
    showViewActions: true,
    showLayoutToggle: true,
    showControlBarToggle: true,
  })
  header.setCreateAction(createPerson, { label: 'New person', disabled: false })
  header.clearFooter()
})
onDestroy(() => header.clearFooter())
/** Start a shared profile in the selected authorized project when available.
 * @returns Nothing. Multiple projects remain selectable on the creation page.
 */
function createPerson(): void {
  const project = projects.current?.find(p =>
    admin.view.scope.prisms.project.includes(p.id),
  )
  void goto(
    '/admin/people/new' + (project ? '?project=' + encodeURIComponent(project.id) : ''),
  )
}
// Preserve old profile links without changing the index scope.
$effect(() => {
  const person = page.url.searchParams.get('person')
  if (person && person !== '.' && person !== '..')
    void goto('/admin/people/' + encodeURIComponent(person), { replaceState: true })
})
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
        roles={[
          ...new Set([
            'author',
            'reader',
            'performer',
            'translator',
            ...(index.current ?? []).flatMap(row => row.roles),
          ]),
        ]}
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
            <PeopleIndexItem {entity} index={position} card={false} />
          {/snippet}
          {#snippet card(entity, position)}
            <PeopleIndexItem {entity} index={position} card />
          {/snippet}
        </ResourceIndex>
      {/key}
    {/if}
  {/if}
</section>
