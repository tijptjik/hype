<script lang="ts">
// COMPONENTS
import HonorificPicker from './HonorificPicker.svelte'
import FeatureProfileEditor from '../forms/featureLocation/FeatureProfileEditor.svelte'
import FormI18nInlineRow from '../forms/formI18nSection/components/FormI18nInlineRow.svelte'
import AppearanceLabel from './AppearanceLabel.svelte'
// API
import { translateContentField } from '#lib/api/translation.remote.js'
// I18N
import {
  canonicalContentTag,
  contentFormKey,
  contentStorageTag,
} from '#lib/i18n/contentRecords.js'
import {
  isGeneratedTranslation,
  setGeneratedTranslation,
} from '#lib/i18n/verification.js'
import { shortLocaleLabel } from '#lib/bits/custom/localeControls/localeControls.js'
// DOMAIN
import { honorifics } from '#lib/people/honorific.js'
import {
  translations,
  editTranslation,
  type Appearance,
  type Profile,
} from '#lib/people/model.js'
let {
  person,
  patch = $bindable(),
  shared = false,
  only,
  selectedLocales,
  locales,
  reveal,
}: {
  person: Profile
  patch: Appearance
  shared?: boolean
  only?: keyof typeof fields
  selectedLocales: string[]
  locales: string[]
  reveal: () => void
} = $props()
const fields = { name: 'name', description: 'bio' } as const
const labels = { name: 'Name', description: 'Biography' }
const titles = $derived(translations(person, patch, 'title'))

const selected = $derived(selectedLocales.map(canonicalContentTag))
const values = $derived.by(() => {
  const names = translations(person, patch, 'name'),
    bios = translations(person, patch, 'bio')
  return Object.fromEntries(
    selectedLocales.map(locale => [
      contentFormKey(locale),
      {
        ...patch.review?.[locale],
        name: names[locale] ?? '',
        description: bios[locale] ?? '',
      },
    ]),
  )
})
type Review = NonNullable<Appearance['review']>[string]
let before: Appearance | undefined
function metadata(tag: string): Review {
  patch.review ??= {}
  patch.review[tag] ??= {}
  return patch.review[tag]
}
function honorific(value: string): void {
  const title = honorifics.find(item => item.id === value)
  for (const tag of ['en', 'zh-hant', 'zh-hans'] as const)
    editTranslation(person, patch, 'title', tag, title?.[tag] ?? '')
}
</script>
<div class="min-w-0 [&_[data-feature-profile-editor]]:p-0!">
  <FeatureProfileEditor
    localeState={{
      selectedLocales: selected,
      visibleLocales: locales.map(canonicalContentTag),
      expanded: locales.length > 1,
    }}
    onLocaleStateChange={state => {
      if (state.expanded) reveal()
    }}
    {values}
    contextKey={only ? 'appearance-' + only : 'appearance'}
    appearanceName
    fieldConfigs={(
      [
        { key: 'name', label: 'Title and name' },
        { key: 'description', label: labels.description },
      ] as const
    ).filter(field => !only || field.key === only)}
    isEditing
    showToolbar={false}
    translate={(source, target, text) =>
      translateContentField({ source, target, text })}
    onAutomatic={(key, locale, auto) => {
      const row = metadata(contentStorageTag(locale))
      row.autoTranslated = { ...row.autoTranslated, [key]: auto }
    }}
    onTranslated={(key, locale, text, auto, humanVerified) => {
      const field = fields[key]
      const tag = contentStorageTag(locale)
      editTranslation(person, patch, field, tag, text)
      if (auto && patch[field]?.[tag] === text) {
        const row = metadata(tag)
        row.autoTranslated = { ...row.autoTranslated, [key]: auto }
        row.translationProvenance = {
          ...row.translationProvenance,
          [key]: {
            ...auto,
            acceptedValue: text,
            acceptedBy: 'pending',
            acceptedAt: new Date().toISOString(),
            humanVerified: !!humanVerified,
          },
        }
      }
    }}
  >
    {#snippet children(key, locale, start, prefix, actions)}
      {@const field = fields[key]}
      {@const label = labels[key]}
      {@const tag = contentStorageTag(locale)}
      {@const row = values[contentFormKey(locale)]}
      {@const value = translations(person, patch, field)[tag] ?? ''}
      {@const name =
        tag === locales[0] ? label : label + ' · ' + shortLocaleLabel(locale)}
      {@const generated = isGeneratedTranslation(row, key)}
      {@const changed =
        patch[field] !== undefined &&
        (!patch.localized?.includes(field) || Object.hasOwn(patch[field] ?? {}, tag))}
      <div class="group/value min-w-0">
        <div
          data-name-locale={key === 'name' ? tag : undefined}
          class={key === 'name' ? 'flex min-w-0 items-start gap-2' : ''}
        >
          {#snippet titleControl()}
            <div
              data-title-locale={tag}
              class={[
                'group/value flex min-w-0 shrink-0 items-center',
                tag === locales[0] ? 'max-w-[48%]' : 'max-w-[38%]',
              ]}
            >
              {#if tag === locales[0]}
                <HonorificPicker
                  {titles}
                  locale={tag}
                  choose={honorific}
                  custom={(locale, value) =>
                    editTranslation(person, patch, 'title', locale, value)}
                />
                {#if !shared && patch.title !== undefined}
                  <AppearanceLabel
                    label="Title"
                    original={person.title[tag]}
                    reset={() => {
                      delete patch.title
                      if (patch.localized) {
                        patch.localized = patch.localized.filter(f => f !== 'title')
                        if (!patch.localized.length) delete patch.localized
                      }
                    }}
                  />
                {/if}
              {:else if titles[tag]}
                <span
                  class="text-muted-foreground inline-flex min-h-[42px] items-center text-sm break-words"
                  data-linked-title={tag}
                  >{titles[tag]}</span
                >
              {/if}
            </div>
          {/snippet}
          {#if key === 'name' && !tag.startsWith('zh')}
            {@render titleControl()}
          {/if}
          <div class="group/value flex min-w-0 flex-1 items-start gap-1">
            <div class="min-w-0 flex-1">
              <FormI18nInlineRow
                showPreview={false}
                {value}
                label={name}
                {prefix}
                multiline={key === 'description'}
                editable
                showVerification={key === 'description'}
                isGenAI={generated}
                toolbarActions={actions}
                renderHtml={false}
                required={false}
                issues={undefined}
                attrs={{
                  oninput: (e: Event) =>
                    editTranslation(
                      person,
                      patch,
                      field,
                      tag,
                      (e.currentTarget as HTMLInputElement).value,
                    ),
                }}
                onStart={() => {
                  start()
                  before = $state.snapshot(patch)
                }}
                onCancel={() => {
                  if (before) patch = before
                }}
                onClear={() => editTranslation(person, patch, field, tag, '')}
                onToggle={() => {
                  const next = setGeneratedTranslation(
                    { ...patch.review?.[tag], [key]: value },
                    key,
                    !generated,
                  )
                  const meta = metadata(tag)
                  meta[`${key}Gen`] = next[`${key}Gen`]
                  if (next.translationProvenance)
                    meta.translationProvenance = next.translationProvenance
                }}
              />
            </div>
            {#if !shared && changed}
              <div class="pt-1.5">
                <AppearanceLabel
                  label={name}
                  original={person[field][tag]}
                  reset={() => {
                    start()
                    editTranslation(person, patch, field, tag)
                  }}
                />
              </div>
            {/if}
          </div>
          {#if key === 'name' && tag.startsWith('zh')}
            {@render titleControl()}
          {/if}
        </div>
      </div>
    {/snippet}
  </FeatureProfileEditor>
</div>
