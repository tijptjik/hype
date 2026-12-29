<script lang="ts">
// DOMAIN
import { listItems } from '#lib/properties/value.js'
// TRANSLATION REVIEW
import { MultilingualReview } from '#lib/forms/multilingualReview.svelte.js'
import MultilingualReviewPanel from '../translationReview/MultilingualReviewPanel.svelte'
import TranslationSuggestion from '../translationReview/TranslationSuggestion.svelte'
import { contentFormKey } from '#lib/i18n/contentRecords.js'
import { isGeneratedTranslation } from '#lib/i18n/verification.js'
import { automaticTranslationFromRow } from '#lib/i18n/automaticSchema.js'

// ICONS
import TextIcon from 'virtual:icons/lucide/type'
import ParagraphIcon from 'virtual:icons/lucide/align-left'
import ListIcon from 'virtual:icons/lucide/list'
import TranslateIcon from 'virtual:icons/lucide/languages'
// I18N
import { getLocaleKey, m } from '#lib/i18n.js'
// BITS
import FeatureFieldLinks from '../formFeatureField/components/FeatureFieldLinks.svelte'
import Label from '#lib/bits/custom/form/src/label/Label.svelte'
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
let {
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

// Keep one structured value per property. Both sections edit items by stable ID.
const linkFields = $derived(
  nonTranslatableItems.filter(item => item.property.dataType === 'link' && item.value),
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
  {#if nonTranslatableItems.length > 0}
    <FormFeatureFieldsSection
      class={FORM_FEATURE_FIELDS_SECTION_CLASS}
      {localeKey}
      separateLinkLabels
      items={nonTranslatableItems}
      {isEditing}
    />
  {/if}

  {#if translatableSpecifierItems.length > 0 || linkFields.length}
    <section class={FORM_FEATURE_FIELDS_TRANSLATABLE_SECTION_CLASS}>
      <FormFeatureSectionHeader
        title={m.feature__translatable_fields_title()}
        subtitle={m.feature__translatable_fields_subtitle()}
        issues={[]}
      >
        {#snippet left()}
          <TranslateIcon class="text-primary size-6" />
        {/snippet}
      </FormFeatureSectionHeader>

      <FieldLocales locales={available} {stored} editing={isEditing}>
        {#snippet children(shown)}
          {#each linkFields as field (field.property.id)}
            <div class="min-w-0 px-6 py-2">
              <FeatureFieldLinks
                mode="labels"
                fieldLabel={field.property.i18n?.[localeKey]?.label ||
                  field.property.i18n?.en?.label ||
                  field.property.key}
                shownLocales={shown.map(contentFormKey)}
                value={field.value}
                cardinality={field.property.cardinality}
                isEditing={field.isEditing ?? isEditing}
                onChange={field.onChange}
              />
            </div>
          {/each}
          {#if translatableSpecifierItems.length}
            <!-- Each locale shares the heading row and one label/control pair per field. -->
            <div
              class={FORM_FEATURE_FIELDS_TRANSLATABLE_GRID_CLASS}
              style:--locale-rows={1 + 2 * translatableSpecifierItems.length}
            >
              {#each shown as locale (locale)}
                <FormI18nSectionPrimitive.FormSection
                  cardClass={FORM_FEATURE_FIELDS_TRANSLATABLE_CARD_CLASS}
                  contentClass="contents"
                  {onTranslate}
                  {onResetLocale}
                  sectionKey="feature-translatable-values"
                  {isEditing}
                  showTranslationBar={false}
                >
                  {#snippet children()}
                    <span class="text-primary mb-2 text-xs font-semibold"
                      >{locale}</span
                    >
                    <div class="contents">
                      {#each translatableSpecifierItems as property (property.propertyId)}
                        {@const label = resolvePropertyLabel(property, locale)}
                        {@const proposalKey = `${property.propertyId}:${locale}`}
                        {@const proposal = review.current(proposalKey)
                          ? review.proposals[proposalKey]
                          : undefined}
                        {@const translatedValue =
                          proposal?.value ??
                          property.i18n?.[contentFormKey(locale)]?.value ??
                          ''}
                        {@const isTextarea =
                          property.property?.component === 'TextareaField'}

                        {@const isList = property.property?.component === 'ListField'}
                        {@const FieldIcon = isList
                          ? ListIcon
                          : isTextarea
                            ? ParagraphIcon
                            : TextIcon}
                        {@const id = `${fieldPrefix}-${property.propertyId}-${locale}`}
                        <div
                          class="row-span-2 grid min-w-0 grid-rows-subgrid gap-y-2 pt-4 [&[data-missing-translation=true]_input]:outline [&[data-missing-translation=true]_input]:outline-1 [&[data-missing-translation=true]_input]:outline-red-600/50 [&[data-missing-translation=true]_textarea]:outline [&[data-missing-translation=true]_textarea]:outline-1 [&[data-missing-translation=true]_textarea]:outline-red-600/50"
                          data-missing-translation={(review.started &&
                            !property.i18n?.[contentFormKey(locale)]?.value?.trim()) ||
                            undefined}
                        >
                          {#if proposal}
                            <div class="row-span-2">
                              <TranslationSuggestion
                                value={proposal.value}
                                {label}
                                multiline={isTextarea}
                                onChange={text => {
                                  proposal.value = text
                                }}
                                onAccept={edited => review.accept(proposalKey, edited)}
                                onReject={() => review.reject(proposalKey)}
                              />
                            </div>
                          {:else}
                            <div class="flex min-w-0 items-center gap-2 self-end">
                              <FieldIcon
                                class="text-muted-foreground size-4 shrink-0"
                                aria-hidden="true"
                              />
                              <Label for={id} text={label} {isEditing} />
                            </div>
                            <div
                              class={String.raw`min-w-0 self-start [&_.bits-form\_\_label]:hidden! [&_.bits-form\_\_field]:gap-0`}
                            >
                              {#if isList}
                                {#if isEditing}
                                  <TextArea
                                    {id}
                                    name=""
                                    label=""
                                    {isEditing}
                                    value={translatedValue}
                                    textareaAttrs={{ 'aria-describedby': `${id}-hint` }}
                                    onValueChange={text =>
                                      onValueChange(
                                        property.propertyId,
                                        contentFormKey(locale),
                                        text,
                                      )}
                                  />
                                  <p
                                    id={`${id}-hint`}
                                    class="text-muted-foreground mt-1.5 text-xs leading-5"
                                  >
                                    One item per line
                                  </p>
                                {:else}
                                  <ul
                                    aria-label={label}
                                    class="list-disc space-y-1 pl-5"
                                  >
                                    {#each listItems(translatedValue) as item}
                                      <li>{item}</li>
                                    {/each}
                                  </ul>
                                {/if}
                              {:else if isTextarea}
                                <TextArea
                                  {id}
                                  name=""
                                  label=""
                                  value={translatedValue}
                                  isTranslated={locale !== getLocaleKey()}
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
                                  {id}
                                  name=""
                                  label=""
                                  value={translatedValue}
                                  isTranslated={locale !== getLocaleKey()}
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
                      {/each}
                    </div>
                  {/snippet}
                </FormI18nSectionPrimitive.FormSection>
              {/each}
            </div>
          {/if}
        {/snippet}
      </FieldLocales>
    </section>
  {/if}

  <FormFacetNav {previousAction} {nextAction} />
</div>
