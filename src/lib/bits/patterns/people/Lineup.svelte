<script lang="ts">
// SVELTE
import { tick, untrack } from 'svelte'
import { prefersReducedMotion } from 'svelte/motion'
import { slide } from 'svelte/transition'
// ICONS
import ProfileLinkIcon from 'virtual:icons/lucide/contact-round'
import RemoveIcon from 'virtual:icons/lucide/x'
import PersonIcon from 'virtual:icons/lucide/user-round'
import PlusIcon from 'virtual:icons/proicons/add'
// BITS
import { fieldLabelStyles } from '#lib/bits/custom/form/fieldTypography.styles.js'
// COMPONENTS
import ProviderOriginalDot from '../forms/localLocationAddress/ProviderOriginalDot.svelte'
import AppearanceFields from './AppearanceFields.svelte'
// I18N
import { contentStorageTag } from '#lib/i18n/contentRecords.js'
// API
import {
  saveLineup,
  lineupHistory,
  type peopleEditor,
  type directory,
} from '#lib/api/people.remote.js'
// DOMAIN
import { appearanceRows } from '#lib/people/appearanceRows.js'
import { creditName } from '#lib/people/honorific.js'
import {
  translations,
  hasAppearanceOverrides,
  editTranslation,
  socialKeys,
  type Member,
  type PeopleEdit,
} from '#lib/people/model.js'
let {
  draft,
  showLanguages,
  stage,
  selectedLocales,
  locales,
  editing,
  localeKey,
  showEdition,
  projectId,
  item,
  data,
  refresh,
}: {
  draft?: PeopleEdit
  showLanguages: () => void
  stage?: (edit: PeopleEdit, changed: boolean) => void
  selectedLocales: string[]
  locales: string[]
  editing: boolean
  localeKey: string
  showEdition: boolean
  projectId: string
  item: Awaited<ReturnType<typeof peopleEditor>>[number]
  data: Awaited<ReturnType<typeof directory>>
  refresh: () => Promise<void>
} = $props()
let rows = $state<Member[]>(
  untrack(() =>
    structuredClone($state.snapshot(draft?.members ?? item.members ?? item.inherited)),
  ),
)
let search = $state(''),
  busy = $state(false),
  notice = $state(''),
  replace = $state(-1)
const feature = $derived(!item.eventId)
const locale = $derived(contentStorageTag(localeKey))
const roleLabel = $derived(showEdition ? item.label + ' · ' + item.edition : item.label)
let searching = $state(false)
let picker = $state<HTMLInputElement>()
let expanded = $state<number | null>(null)
const dirty = $derived(
  JSON.stringify(rows) !== JSON.stringify(item.members ?? item.inherited),
)
// Stage plain snapshots only. Reading the parent draft reactively here would echo every keystroke.
let last = untrack(() => JSON.stringify(rows))
$effect(() => {
  if (!feature || !editing || !stage) return
  const serialized = JSON.stringify(rows)
  if (last === serialized) return
  last = serialized
  const { edition, role, version } = item
  const changed = dirty
  untrack(() =>
    stage?.(
      {
        edition,
        role,
        version: draft?.version ?? version,
        members: JSON.parse(serialized),
      },
      changed,
    ),
  )
})
// Reset can leave the form in edit mode. Restore the committed rows without emitting a new edit.
$effect(() => {
  if (!feature) return
  const restored = JSON.stringify(draft?.members ?? item.members ?? item.inherited)
  if (restored === last) return
  last = restored
  rows = JSON.parse(restored)
  expanded = null
  replace = -1
  search = ''
  searching = false
})
function localized(values?: Record<string, string> | null): string {
  return (
    values?.[locale] ?? values?.en ?? Object.values(values ?? {}).find(Boolean) ?? ''
  )
}
async function choose(index = -1): Promise<void> {
  replace = index
  search = ''
  searching = true
  await tick()
  picker?.focus()
}
let showHistory = $state(false)
const history = $derived(
  showHistory
    ? lineupHistory({
        projectId,
        featureId: item.featureId,
        eventId: item.eventId,
        edition: item.edition,
        role: item.role,
        meta: { isAdminRequest: true },
      })
    : null,
)
const localFields = ['name', 'title', 'bio'] as const
const input = 'w-full min-w-0 rounded-md border p-2'
const results = $derived(
  data.people
    .filter(
      p =>
        !rows.some(r => r.personId === p.id) &&
        Object.values(p.profile.name)
          .join(' ')
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
    )
    .slice(0, 10),
)
async function save(reset = false): Promise<void> {
  if (feature) return
  busy = true
  try {
    const { edition, eventId, featureId, role, version } = item
    await saveLineup({
      projectId,
      edition,
      eventId,
      featureId,
      role,
      version,
      // An event override copies the display values, never the feature's review receipts.
      members: reset
        ? null
        : $state.snapshot(rows).map(row => {
            delete row.overrides.review
            return row
          }),
      meta: { isAdminRequest: true },
    })
    await refresh()
  } catch {
    notice = 'Could not save. Check links and reload if someone changed the lineup.'
  } finally {
    busy = false
  }
}
// Measure again after the outro releases its width so wrapped roles glide back too.
function movePeople(target: Element): void {
  if (editing || prefersReducedMotion.current) return
  const group = target.closest('[data-people-group]')
  if (!group) return
  const previous = Array.from(group.querySelectorAll('article'), node => ({
    node,
    bounds: node.getBoundingClientRect(),
  }))
  requestAnimationFrame(() => {
    for (const { node, bounds } of previous) {
      if (!node.isConnected || prefersReducedMotion.current) continue
      const next = node.getBoundingClientRect()
      const dx = bounds.left - next.left,
        dy = bounds.top - next.top
      if (dx || Math.abs(dy) > 8)
        node.animate(
          [
            { transform: 'translate(' + dx + 'px,' + dy + 'px)' },
            { transform: 'none' },
          ],
          { duration: 210, easing: 'ease-out' },
        )
    }
  })
}
</script>

<svelte:element
  this={feature ? 'article' : 'div'}
  class={feature ? 'min-w-0 px-6' : 'min-w-0'}
>
  <fieldset
    class={feature ? 'min-w-0' : 'grid min-w-0 gap-3 rounded-lg border p-4'}
    disabled={busy}
    aria-label={roleLabel}
  >
    {#if feature}
      <div class="mb-1 flex min-h-6 items-center gap-3">
        <span class={fieldLabelStyles}>{roleLabel}</span>
        {@render addPerson()}
      </div>
    {:else}
      <legend class="px-2 font-semibold">
        {item.label} ·
        {item.featureId
          ? item.eventId
            ? item.featureId
            : item.edition.startsWith('layer-')
              ? 'Feature'
              : item.edition
          : 'Event'}
        · v{item.version}
      </legend>
      {#if item.eventId && item.featureId}
        <p>{item.members === null ? 'Inherited from feature' : 'Reading override'}</p>
      {/if}
    {/if}
    {#if editing && feature}
      {@render searchPeople()}
    {/if}
    <div
      class={feature ? 'grid min-w-0 gap-1.5 text-sm leading-6' : 'grid min-w-0 gap-3'}
    >
      {#each rows as row, index (row.personId)}
        {@const person = data.people.find(p => p.id === row.personId)?.profile}
        {@const patch = row.overrides}
        {@const portrait =
          patch.portrait === undefined ? person?.portrait : patch.portrait}

        {@const names = person
          ? translations(person, patch, 'name')
          : (patch.name ?? {})}
        {@const title = person
          ? translations(person, patch, 'title')
          : (patch.title ?? {})}
        {@const name =
          creditName({ name: names, title }, locale) ||
          (names[locale] === undefined && names.en === undefined
            ? localized(names)
            : '')}
        {@const details =
          editing ||
          (person
            ? appearanceRows(person, patch, locales).length > 0 ||
              patch.portrait !== undefined ||
              person.links?.length ||
              patch.links?.length ||
              socialKeys.some(
                key => person.socials[key] || patch.socials[key] !== undefined,
              )
            : localized(patch.title)?.trim() || localized(patch.bio)?.trim())}
        {@const open = !!details && expanded === index}
        {#if !feature}
          <div class="grid min-w-0 gap-2 border-b pb-3">
            <div class="flex flex-wrap items-center gap-3">
              {#if portrait && data.images.some(i => i.id === portrait)}
                <img
                  class="size-12 rounded-full object-cover"
                  alt=""
                  src={'/api/images/revisions/' + portrait + '?t=c_fill,h_128,w_128'}
                >
              {/if}
              <strong
                >{(person ? translations(person, patch, 'name').en : patch.name?.en) ??
                  Object.values(person?.name ?? {})[0] ??
                  'Display credit'}</strong
              >
              {#if person && !person.published}
                <small>Private profile</small>
              {/if}
              <button type="button" class="underline" onclick={() => (replace = index)}>
                Change
              </button>
              <button
                type="button"
                class="underline"
                onclick={() => {
                  rows.splice(index, 1)
                  replace = -1
                }}
              >
                Remove
              </button>
            </div>
          </div>
        {:else}
          {@const customized =
            !editing && !!person && hasAppearanceOverrides(patch, person, locales)}
          <div class="group/assignment relative flex min-w-0 items-center gap-1">
            {#snippet identity()}
              {#if patch.upload}
                <img
                  class="size-11 shrink-0 rounded-full object-cover"
                  src={patch.upload}
                  alt=""
                >
              {:else if portrait && data.images.some(image => image.id === portrait)}
                <img
                  class="ring-border/50 size-11 shrink-0 rounded-full object-cover ring-1"
                  src={'/api/images/revisions/' + portrait + '?t=c_fill,h_128,w_128'}
                  alt=""
                  loading="lazy"
                >
              {:else}
                <span
                  class="bg-muted text-muted-foreground grid size-11 shrink-0 place-items-center rounded-full"
                  aria-hidden="true"
                  ><PersonIcon class="size-5" /></span
                >
              {/if}
              <span class="min-w-0">
                <span
                  class={[
                    'text-base leading-6 font-medium break-words whitespace-normal',
                    details &&
                      'text-primary decoration-primary/40 underline underline-offset-4 group-hover:decoration-current group-focus-visible:decoration-current',
                  ]}
                  >{name || 'Display credit'}</span
                >
              </span>
            {/snippet}
            {#if details}
              <button
                type="button"
                class="group focus-visible:outline-primary flex min-w-0 cursor-pointer items-center gap-3 rounded-md text-left after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-offset-4"
                aria-expanded={open}
                title={customized
                  ? 'Customized for this feature. Expand for original profile values.'
                  : undefined}
                onclick={event => {
                  movePeople(event.currentTarget)
                  expanded = open ? null : index
                  if (replace >= 0) {
                    replace = -1
                    searching = false
                  }
                }}
              >
                {@render identity()}
              </button>
            {:else}
              <span class="flex min-w-0 items-center gap-3">{@render identity()}</span>
            {/if}
            {#if customized && person}
              <span class="relative inline-flex shrink-0" data-appearance-override>
                <ProviderOriginalDot
                  shared
                  profile
                  field="Title and name"
                  original={creditName(person, locale)}
                />
              </span>
            {/if}
            {#if person && row.personId}
              <a
                class="text-muted-foreground hover:bg-muted hover:text-primary focus-visible:outline-primary relative inline-flex size-7 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 pointer-coarse:size-10"
                href={'/admin/people/' + encodeURIComponent(row.personId)}
                data-tooltip="Open shared profile"
                aria-label={'Open shared profile for ' + (name || roleLabel)}
              >
                <span class="sr-only">Open shared profile</span>
                <ProfileLinkIcon class="size-3.5" aria-hidden="true" />
              </a>
            {/if}
            {#if editing}
              <button
                type="button"
                aria-label={'Remove ' + (name || roleLabel)}
                class="text-muted-foreground hover:bg-muted hover:text-primary relative ml-auto grid size-10 shrink-0 place-items-center rounded-full group-focus-within/assignment:opacity-100 group-hover/assignment:opacity-100 focus-visible:opacity-100 pointer-fine:opacity-0"
                onclick={() => {
                  rows.splice(index, 1)
                  if (expanded === index) expanded = null
                  else if (expanded !== null && expanded > index) expanded--
                  searching = false
                }}
              >
                <RemoveIcon class="size-4" />
              </button>
            {/if}
          </div>
        {/if}
        {#if feature &&
          (open || (editing && (patch.review || patch.localized?.length)))}
          <div
            transition:slide|local={{
              duration: editing || prefersReducedMotion.current ? 0 : 210,
            }}
            onoutroend={event => movePeople(event.currentTarget)}
            hidden={editing && !open}
            class={open || !editing
              ? ['grid min-w-0 gap-2', editing && 'pl-5']
              : 'hidden'}
          >
            {#if editing && person && !person.published}
              <small>Private profile</small>
            {/if}
            {#if person}
              <AppearanceFields
                {open}
                reveal={() => {
                  expanded = index
                  showLanguages()
                }}
                {editing}
                {person}
                bind:patch={row.overrides}
                images={data.images}
                {selectedLocales}
                {locales}
              />
            {:else}
              {#if localized(patch.title)}
                <p>{localized(patch.title)}</p>
              {/if}
              {#if localized(patch.bio)}
                <p>{localized(patch.bio)}</p>
              {/if}
            {/if}
          </div>
        {/if}
        {#if person && editing && !feature}
          <details>
            <summary class="cursor-pointer">Appearance</summary>

            <div class="grid min-w-0 gap-3 py-3">
              {#each localFields as field}
                {#each [
                  ...new Set([
                    'en',
                    'zh-hant',
                    'zh-hans',
                    ...Object.keys(person[field]),
                    ...Object.keys(patch[field] ?? {}),
                  ]),
                ] as locale}
                  {@const changed =
                    patch[field] !== undefined &&
                    (!patch.localized?.includes(field) ||
                      Object.hasOwn(patch[field] ?? {}, locale))}
                  {@const value = translations(person, patch, field)[locale] ?? ''}
                  <div>
                    <label
                      >{field} ({locale}) ·
                      {changed ? (value ? 'Overridden' : 'Hidden') : 'Inherited'}
                      <textarea
                        class={input}
                        rows={field === 'bio' ? 3 : 1}
                        {value}
                        oninput={e =>
                          editTranslation(
                            person,
                            patch,
                            field,
                            locale,
                            e.currentTarget.value,
                          )}
                      ></textarea></label
                    >
                    <button
                      class="underline"
                      type="button"
                      disabled={!changed}
                      onclick={() => editTranslation(person, patch, field, locale)}
                    >
                      Reset {field} ({locale})
                    </button>
                  </div>
                {/each}
              {/each}
              <label
                >Portrait ·
                {patch.portrait === undefined
                  ? 'Inherited'
                  : portrait
                    ? 'Overridden'
                    : 'Hidden'}
                <select
                  class={input}
                  value={portrait ?? ''}
                  onchange={e => {
                    const value = e.currentTarget.value
                    if (value === person.portrait) delete patch.portrait
                    else patch.portrait = value || null
                  }}
                >
                  <option value="">Hide portrait</option>
                  {#each data.images as image}
                    <option value={image.id}>{image.title}</option>
                  {/each}
                </select></label
              >
              <button
                type="button"
                disabled={patch.portrait === undefined}
                onclick={() => delete patch.portrait}
              >
                Reset portrait
              </button>
              {#each socialKeys as key}
                <label
                  >{key} ·
                  {patch.socials[key] === undefined
                    ? 'Inherited'
                    : patch.socials[key]
                      ? 'Overridden'
                      : 'Hidden'}
                  <input
                    class={input}
                    value={patch.socials[key] === undefined
                      ? (person.socials[key] ?? '')
                      : (patch.socials[key] ?? '')}
                    oninput={e => {
                      const value = e.currentTarget.value
                      if (value === person.socials[key]) delete patch.socials[key]
                      else patch.socials[key] = value || null
                    }}
                  ></label
                >
                <button
                  type="button"
                  disabled={patch.socials[key] === undefined}
                  onclick={() => delete patch.socials[key]}
                >
                  Reset {key}
                </button>
              {/each}
            </div>
          </details>
        {/if}
      {/each}
    </div>
    {#if editing}
      {#if !feature}
        {@render searchPeople()}
      {/if}
      {#if !feature}
        {#if !feature}
          <div class="flex flex-wrap gap-3">
            <button class="rounded border p-2" type="button" onclick={() => save()}>
              Save {item.label}
            </button>
            {#if item.eventId && item.featureId && item.members !== null}
              <button type="button" onclick={() => save(true)}>
                Restore feature lineup
              </button>
            {/if}
          </div>
        {/if}
        {#if item.version}
          <details bind:open={showHistory}>
            <summary class="cursor-pointer">Assignment history</summary>
            {#if history?.current}
              {#each history.current as revision}
                <p>
                  v{revision.version} · {revision.createdAt} UTC ·
                  {revision.inherited
                    ? 'Inherited'
                    : revision.ids
                        .map(
                          id =>
                            data.people.find(p => p.id === id)?.profile.name.en ??
                            id ??
                            'Display credit',
                        )
                        .join(', ') || 'Empty'}
                </p>
              {/each}
            {:else if showHistory}
              <div class="bg-muted h-16 animate-pulse"></div>
            {/if}
          </details>
        {/if}
        <output>{notice}</output>
      {/if}
    {/if}
  </fieldset>
</svelte:element>

{#snippet addPerson()}
  {#if editing && (item.multiple || !rows.length)}
    <button
      type="button"
      class="text-primary inline-flex shrink-0 items-center gap-1 rounded text-xs font-medium hover:underline focus-visible:underline"
      aria-label={'Add ' + item.label}
      aria-expanded={searching && replace < 0}
      onclick={() => {
        if (searching && replace < 0) searching = false
        else void choose()
      }}
    >
      <PlusIcon class="size-4" aria-hidden="true" />Add
    </button>
  {/if}
{/snippet}

{#snippet searchPeople()}
  {#if feature ? searching : replace >= 0 || item.multiple || !rows.length}
    <label
      >{replace >= 0 ? 'Replace' : 'Add'} {item.label}<input
        class={input}
        bind:this={picker}
        onkeydown={e => {
          if (feature && e.key === 'Escape') {
            e.stopPropagation()
            searching = false
            replace = -1
          }
        }}
        placeholder="Search people"
        bind:value={search}
      ></label
    >
    {#if search.trim()}
      {#each results as p}
        <button
          type="button"
          class="flex items-center gap-2 rounded border p-2"
          onclick={() => {
            rows.splice(replace < 0 ? rows.length : replace, replace < 0 ? 0 : 1, {
              personId: p.id,
              overrides: { published: true, socials: {} },
            })
            expanded = replace < 0 ? rows.length - 1 : replace
            searching = false
            search = ''
            replace = -1
          }}
        >
          {#if p.profile.portrait && data.images.some(i => i.id === p.profile.portrait)}
            <img
              class="size-9 rounded-full object-cover"
              src={'/api/images/revisions/' +
                p.profile.portrait +
                '?t=c_fill,h_128,w_128'}
              alt=""
            >
          {/if}
          {Object.values(p.profile.name).join(' · ')}
        </button>
      {:else}
        <p>No matching people</p>
      {/each}
    {/if}
  {/if}
{/snippet}
