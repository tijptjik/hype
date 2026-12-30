<script lang="ts">
// SVELTE
import { untrack } from 'svelte'
import { page } from '$app/state'
import { goto, beforeNavigate } from '$app/navigation'
// BITS-UI
import { Tooltip } from 'bits-ui'
// NOTIFICATIONS
import { toast } from 'svelte-sonner'
// ICONS
import Lock from 'virtual:icons/lucide/lock'
import Unlock from 'virtual:icons/lucide/lock-open'
import PeopleIcon from 'virtual:icons/lucide/contact-round'
import Person from 'virtual:icons/lucide/user-round'
// API
import { peopleProjects, directory, savePerson } from '#lib/api/people.remote.js'
// CONTEXT
import { getHeaderCtrl } from '#lib/context/header.svelte.js'
import { getAdminCtx } from '#lib/context/admin.svelte.js'
// COMPONENTS
import * as Main from '#lib/bits/custom/main/index.js'
import FormSurface from '../forms/formSurface/FormSurface.svelte'
import { FormFeatureSectionHeader } from '../forms/formFeatureSectionHeader/index.js'
import { FEATURE_EDITOR_CONTENT_PAD_CLASS } from '../../../../routes/admin/features/[feature]/page.styles'

import FieldLocales from '../forms/contentLocaleDefaults/FieldLocales.svelte'
import AppearanceFields from './AppearanceFields.svelte'
import PersonAppearances from './PersonAppearances.svelte'
// DOMAIN
import { profileLocales } from '#lib/people/appearanceRows.js'
import { creditName } from '#lib/people/honorific.js'
import { profileFields, sharedProfile } from '#lib/people/sharedProfile.js'
import { getLocaleKey, m } from '#lib/i18n.js'
import { canonicalContentTag, contentStorageTag } from '#lib/i18n/contentRecords.js'
// TYPES
import type { Profile, Appearance } from '#lib/people/model.js'
let { id }: { id: string } = $props()
const meta = { isAdminRequest: true } as const
const creating = $derived(id === 'new')
const projects = $derived(peopleProjects({ meta }))
let choice = $state('')
const projectId = $derived(
  creating
    ? choice ||
        projects.current?.find(p => p.id === page.url.searchParams.get('project'))
          ?.id ||
        (projects.current?.length === 1 ? projects.current[0].id : '')
    : '',
)
// Existing profiles resolve by global identity, even outside the active filters.
const query = $derived(
  !creating
    ? directory({ personId: id, meta })
    : projectId
      ? directory({ projectId, meta, appearanceOnly: true })
      : null,
)
const data = $derived(query?.current)
const entry = $derived(data?.people.find(p => p.id === id))
const empty: Profile = {
  name: {},
  title: {},
  bio: {},
  portrait: '',
  images: [],
  email: '',
  socials: {},
  published: true,
}
let draft = $state<Appearance>(profileFields(empty))
let images = $state<string[]>([])
let version = $state(0)
let editing = $state(false)
let processing = $state(false)
let busy = $state(false)
let notice = $state('')
let baseline = $state('')
const editingProfile = $derived(creating || editing)
// Show all translations on entry, but start each edit with the primary language.
let expanded = $derived(!editingProfile)
const locale = $derived(contentStorageTag(getLocaleKey()))
const contributor = $derived(
  entry?.contributor[locale] ||
    entry?.contributor[canonicalContentTag(locale)] ||
    entry?.contributor.en ||
    Object.values(entry?.contributor ?? {}).find(Boolean),
)
const source = $derived(entry?.profile ?? empty)
const title = $derived(
  creating
    ? 'New person'
    : creditName(source, locale) ||
        Object.values(source.name).find(Boolean) ||
        'Person',
)
const stored = $derived(
  [
    ...Object.keys(source.name),
    ...Object.keys(source.title),
    ...Object.keys(source.bio),
  ].map(canonicalContentTag),
)
// Offer only authored languages in the viewer. Editors can add more via the picker.
const available = $derived(
  profileLocales(locale, stored).filter(
    tag => editingProfile || stored.includes(canonicalContentTag(tag)),
  ),
)
const current = $derived(JSON.stringify([draft, images]))
const dirty = $derived(
  editingProfile &&
    current !== (baseline || JSON.stringify([profileFields(empty), []])),
)
const admin = getAdminCtx()
const header = getHeaderCtrl()
let form = $state<HTMLFormElement>()
let resetKey = $state(0)
let leaving = false
// Own the standard header only while this keyed person is mounted.
$effect(() => {
  header.clearFormActions()
  header.setEditing(creating)
  return () => {
    header.clearFormActions()
    header.setEditing(false)
  }
})
$effect(() => {
  header.setHeaderForEntity(title, PeopleIcon, new Map())
  header.setCrumbs([{ name: 'People', href: '/admin/people' }])
})
$effect(() => {
  header.setFormActions({
    canEdit: creating || !!entry?.canEdit,
    disableEdit: busy || processing,
    disableSave: !data || (creating ? !projectId : !entry?.canEdit),
    dirty,
    isSubmitting: busy,
    showPublishAction: false,
    showDeleteAction: false,
    canPublish: false,
    reset: () => {
      if (!dirty) {
        cancel()
        return
      }
      if (creating) {
        draft = profileFields(empty)
        images = []
        notice = ''
      } else edit()
      resetKey++
    },
    submit: () => form?.requestSubmit(),
  })
})
$effect(() => {
  const active = header.state.isEditing
  if (!creating && active && !editing && entry?.canEdit) untrack(edit)
  if (!creating && !active && editing) editing = false
})
beforeNavigate(nav => {
  if (!leaving && (busy || (dirty && !confirm('Discard unsaved profile changes?'))))
    nav.cancel()
})
function edit(): void {
  draft = profileFields($state.snapshot(source))
  images = [...source.images]
  version = entry?.version ?? 0
  notice = ''
  baseline = JSON.stringify([draft, images])
  editing = true
}
function cancel(): void {
  if (creating) {
    leaving = true
    void goto('/admin/people')
  } else {
    editing = false
    notice = ''
  }
}
async function save(): Promise<void> {
  if (!editingProfile || processing || busy || !query) return
  if (creating ? !projectId : !entry?.canEdit) return
  const parsed = sharedProfile(draft, '', images)
  if (!parsed.success) {
    notice = parsed.error.issues[0].message
    return
  }
  busy = true
  notice = ''
  try {
    const saved = await savePerson({
      projectId: creating ? projectId : undefined,
      meta,
      id: creating ? undefined : id,
      profile: parsed.data,
      upload: draft.upload,
      version,
    })
    baseline = current
    if (!creating) header.setEditing(false)
    editing = false
    try {
      if (creating) {
        leaving = true
        await goto('/admin/people/' + encodeURIComponent(saved), { replaceState: true })
      } else {
        await query.refresh()
      }
      toast.success('Profile saved')
    } catch {
      notice = 'Profile saved. Reload to see the latest version.'
    }
  } catch {
    notice =
      'Could not save. Your draft is still here. Check permissions and whether the profile changed.'
  } finally {
    busy = false
  }
}
</script>
<svelte:head><title>{title} · People · Hype</title></svelte:head>
<Main.Root
  class="p-0"
  onDimensionsChange={(width, height) =>
    admin.view.layout.setMainDimensions(width, height)}
>
  <Main.Form
    bind:formEl={form}
    class="h-full min-h-0 overflow-y-auto bg-[var(--form-workspace)]"
    attrs={{
      'data-person-viewer': id,
      onsubmit: (event: SubmitEvent) => {
        event.preventDefault()
        void save()
      },
    }}
  >
    <FormSurface class={[FEATURE_EDITOR_CONTENT_PAD_CLASS, 'pt-0! pb-32'].join(' ')}>
      <h1 class="sr-only">{title}</h1>
      {#if creating}
        <label class="grid max-w-sm gap-2 p-6 text-sm"
          >Project
          <select
            class="rounded-md border bg-transparent p-2"
            value={projectId}
            disabled={busy || processing}
            onchange={e => {
              choice = e.currentTarget.value
              images = []
              draft.portrait = ''
              delete draft.upload
            }}
          >
            <option disabled value="">Select a project</option>
            {#each projects.current ?? [] as project}
              <option value={project.id}>{project.code}</option>
            {/each}
          </select>
        </label>
      {/if}
      {#if projects.error || query?.error}
        <p role="alert">This profile could not be loaded.</p>
      {:else if data && (entry || creating)}
        {#key [resetKey, editingProfile].join('-')}
          {#if notice}
            <output class="block px-6 py-3 text-sm">{notice}</output>
          {/if}
          <fieldset disabled={busy || processing} class="@container min-w-0">
            <FieldLocales
              locales={available}
              {stored}
              integratedToolbar
              editing={editingProfile}
              bind:expanded
            >
              {#snippet header(controls)}
                <FormFeatureSectionHeader
                  title="Profile"
                  class="h-auto! grid-cols-[auto_auto_minmax(0,1fr)]! [&>div:last-child]:max-w-full!"
                >
                  {#snippet left()}
                    <Person class="text-primary size-6" />
                  {/snippet}
                  {#snippet right()}
                    <div
                      class="flex w-full min-w-0 flex-col items-end justify-end gap-2 @min-[800px]:flex-row @min-[800px]:items-center"
                    >
                      {@render controls()}
                      {#if entry && contributor}
                        {@const PolicyIcon = entry.openEdit ? Unlock : Lock}
                        {@const explanation = entry.openEdit
                          ? m.people_edit_open()
                          : m.people_edit_restricted()}
                        <div
                          class="border-border flex min-w-0 shrink-0 items-center gap-1 border-l pl-2 @min-[800px]:max-w-1/2"
                        >
                          <span
                            class="text-muted-foreground min-w-0 text-right text-xs break-words whitespace-normal"
                          >
                            {m.people_contributed_by()}
                            <strong class="text-foreground font-medium"
                              >{contributor}</strong
                            >
                          </span>
                          <Tooltip.Provider delayDuration={1200}>
                            <Tooltip.Root>
                              <Tooltip.Trigger
                                type="button"
                                class="text-muted-foreground focus-visible:outline-primary grid size-8 shrink-0 place-items-center rounded-full focus-visible:outline-2"
                                aria-label={explanation}
                              >
                                <PolicyIcon class="size-4" aria-hidden="true" />
                              </Tooltip.Trigger>
                              <Tooltip.Portal>
                                <Tooltip.Content
                                  role="tooltip"
                                  side="top"
                                  sideOffset={8}
                                  collisionPadding={16}
                                  class="bits-theme bits-tooltip__content max-w-80"
                                >
                                  {explanation}
                                </Tooltip.Content>
                              </Tooltip.Portal>
                            </Tooltip.Root>
                          </Tooltip.Provider>
                        </div>
                      {/if}
                    </div>
                  {/snippet}
                </FormFeatureSectionHeader>
              {/snippet}
              {#snippet children(shown, _, selected)}
                <div class="grid min-w-0 gap-6 p-6">
                  {#if editingProfile}
                    <AppearanceFields
                      shared
                      open
                      editing
                      person={empty}
                      bind:processing
                      bind:patch={draft}
                      images={data.images}
                      selectedLocales={selected.map(contentStorageTag)}
                      locales={shown.map(contentStorageTag)}
                      reveal={() => (expanded = true)}
                    />
                  {:else}
                    <div
                      class="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,3fr)] items-start gap-2 md:grid-cols-[minmax(0,min(33%,20rem))_minmax(0,1fr)] md:gap-6"
                    >
                      <div class="grid gap-4">
                        {#if source.portrait &&
                          data.images.some(i => i.id === source.portrait)}
                          <img
                            class="aspect-square w-full max-w-80 rounded-2xl object-cover"
                            src={'/api/images/revisions/' +
                              source.portrait +
                              '?t=c_fill,h_512,w_512'}
                            alt={title}
                          >
                        {:else}
                          <div
                            class="bg-muted text-muted-foreground grid aspect-square w-full max-w-56 place-items-center rounded-xl"
                          >
                            <Person class="size-10 md:size-16" />
                          </div>
                        {/if}
                      </div>
                      <AppearanceFields
                        shared
                        open
                        editing={false}
                        person={source}
                        patch={{ socials: {}, published: source.published }}
                        images={data.images}
                        selectedLocales={selected.map(contentStorageTag)}
                        locales={shown.map(contentStorageTag)}
                        reveal={() => (expanded = true)}
                      />
                    </div>
                  {/if}
                </div>
              {/snippet}
            </FieldLocales>
          </fieldset>
        {/key}
        {#if entry}
          <PersonAppearances credits={data.credits.filter(c => c.personId === id)} />
        {/if}
      {:else if projects.loading || query?.loading}
        <div class="grid animate-pulse gap-6" aria-busy="true">
          <div class="bg-muted h-12 rounded"></div>
          <div class="grid gap-5 md:grid-cols-3">
            <div class="bg-muted aspect-square rounded-xl"></div>
            <div class="bg-muted h-56 rounded-lg md:col-span-2"></div>
          </div>
        </div>
      {:else if !creating || !projects.current?.length}
        <p>This person is unavailable.</p>
      {/if}
    </FormSurface>
  </Main.Form>
</Main.Root>
