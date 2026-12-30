<script lang="ts">
// SVELTE
import { tick } from 'svelte'
// LINKED FIELD CONTROLS
import LocationTransfer from '../linkedFields/LocationTransfer.svelte'
import LocationBrands from './LocationBrands.svelte'
import LinkedFieldToggle from '../linkedFields/LinkedFieldToggle.svelte'
import {
  getLinkedFields,
  getLocationParts,
} from '../linkedFields/linkedFields.svelte.js'
import { normalizeContentLocale } from '#lib/content-locales/model.js'
import LocationValueAction from './LocationValueAction.svelte'
import { equalLocationValue } from '#lib/locations/baseline.js'
import TagIcon from 'virtual:icons/lucide/tag'
const linkedFields = getLinkedFields()
// I18N
import { m } from '#lib/i18n.js'
// BITS
import PlusIcon from 'virtual:icons/lucide/plus'
import IdentityCataloguePicker from '../identityCatalogue/IdentityCataloguePicker.svelte'
import {
  catalogueNames,
  type IdentityCatalogueRecord,
} from '#lib/locations/identityCatalogue.js'
import LocationLocaleField from '../localLocationAddress/LocationLocaleField.svelte'
import { SelectField } from '#lib/bits/custom/form/index.js'
// DOMAIN
import {
  LocationBrandEditSchema,
  type LocationBrandEdit,
} from '#lib/locations/brandEdit.js'
// TYPES
import type { ProfileLocaleState } from './profileLocales.js'
import type { AcceptedFeatureLocation } from '#lib/db/services/location.js'
import type { LocationBrand } from '#lib/locations/model.js'

let {
  association,
  organisationId,
  edit,
  isEditing,
  onChange,
  canInherit = true,
  localeState,
  translations = true,
  inline = false,
}: {
  organisationId?: string | null
  association: Pick<
    AcceptedFeatureLocation,
    'version' | 'brandMode' | 'sharedBrands'
  > & {
    effective: Pick<AcceptedFeatureLocation['effective'], 'brands'>
  }
  inline?: boolean
  canInherit?: boolean
  localeState?: ProfileLocaleState
  translations?: boolean
  edit?: unknown
  isEditing: boolean
  onChange: (edit: LocationBrandEdit) => void
} = $props()
const parsed = $derived(LocationBrandEditSchema.safeParse(edit))
const pending = $derived(parsed.success ? parsed.data : null)
const mode = $derived(pending?.choice.mode ?? association.brandMode)
const supplied = $derived(
  pending?.choice.mode === 'override'
    ? pending.choice.value
    : pending?.choice.mode === 'clear'
      ? []
      : (association.effective.brands ?? []),
)
type BrandRow = { value: LocationBrand; original?: LocationBrand; cleared?: boolean }
let draft = $state<BrandRow[] | undefined>()
const linked = $derived(Boolean(inline && canInherit && linkedFields))
const originals = $derived(
  association.sharedBrands ??
    (association.brandMode === 'inherit' ? association.effective.brands : []) ??
    [],
)
// Retain a recoverable input even for a persisted empty override.
const rows = $derived(
  draft ??
    Array.from(
      { length: Math.max(supplied.length, linked ? originals.length : 0) },
      (_, index): BrandRow => ({
        value: supplied[index] ?? { identifiers: {}, names: { en: '' } },
        original: association.effective.brands?.[index],
        cleared: !supplied[index],
      }),
    ),
)
const brands = $derived(rows.map(row => row.value))
$effect(() => {
  if (!isEditing) {
    draft = undefined
    revealed = false
  }
})
function populated(brand: LocationBrand): boolean {
  return Object.values(brand.names).some(name => name?.trim())
}
/** Keep empty working rows out of the saved brands and retain source identifiers on reset. */
function stage(next: BrandRow[]): void {
  draft = next
  const value = next.filter(row => populated(row.value)).map(row => row.value)
  if (!equalLocationValue(value, supplied)) change({ mode: 'override', value })
}
/** Restore one localized name, retaining edits to other languages and brands. */
function restoreName(index: number, locale: string): void {
  const next = [...rows]
  const row = next[index]
  const source = originals[index]
  const names = row.cleared ? ({} as LocationBrand['names']) : { ...row.value.names }
  const matches = (tag: string) => (normalizeContentLocale(tag) ?? tag) === locale
  for (const key of Object.keys(names)) if (matches(key)) delete names[key]
  const original = Object.entries(source?.names ?? {}).find(([key]) => matches(key))
  if (original) names[original[0]] = original[1]
  const value = { ...(row.cleared && source ? source : row.value), names }
  next[index] = { ...row, value, cleared: !populated(value) }
  const kept = next.filter(item => populated(item.value)).map(item => item.value)
  if (equalLocationValue(kept, originals)) {
    draft = undefined
    if (owned && linkedFields?.transfer) linkedFields.transfer.toggle('brands')
    else change({ mode: 'inherit' })
  } else stage(next)
}
function act(index: number, action: 'reset' | 'clear' | 'remove'): void {
  const next = [...rows]
  const row = next[index]
  if (action === 'remove' && !(linked && originals[index])) next.splice(index, 1)
  else if (action === 'reset' && row.original)
    next[index] = { ...row, value: row.original, cleared: false }
  else
    next[index] = {
      ...row,
      value: { ...row.value, names: {} },
      cleared: true,
    }
  stage(next)
}
const modes = $derived([
  ...(canInherit ? [{ value: 'inherit', label: m.location_brand_inherit() }] : []),
  { value: 'override', label: m.location_brand_override() },
  { value: 'clear', label: m.location_brand_clear() },
])

/** Keep the first editor revision so refreshed source data cannot silently rebase a draft. */
function change(choice: LocationBrandEdit['choice']): void {
  if (!isEditing) return
  revealed = false
  onChange({
    expectedRevision: pending?.expectedRevision ?? association.version,
    choice,
  })
}
/** Replace localized names while retaining other brands and source identifiers.
 * @param index Position of the edited brand.
 * @param names Complete language map from the shared locale editor.
 * @returns Nothing; stages an override against the original revision.
 */
function rename(index: number, names: Record<string, string>): void {
  const next: LocationBrand[] = structuredClone($state.snapshot(brands))
  next[index].names = Object.fromEntries(
    Object.entries(names).map(([locale, value]) => [locale.toLowerCase(), value]),
  )
  stage(
    rows.map((row, i) =>
      i === index ? { ...row, value: next[i], cleared: false } : row,
    ),
  )
}
/** Stage the selected catalogue revision without carrying over the previous identity.
 * @param index Brand row being replaced.
 * @param record Selected brand with localized names and artwork.
 * @returns Nothing.
 */
function selectBrand(index: number, record: IdentityCatalogueRecord): void {
  if (record.kind !== 'brand') return
  const next = [...rows]
  next[index] = {
    ...next[index],
    cleared: false,
    value: {
      identifiers: { catalogueId: record.id, catalogueVersion: String(record.version) },
      names: catalogueNames(record),
      ...(record.logo ? { logo: record.logo } : {}),
    },
  }
  stage(next)
}
let section = $state<HTMLElement>()
/** Add through the existing editor and focus the new catalogue search. */
async function addBrand(): Promise<void> {
  if (!brands.some(brand => !Object.values(brand.names).some(value => value?.trim())))
    draft = [...rows, { value: { identifiers: {}, names: { en: '' } } }]
  await tick()
  const inputs = section?.querySelectorAll<HTMLInputElement>('input:not([type=hidden])')
  inputs?.[inputs.length - 1]?.focus()
}
const parts = getLocationParts()
let revealed = $state(false)
// Only collapse an empty section opened through Fields. Brand edits stay intact.
async function dismissBrands(): Promise<void> {
  revealed = false
  await tick()
  section
    ?.closest('form')
    ?.querySelector<HTMLButtonElement>('[data-add-brands]')
    ?.focus()
}
const owned = $derived(inline && isEditing && linkedFields?.transfer?.owned('brands'))
const restoring = $derived(owned && linkedFields?.transfer?.pending('brands'))
const unused = $derived(
  Boolean(parts && inline && isEditing && !brands.length && !revealed && !owned),
)
$effect(() => {
  if (!parts || !unused) return
  parts.brand = async () => {
    revealed = true
    await tick()
    section?.focus()
  }
  return () => {
    parts.brand = undefined
  }
})
</script>

<section
  bind:this={section}
  tabindex="-1"
  hidden={unused || (linkedFields && !linkedFields.visible('brands'))}
  class="group/transfer border-border col-span-6 min-w-0 space-y-5 border-t pt-5"
  aria-label={m.location_brand_title()}
>
  <div class="group/value flex min-w-0 flex-wrap items-center gap-x-2">
    <h3 class="flex items-center gap-2 text-base font-semibold">
      <TagIcon class="text-primary size-5" aria-hidden="true" />
      {m.location_brand_title()}
      {#if inline && isEditing && revealed && !brands.length}
        <LocationValueAction
          compact
          label={m.location_brand_title()}
          populated={false}
          changed={false}
          onAction={dismissBrands}
        />
      {/if}
    </h3>
    {#if isEditing && !restoring && (inline || mode === 'override')}
      <button
        type="button"
        aria-label={m.location_brand_add()}
        data-tooltip={m.location_brand_add()}
        class="text-primary hover:bg-muted inline-flex min-h-8 items-center gap-1 rounded px-1.5 text-xs font-medium disabled:opacity-40"
        onclick={addBrand}
      >
        <PlusIcon class="size-3.5" aria-hidden="true" />{m.location_contact_new()}
      </button>
    {/if}
    {#if owned}
      <LocationTransfer field="brands" showReset={false} />
    {/if}
    <LinkedFieldToggle field="brands" label={m.location_brand_title()} />
  </div>
  {#if inline && linkedFields && pending?.choice.mode === 'inherit'}
    <p role="status" class="text-muted-foreground text-sm">
      {m.location_brand_reset_pending()}
    </p>
  {/if}
  {#if !inline}
    <SelectField
      triggerClass="bg-transparent! hover:bg-transparent! shadow-none!"
      id="location-brand-mode"
      label={m.location_brand_source()}
      placeholder={m.location_brand_title()}
      triggerAttrs={{ id: 'location-brand-mode' }}
      value={mode}
      items={modes}
      disabled={!isEditing}
      onValueChange={value => {
        draft = undefined
        if (value === 'override')
          change({ mode: value, value: structuredClone($state.snapshot(brands)) })
        else if (value === 'inherit' || value === 'clear') change({ mode: value })
      }}
    />
  {/if}
  {#if restoring}
    {#if association.sharedBrands?.length}
      <LocationBrands
        hideHeading
        multilingual={translations}
        brands={association.sharedBrands}
      />
    {:else}
      <span class="text-muted-foreground text-sm">{m.feature_title_no_value()}</span>
    {/if}
  {:else if mode === 'override' || inline}
    {#if owned && !brands.length}
      <span class="text-muted-foreground text-sm">{m.feature_title_no_value()}</span>
    {/if}
    {#each brands as brand, index}
      <div class="group/value flex min-w-0 items-center gap-2">
        <div class="min-w-0 flex-1">
          {#if isEditing}
            <IdentityCataloguePicker
              kind="brand"
              {organisationId}
              value={rows[index].cleared ? null : brand.identifiers.catalogueId || null}
              onChange={(id, record) => {
                if (record) selectBrand(index, record)
                else if (!id) act(index, 'remove')
              }}
            />
          {/if}
          {#if !isEditing ||
            (!brand.identifiers.catalogueId && (populated(brand) || originals[index]))}
            <LocationLocaleField
              label={m.field_name()}
              value={brand.names}
              originalNames={originals[index]?.names}
              onRestoreName={linked ? locale => restoreName(index, locale) : undefined}
              restoreDisabled={Boolean(owned && !linkedFields?.transfer?.canRelease())}
              {localeState}
              {translations}
              disabled={!isEditing}
              onChange={names => rename(index, names)}
            >
              {#snippet rowAction()}
                {#if isEditing && !(linked && originals[index] && !populated(brand))}
                  <LocationValueAction
                    label={m.location_brand_heading() + ' ' + (index + 1)}
                    populated={populated(brand)}
                    changed={Boolean(
                      !linked &&
                        rows[index].original &&
                        !equalLocationValue(brand, rows[index].original),
                    )}
                    cleared={rows[index].cleared}
                    onAction={action => act(index, action)}
                  />
                {/if}
              {/snippet}
            </LocationLocaleField>
          {:else if !brand.identifiers.catalogueId}
            <LocationValueAction
              label={m.location_brand_heading() + ' ' + (index + 1)}
              populated={false}
              changed={false}
              onAction={() => act(index, 'remove')}
            />
          {/if}
        </div>
      </div>
    {/each}
  {:else if mode === 'inherit'}
    <p class="text-muted-foreground text-sm">
      {pending
        ? m.location_brand_reset_pending()
        : brands
            .map(brand => Object.values(brand.names).filter(Boolean).join(' · '))
            .join(' / ') || m.location_brand_none()}
    </p>
  {/if}
</section>
