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
import ResetIcon from 'virtual:icons/lucide/rotate-ccw'
import LocationValueAction from './LocationValueAction.svelte'
import { equalLocationValue } from '#lib/locations/baseline.js'
import TagIcon from 'virtual:icons/lucide/tag'
const linkedFields = getLinkedFields()
// I18N
import { m } from '#lib/i18n.js'
// BITS
import { Button } from '#lib/bits/core/index.js'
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
  edit,
  isEditing,
  onChange,
  canInherit = true,
  localeState,
  translations = true,
  inline = false,
}: {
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
const rows = $derived(
  draft ??
    supplied.map(
      (value, index): BrandRow => ({
        value,
        original: association.effective.brands?.[index],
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
function act(index: number, action: 'reset' | 'clear' | 'remove'): void {
  const next = [...rows]
  const row = next[index]
  if (action === 'remove') next.splice(index, 1)
  else if (action === 'reset' && row.original)
    next[index] = { ...row, value: row.original, cleared: false }
  else
    next[index] = {
      ...row,
      value: { identifiers: {}, names: { en: '' } },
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
let section = $state<HTMLElement>()
/** Add through the existing editor and focus the new localized name. */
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
      {:else if inline &&
        isEditing &&
        linkedFields &&
        !linkedFields.transfer?.owned('brands')}
        <button
          type="button"
          aria-label={m.location_brand_reset()}
          title={m.location_brand_reset()}
          class="text-muted-foreground hover:text-primary inline-flex size-8 items-center justify-center rounded-md opacity-0 group-focus-within/value:opacity-100 group-hover/value:opacity-100"
          onclick={() => {
            draft = undefined
            change(canInherit ? { mode: 'inherit' } : { mode: 'clear' })
          }}
        >
          <ResetIcon class="size-4" aria-hidden="true" />
        </button>
      {/if}
    </h3>
    {#if owned}
      <LocationTransfer field="brands" />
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
      <LocationBrands hideHeading brands={association.sharedBrands} />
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
          <LocationLocaleField
            label={m.field_name()}
            value={brand.names}
            originalNames={association.sharedBrands?.[index]?.names}
            {localeState}
            {translations}
            disabled={!isEditing}
            onChange={names => rename(index, names)}
          />
        </div>
        {#if isEditing}
          <LocationValueAction
            label={m.location_brand_heading() + ' ' + (index + 1)}
            populated={populated(brand)}
            changed={Boolean(
              rows[index].original && !equalLocationValue(brand, rows[index].original),
            )}
            cleared={rows[index].cleared}
            onAction={action => act(index, action)}
          />
        {/if}
      </div>
    {/each}
    {#if isEditing}
      <Button type="button" text={m.location_brand_add()} onClick={addBrand} />
    {/if}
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
