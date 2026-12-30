<script lang="ts">
// ICONS
import PeopleIcon from 'virtual:icons/lucide/contact-round'
// I18N
import { m } from '#lib/i18n.js'
// API
import { peopleProjects, peopleEditor, directory } from '#lib/api/people.remote.js'
// COMPONENTS
import FeatureLanguageToggle from '../forms/formFeatureFields/FeatureLanguageToggle.svelte'
import FieldLocales from '../forms/contentLocaleDefaults/FieldLocales.svelte'
import { FormFeatureSectionHeader } from '../forms/formFeatureSectionHeader/index.js'
import Lineup from './Lineup.svelte'
// DOMAIN
import { normalizeContentLocales } from '#lib/content-locales/model.js'
import { contentStorageTag } from '#lib/i18n/contentRecords.js'
// TYPES
import type { PeopleEdit } from '#lib/people/model.js'
let {
  isEditing = false,
  multilingual = $bindable(false),
  locales = [],
  draft,
  stage,
  localeKey = 'en',
  projectId,
  featureId = '',
  eventId = '',
}: {
  multilingual?: boolean
  locales?: string[]
  draft?: string
  stage?: (edit: PeopleEdit, changed: boolean) => void
  isEditing?: boolean
  localeKey?: string
  projectId: string
  featureId?: string
  eventId?: string
} = $props()
const meta = { isAdminRequest: true } as const
const projects = $derived(peopleProjects({ meta }))
const query = $derived(
  projects.current?.some(p => p.id === projectId)
    ? peopleEditor({ projectId, featureId, eventId, meta })
    : null,
)
const data = $derived(
  query?.current?.length ? directory({ projectId, meta, appearanceOnly: true }) : null,
)
const editable = $derived(!!eventId || isEditing)
const edits = $derived<PeopleEdit[]>(isEditing ? JSON.parse(draft ?? '[]') : [])
const visible = $derived(
  query?.current?.filter(item => editable || (item.members ?? item.inherited).length) ??
    [],
)
const stored = $derived.by(() => {
  const tags = new Set<string>()
  for (const item of visible) {
    for (const row of item.members ?? item.inherited) {
      const person = data?.current?.people.find(p => p.id === row.personId)?.profile
      for (const key of ['name', 'title', 'bio'] as const) {
        for (const tag of [
          ...Object.keys(person?.[key] ?? {}),
          ...Object.keys(row.overrides[key] ?? {}),
        ])
          tags.add(tag)
      }
    }
  }
  return normalizeContentLocales(Array.from(tags))
})
</script>
{#snippet assignments(shown: string[], selected: string[] = [])}
  {#if data?.current}
    {#each visible as item (JSON.stringify([
      editable,
      projectId,
      item.featureId,
      item.eventId,
      item.edition,
      item.role,
      item.version,
    ]))}
      <Lineup
        {item}
        {localeKey}
        selectedLocales={[
          ...new Set([
            contentStorageTag(localeKey),
            ...selected.map(contentStorageTag),
          ]),
        ]}
        locales={[
          ...new Set([contentStorageTag(localeKey), ...shown.map(contentStorageTag)]),
        ]}
        draft={edits.find(
          edit => edit.role === item.role && edit.edition === item.edition,
        )}
        {stage}
        showLanguages={() => (multilingual = true)}
        editing={editable}
        showEdition={visible.some(
          other => other.role === item.role && other.edition !== item.edition,
        )}
        {projectId}
        data={data.current}
        refresh={async () => {
          await query?.refresh()
          await data?.refresh()
        }}
      />
    {/each}
  {/if}
{/snippet}
{#if visible.length && data?.current}
  {#if eventId}
    <section class="grid min-w-0 shrink-0 gap-4 border-b p-5" aria-label="People">
      <h2 class="text-xl font-semibold">People</h2>
      <p>Save each role separately. Changes here apply to this appearance only.</p>
      {@render assignments([])}
    </section>
  {:else}
    <section class="min-w-0" aria-label={m.feature__associated_people_title()}>
      <FieldLocales
        locales={normalizeContentLocales([...locales, 'en', 'zh-Hant', 'zh-Hans'])}
        {stored}
        editing={isEditing}
        bind:expanded={multilingual}
      >
        {#snippet header(controls)}
          <FormFeatureSectionHeader
            class="h-auto! grid-cols-[auto_minmax(0,1fr)_auto]! gap-x-2! @min-[520px]:gap-x-4! [&_h2]:text-left! [&>div:last-child]:max-w-[48vw]!"
            title={m.feature__associated_people_title()}
            subtitle={m.feature__associated_people_subtitle()}
            issues={[]}
          >
            {#snippet left()}
              <PeopleIcon class="text-primary size-6" />
            {/snippet}
            {#snippet right()}
              <div class="flex min-w-0 flex-wrap items-center justify-end gap-1">
                {@render controls()}
                <FeatureLanguageToggle bind:expanded={multilingual} />
              </div>
            {/snippet}
          </FormFeatureSectionHeader>
        {/snippet}
        {#snippet children(shown, expanded, selected)}
          <!-- Roles stay together in reading order at every viewport width. -->
          <div
            data-people-group
            class={editable
              ? 'grid min-w-0 gap-4 py-6'
              : 'flex min-w-0 flex-wrap items-start gap-y-4 py-6 [&>article]:max-w-full sm:[&>article]:max-w-xl'}
          >
            {@render assignments(expanded ? shown : [], selected)}
          </div>
        {/snippet}
      </FieldLocales>
    </section>
  {/if}
{:else if projects.loading || query?.loading || data?.loading}
  <div class="bg-muted h-36 animate-pulse"></div>
{/if}
