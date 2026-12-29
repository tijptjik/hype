<script lang="ts">
// SVELTE
import { goto } from '$app/navigation'
import { page } from '$app/state'
// CONTEXT
import { getAdminCtx } from '#lib/context/admin.svelte.js'
import { getHeaderCtrl } from '#lib/context/header.svelte.js'
// API
import { eventCreationProjects, eventSetupSelection } from '#lib/api/event.remote.js'
import { getProjectsWhichHaveLayers } from '#lib/api/project.remote.js'
// COMPONENTS
import FeatureSetup from '#lib/bits/patterns/forms/featureSetup/FeatureSetup.svelte'
import { loadSetupMaps } from '#lib/bits/patterns/forms/featureSetup/loadSetupMaps.js'
import EventFeaturePicker from '#lib/bits/patterns/events/EventFeaturePicker.svelte'
// ICONS
import CalendarIcon from 'virtual:icons/proicons/calendar'
// DOMAIN
import { eventSetupUrl } from '#lib/events/onboarding.js'
// TYPES
import type {
  FeatureSetupResults,
  FeatureSetupScope,
} from '#lib/bits/patterns/forms/featureSetup/featureSetup.types.js'

const admin = getAdminCtx()
const header = getHeaderCtrl()
admin.setResourceType(false)
const projectId = $derived(page.url.searchParams.get('projectId'))
const layerId = $derived(page.url.searchParams.get('layerId'))
const selection = $derived(
  projectId && layerId
    ? eventSetupSelection({
        projectId,
        layerId,
        ids: page.url.searchParams.getAll('feature'),
      })
    : null,
)

$effect(() => {
  header.setHeaderForEntity('New event', CalendarIcon, new Map(), {
    showFormActions: false,
  })
  header.setCrumbs([{ name: 'Events', href: '/admin/events' }])
})

/** Use the Feature catalogue and retain only maps managed by this account.
 * @param query Layer search
 * @param scope Current hierarchy
 * @returns Authorized map options
 */
async function maps(
  query: string,
  scope: FeatureSetupScope,
): Promise<FeatureSetupResults> {
  const meta = { ...admin.view.resources.queryMeta, profile: 'admin' as const }
  const [ids, projects] = await Promise.all([
    eventCreationProjects({ meta }),
    getProjectsWhichHaveLayers({
      q: '',
      conditions: { isArchived: false, isPublished: null },
      meta,
    }),
  ])
  const allowed = new Set(ids)
  return loadSetupMaps(
    admin,
    projects.data.filter(p => allowed.has(p.id)),
    query,
    scope,
  )
}
</script>

<div class="bg-base-200 flex min-h-0 flex-1 flex-col">
  {#if !selection}
    <FeatureSetup
      mapOnly
      layer={null}
      type={null}
      context={null}
      contexts={[]}
      load={maps}
      onLayer={item => void goto(eventSetupUrl({ ...item, layerId: item.id }, []))}
      onType={() => {}}
      onContext={() => {}}
      onSearch={() => {}}
    />
  {:else if selection.error}
    <div class="bg-panel m-auto rounded-xl p-8" role="alert">
      Map unavailable.
      <a class="underline" href="/admin/events/new">Choose another map</a>
    </div>
  {:else if selection.current}
    {#key page.url.search}
      <EventFeaturePicker {...selection.current} />
    {/key}
  {:else}
    <div
      aria-busy="true"
      class="bg-panel m-auto grid w-full max-w-3xl gap-4 rounded-2xl p-8"
    >
      <div class="skeleton h-9 w-2/3"></div>
      {#each Array(5) as _}
        <div class="skeleton h-12"></div>
      {/each}
    </div>
  {/if}
</div>
