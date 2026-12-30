<script lang="ts">
// DOMAIN
import { listItems } from '#lib/properties/value.js'
// TRANSLATION REVIEW
import { MultilingualReview } from '#lib/forms/multilingualReview.svelte.js'
import MultilingualReviewPanel from '../translationReview/MultilingualReviewPanel.svelte'
import TranslationSuggestion from '../translationReview/TranslationSuggestion.svelte'
import { shortLocaleLabel } from '#lib/bits/custom/localeControls/localeControls.js'
import { canonicalContentTag, contentFormKey } from '#lib/i18n/contentRecords.js'
import { isGeneratedTranslation } from '#lib/i18n/verification.js'
import { automaticTranslationFromRow } from '#lib/i18n/automaticSchema.js'

// ICONS
import TextIcon from 'virtual:icons/lucide/type'
import ParagraphIcon from 'virtual:icons/lucide/align-left'
import ListIcon from 'virtual:icons/lucide/list'
import TranslateIcon from 'virtual:icons/lucide/languages'
// I18N
import { m } from '#lib/i18n.js'
// BITS
import FeatureLanguageToggle from './FeatureLanguageToggle.svelte'
import PeopleEditor from '../../people/PeopleEditor.svelte'
import FeatureFieldLinks from '../formFeatureField/components/FeatureFieldLinks.svelte'

import FieldLocales from '../contentLocaleDefaults/FieldLocales.svelte'
import { normalizeContentLocales } from '#lib/content-locales/model.js'
import { TextArea, TextInput } from '#lib/bits/custom/form/index.js'
import * as FormI18nSectionPrimitive from '#lib/bits/patterns/forms/formI18nSection/components/index.js'
import { FormFacetNav } from '#lib/bits/patterns/forms/formFacetNav/index.js'
import { FormFeatureFieldsSection } from '#lib/bits/patterns/forms/formFeatureFieldsSection/index.js'
import { FormFeatureSectionHeader } from '#lib/bits/patterns/forms/formFeatureSectionHeader/index.js'
// STYLES
import {
  FORM_FEATURE_FIELDS_ROOT_CLASS,
  FORM_FEATURE_FIELDS_SECTION_CLASS,
  FORM_FEATURE_FIELDS_TRANSLATABLE_CARD_CLASS,
  FORM_FEATURE_FIELDS_TRANSLATABLE_GRID_CLASS,
  FORM_FEATURE_FIELDS_TRANSLATABLE_SECTION_CLASS,
} from './formFeatureFields.styles'
// TYPES
import type { FormFeatureFieldsProps } from './formFeatureFields.types'

const fieldPrefix = $props.id()
let multilingual = $state(false)
let {
  people,
  onReveal,
  onTranslation,
  localeKey,
  locales,
  nonTranslatableItems,
  translatableSpecifierItems,
  isEditing = true,
  previousAction = null,
  nextAction = null,
  onTranslate,
  onResetLocale,
  onToggleGenAI,
  onValueChange,
}: FormFeatureFieldsProps = $props()

// Keep one structured value per property. URLs and localized labels share a single editor keyed by stable ID.
const linkFields = $derived(
  nonTranslatableItems.filter(
    item => item.property.dataType === 'link' && (isEditing || item.value),
  ),
)
const ordinaryFields = $derived(
  nonTranslatableItems.filter(item => item.property.dataType !== 'link'),
)
const stored = $derived(
  normalizeContentLocales(
    translatableSpecifierItems.flatMap(p => Object.keys(p.i18n ?? {})),
  ),
)
const available = $derived(
  normalizeContentLocales([
    ...locales,
    ...stored,
    ...(linkFields.length ? ['en', 'zh-Hant', 'zh-Hans'] : []),
    ...(translatableSpecifierItems.some(item => item.propertyId === 'ZkXV20T2Bsa7')
      ? ['en', 'zh-Hant', 'zh-Hans']
      : []),
  ]),
)
let root: HTMLDivElement
const review = new MultilingualReview(
  () =>
    translatableSpecifierItems.flatMap(property =>
      available.map(locale => ({
        key: `${property.propertyId}:${locale}`,
        field: property.propertyId,
        locale,
        value: property.i18n?.[contentFormKey(locale)]?.value ?? '',
        automatic: automaticTranslationFromRow(
          property.i18n?.[contentFormKey(locale)],
          'value',
        ),
        proposed: automatic =>
          onTranslation?.(property.propertyId, contentFormKey(locale), automatic),
        set: (text, automatic, edited) => {
          if (automatic && onTranslation)
            onTranslation(
              property.propertyId,
              contentFormKey(locale),
              automatic,
              text,
              edited,
            )
          else onValueChange(property.propertyId, contentFormKey(locale), text)
        },
      })),
    ),
  () => isEditing,
  () => onReveal?.(),
)

function resolvePropertyLabel(
  property: FormFeatureFieldsProps['translatableSpecifierItems'][number],
  locale: FormFeatureFieldsProps['locales'][number],
): string {
  return (
    (property.property?.i18n?.[locale] as { label?: string } | undefined)?.label ??
    (property.property?.i18n?.en as { label?: string } | undefined)?.label ??
    property.property?.key ??
    property.propertyId
  )
}
</script>

<div bind:this={root} class={FORM_FEATURE_FIELDS_ROOT_CLASS}>
  <MultilingualReviewPanel {review} />
  {#if ordinaryFields.length > 0}
    {#if people}
      <FormFeatureSectionHeader title={m.feature__fields_title()} issues={[]}>
        {#snippet left()}
          <ListIcon class="text-primary size-6" />
        {/snippet}</FormFeatureSectionHeader
      >
    {/if}
    <FormFeatureFieldsSection
      class={people ? '' : FORM_FEATURE_FIELDS_SECTION_CLASS}
      {localeKey}
      items={ordinaryFields}
      {isEditing}
    />
  {/if}

  {#if people}
    <PeopleEditor
      {...people}
      {localeKey}
      {isEditing}
      locales={available}
      bind:multilingual
    />
  {/if}
  {#if translatableSpecifierItems.length > 0 || linkFields.length}
    <section class={FORM_FEATURE_FIELDS_TRANSLATABLE_SECTION_CLASS}>
      <FieldLocales
        bind:expanded={multilingual}
        locales={available}
        {stored}
        editing={isEditing}
      >
        {#snippet header(controls)}
          <FormFeatureSectionHeader
            class="h-auto! grid-cols-[auto_minmax(0,1fr)_auto]! gap-x-2! @min-[520px]:gap-x-4! [&_h2]:text-left! [&>div:last-child]:max-w-[48vw]!"
            title={m.feature__translatable_fields_title()}
            subtitle={m.feature__translatable_fields_subtitle()}
            issues={[]}
          >
            {#snippet left()}
              <TranslateIcon class="text-primary size-6" />
            {/snippet}
            {#snippet right()}
              <div class="flex min-w-0 flex-wrap items-center justify-end gap-1">
                {@render controls()}
                <FeatureLanguageToggle bind:expanded={multilingual} />
              </div>
            {/snippet}
          </FormFeatureSectionHeader>
        {/snippet}
        {#snippet children(shown, expanded)}
          {@const ordered = [
            canonicalContentTag(localeKey),
            ...(expanded ? shown.filter(tag => contentFormKey(tag) !== localeKey) : []),
          ]}
          <!-- Properties flow across the grid. Every language stays with its property. -->
          <div class={FORM_FEATURE_FIELDS_TRANSLATABLE_GRID_CLASS}>
            {#each linkFields as field (field.property.id)}
              <article
                class={FORM_FEATURE_FIELDS_TRANSLATABLE_CARD_CLASS}
                data-translated-property={field.property.key}
              >
                <FeatureFieldLinks
                  fieldLabel={field.property.i18n?.[localeKey]?.label ||
                    field.property.i18n?.en?.label ||
                    field.property.key}
                  shownLocales={ordered.map(contentFormKey)}
                  value={field.value}
                  cardinality={field.property.cardinality}
                  isEditing={isEditing && (field.isEditing ?? true)}
                  onChange={field.onChange}
                />
              </article>
            {/each}
            {#each translatableSpecifierItems as property (property.propertyId)}
              {@const label = resolvePropertyLabel(property, localeKey)}
              {@const isTextarea = property.property?.component === 'TextareaField'}

              {@const isList = property.property?.component === 'ListField'}
              {@const FieldIcon = isList
                ? ListIcon
                : isTextarea
                  ? ParagraphIcon
                  : TextIcon}
              <article
                class={FORM_FEATURE_FIELDS_TRANSLATABLE_CARD_CLASS}
                data-translated-property={property.property?.key ?? property.propertyId}
              >
                <div class="flex min-w-0 items-center gap-2 self-end">
                  <FieldIcon
                    class="text-muted-foreground size-4 shrink-0"
                    aria-hidden="true"
                  />
                  <strong class="text-sm">{label}</strong>
                </div>
                {#each ordered as locale, index (locale)}
                  {@const proposalKey = `${property.propertyId}:${locale}`}
                  {@const proposal = review.current(proposalKey)
                    ? review.proposals[proposalKey]
                    : undefined}
                  {@const translatedValue =
                    proposal?.value ??
                    property.i18n?.[contentFormKey(locale)]?.value ??
                    ''}
                  {@const id = `${fieldPrefix}-${property.propertyId}-${locale}`}
                  {@const accessibleLabel = index
                    ? label + ' · ' + shortLocaleLabel(locale)
                    : label}
                  {#if !isEditing}
                    <div
                      class="flex min-w-0 items-baseline pl-[15px] text-sm leading-6"
                    >
                      {#if index}
                        <span
                          data-field-locale
                          class="text-muted-foreground w-12 shrink-0 pr-2 text-center font-mono text-xs leading-[22px]"
                          >{shortLocaleLabel(locale)}</span
                        >
                      {/if}
                      <div
                        class="min-w-0 flex-1 border border-transparent px-2 py-1 break-words"
                        data-field-value={locale}
                        lang={locale}
                      >
                        {#if isList && listItems(translatedValue).length}
                          <ul aria-label={accessibleLabel} class="list-disc">
                            {#each listItems(translatedValue) as item}
                              <li>{item}</li>
                            {/each}
                          </ul>
                        {:else}
                          <p class="whitespace-pre-wrap">
                            {translatedValue.trim() || '—'}
                          </p>
                        {/if}
                      </div>
                    </div>
                  {:else}
                    <FormI18nSectionPrimitive.FormSection
                      cardClass="min-w-0 pl-[15px]"
                      contentClass="flex min-w-0 items-start"
                      {onTranslate}
                      {onResetLocale}
                      sectionKey="feature-translatable-values"
                      {isEditing}
                      showTranslationBar={false}
                    >
                      {#if index}
                        <span
                          data-field-locale
                          class="text-muted-foreground w-12 shrink-0 pt-2 pr-2 text-center font-mono text-xs leading-[22px]"
                          >{shortLocaleLabel(locale)}</span
                        >
                      {/if}
                      <div class="min-w-0 flex-1" data-field-value={locale}>
                        <div
                          class="flex min-w-0 flex-1 flex-col gap-2 [&[data-missing-translation=true]_input]:outline [&[data-missing-translation=true]_input]:outline-1 [&[data-missing-translation=true]_input]:outline-red-600/50 [&[data-missing-translation=true]_textarea]:outline [&[data-missing-translation=true]_textarea]:outline-1 [&[data-missing-translation=true]_textarea]:outline-red-600/50"
                          data-missing-translation={(review.started &&
                            !property.i18n?.[contentFormKey(locale)]?.value?.trim()) ||
                            undefined}
                        >
                          {#if proposal}
                            <div>
                              <TranslationSuggestion
                                copied={Boolean(proposal?.copied)}
                                value={proposal.value}
                                {label}
                                multiline={isTextarea || isList}
                                onChange={text => {
                                  proposal.value = text
                                }}
                                onAccept={edited => review.accept(proposalKey, edited)}
                                onReject={() => review.reject(proposalKey)}
                              />
                            </div>
                          {:else}
                            <div
                              class={String.raw`min-w-0 [&_.bits-form\_\_label]:hidden! [&_.bits-form\_\_field]:gap-0`}
                            >
                              {#if isList}
                                <textarea
                                  {id}
                                  aria-label={accessibleLabel}
                                  aria-describedby={`${id}-hint`}
                                  rows="1"
                                  class="border-border/30 hover:border-border/60 focus-visible:border-primary/70 block w-full rounded-md border bg-transparent px-2 py-1 text-sm leading-6 focus-visible:outline-none"
                                  value={translatedValue}
                                  oninput={event =>
                                    onValueChange(
                                      property.propertyId,
                                      contentFormKey(locale),
                                      event.currentTarget.value,
                                    )}
                                ></textarea>
                                <p id={`${id}-hint`} class="sr-only">
                                  One item per line
                                </p>
                              {:else if isTextarea}
                                <TextArea
                                  textareaAttrs={{ 'aria-label': accessibleLabel }}
                                  {id}
                                  name=""
                                  label=""
                                  value={translatedValue}
                                  isTranslated={index > 0}
                                  isGenAI={Boolean(
                                    proposal ||
                                      isGeneratedTranslation(
                                        property.i18n?.[contentFormKey(locale)],
                                        'value',
                                      ),
                                  )}
                                  {isEditing}
                                  onToggleGenAI={() => {
                                    if (!proposal)
                                      onToggleGenAI(
                                        property.propertyId,
                                        contentFormKey(locale),
                                      )
                                  }}
                                  onValueChange={nextValue => {
                                    onValueChange(
                                      property.propertyId,
                                      contentFormKey(locale),
                                      nextValue,
                                    )
                                  }}
                                />
                              {:else}
                                <TextInput
                                  inputAttrs={{ 'aria-label': accessibleLabel }}
                                  {id}
                                  name=""
                                  label=""
                                  value={translatedValue}
                                  isTranslated={index > 0}
                                  isGenAI={Boolean(
                                    proposal ||
                                      isGeneratedTranslation(
                                        property.i18n?.[contentFormKey(locale)],
                                        'value',
                                      ),
                                  )}
                                  {isEditing}
                                  onToggleGenAI={() => {
                                    if (!proposal)
                                      onToggleGenAI(
                                        property.propertyId,
                                        contentFormKey(locale),
                                      )
                                  }}
                                  onValueChange={nextValue => {
                                    onValueChange(
                                      property.propertyId,
                                      contentFormKey(locale),
                                      nextValue,
                                    )
                                  }}
                                />
                              {/if}
                            </div>
                          {/if}
                        </div>
                      </div>
                    </FormI18nSectionPrimitive.FormSection>
                  {/if}
                {/each}
              </article>
            {/each}
          </div>
        {/snippet}
      </FieldLocales>
    </section>
  {/if}

  <FormFacetNav {previousAction} {nextAction} />
</div>
