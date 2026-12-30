<script lang="ts">
// LOCATION EVIDENCE
import ProviderOriginalDot from '#lib/bits/patterns/forms/localLocationAddress/ProviderOriginalDot.svelte'
import {
  getOriginals,
  addressOriginal,
} from '#lib/bits/patterns/forms/localLocationAddress/originals.js'
const originalSource = getOriginals()

// SVELTE
import { slide } from 'svelte/transition'
import { flip } from 'svelte/animate'
import { cubicInOut } from 'svelte/easing'
import { MediaQuery } from 'svelte/reactivity'

// I18N
import { m } from '#lib/i18n.js'

// LOCATION IDENTITY
import LocationIcon from '#lib/bits/custom/locationIcon/LocationIcon.svelte'
import { LocationKindSchema } from '#lib/locations/kinds.js'
import { locationKindLabel } from '#lib/locations/kinds.i18n.js'
// ICONS
import MarkerIcon from 'virtual:icons/lucide/map-pin'
import UnitIcon from 'virtual:icons/lucide/door-open'
import BuildingIcon from 'virtual:icons/lucide/building-2'
import ComplexIcon from 'virtual:icons/lucide/blocks'
import StreetIcon from 'virtual:icons/lucide/signpost'
// LOCALES
import { shortLocaleLabel } from '#lib/bits/custom/localeControls/localeControls.js'
// ADDRESS
import { showsAddressOverride } from '#lib/addresses/overviewOverrides.js'
import { addressComponentValue } from '#lib/addresses/presentation.js'
import {
  primaryBuildingStreet,
  type BuildingStreet,
} from '#lib/locations/buildingStreetAddresses.js'
import { formatFloor } from '#lib/addresses/address3d.js'
// TYPES
import type { AddressOverrideFields } from '#lib/addresses/overviewOverrides.js'
import type { FeatureAddress } from '#lib/addresses/featureAddress.js'
import type { EditableAddressField } from '#lib/addresses/addressExpressions.js'
import type { LocaleKey } from '#lib/types.js'

let {
  animateLocales = true,
  divisions = [],
  locationKind,
  address,
  locales,
  primaryLocale,
  additionalValue,
  groups,
  labels,
  buildingStreets = [],
  nameRows = [],
  displayRows = [],
  displayStale = false,
  addressOverrideFields,
}: {
  animateLocales?: boolean
  buildingStreets?: BuildingStreet[]
  nameRows?: { tag: string; value: string }[]
  displayRows?: { tag: string; value: string }[]
  displayStale?: boolean
  addressOverrideFields?: AddressOverrideFields
  divisions?: import('#lib/addresses/divisions.js').AddressDivision[]
  locationKind?: string
  address: FeatureAddress
  locales: { tag: string; key?: LocaleKey }[]
  primaryLocale: string
  additionalValue: (tag: string, field: EditableAddressField) => string
  groups: { fields: EditableAddressField[]; title?: () => string }[]
  labels: Record<EditableAddressField, string>
} = $props()

const kind = $derived(LocationKindSchema.catch('unknown').parse(locationKind))
const reducedMotion = new MediaQuery('(prefers-reduced-motion: reduce)')

// Async address hydration is not a locale reorder. FLIP would include the entire map height change.
const duration = $derived(animateLocales && !reducedMotion.current ? 200 : 0)

const icons = {
  unitPortion: UnitIcon,
  buildingName: BuildingIcon,
  phaseExpression: ComplexIcon,
  buildingNumberExpression: StreetIcon,
}

// Use the editor's section order while omitting empty fields and editor-only controls.
const sections = $derived(
  groups.flatMap(group => {
    const key = group.fields[0]
    if (!(key in icons)) return []
    const header = {
      key,
      title: group.title?.(),
      Icon: icons[key as keyof typeof icons],
    }
    if (key === 'buildingNumberExpression' && buildingStreets.length) {
      const primary = primaryBuildingStreet(buildingStreets)
      return [
        {
          ...header,
          rows: buildingStreets.map(street => {
            const names = locales.flatMap(({ tag }) =>
              street.names[tag.toLowerCase()]
                ? [{ tag, value: street.names[tag.toLowerCase()] }]
                : [],
            )
            if (!names.length) {
              const fallback = Object.entries(street.names)[0]
              if (fallback) names.push({ tag: fallback[0], value: fallback[1] })
            }
            return {
              primary: primary === street,
              fields: [
                {
                  field: key,
                  shared: true,
                  values: [{ tag: primaryLocale, value: street.number }],
                },
                {
                  field: 'streetName' as const,
                  shared: false,
                  values: names.filter(
                    (name, index) =>
                      names.findIndex(other => other.value === name.value) === index,
                  ),
                },
              ],
            }
          }),
        },
      ]
    }
    const fields = group.fields.flatMap(field => {
      // Match the editor's shared fields; localized names retain only distinct values.
      const shared =
        field === 'buildingNumberExpression' ||
        field === 'floorExpression' ||
        field === 'unitExpression'
      const seen = new Set<string>()
      const values = locales.flatMap(({ tag, key }) => {
        const value = key
          ? field === 'floorExpression' &&
            address.unitDetails &&
            Object.hasOwn(address.unitDetails, 'floorRef')
            ? formatFloor(address.unitDetails, key)
            : addressComponentValue(address, key, field)
          : additionalValue(tag, field)
        const normalized = value.trim()
        if (!normalized || seen.has(normalized) || (shared && seen.size)) return []
        seen.add(normalized)
        return [{ tag, value }]
      })
      return values.length ? [{ field, values, shared }] : []
    })
    return fields.length
      ? [
          {
            ...header,
            rows: [{ fields, primary: false }],
          },
        ]
      : []
  }),
)
</script>

{#snippet overrideDot(field: EditableAddressField, rows: { tag: string }[])}
  {#if !originalSource?.()?.position &&
    showsAddressOverride(addressOverrideFields, address, field, rows)}
    <span
      class="bg-primary/70 ml-1 inline-block size-1.5 rounded-full align-middle"
      data-address-override
    >
      <span class="sr-only">{m.feature_address_overridden()}</span>
    </span>
  {/if}
{/snippet}

{#snippet localizedSection(names: boolean, rows: { tag: string; value: string }[])}
  {#if rows.length}
    <section
      transition:slide={{
        duration,
        easing: cubicInOut,
      }}
      class="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-3 px-4 py-4"
      data-address-block={names ? 'names' : 'display'}
      data-location-name-summary={names || undefined}
      data-address-display-values={!names || undefined}
      class:opacity-50={!names && displayStale}
      class:grayscale={!names && displayStale}
    >
      {#if names}
        <LocationIcon {kind} class="text-muted-foreground mt-0.5 size-4" />
      {:else}
        <MarkerIcon class="text-muted-foreground mt-0.5 size-4" aria-hidden="true" />
      {/if}
      <div class="min-w-0 space-y-3">
        <h3
          class="text-muted-foreground text-xs font-semibold tracking-wide capitalize"
        >
          {#if names}
            {kind === 'unknown' ? m.field_name() : locationKindLabel(kind)}
          {:else}
            {m.feature_address_formattedAddress()}{@render overrideDot(
              'formattedAddress',
              rows,
            )}
          {/if}
        </h3>
        <div class="flex min-w-0 flex-col gap-1">
          {#each rows as { tag, value } (tag)}
            <p
              animate:flip={{ duration }}
              transition:slide={{
                duration,
                easing: cubicInOut,
              }}
              lang={tag}
              class="flex min-w-0 items-baseline gap-2 text-sm leading-relaxed font-medium"
            >
              {#if names || tag !== primaryLocale}
                <span class="text-muted-foreground shrink-0 font-mono text-xs"
                  >{shortLocaleLabel(tag)}</span
                >
              {/if}
              {#if names}
                <bdi lang={tag} class="min-w-0 break-words whitespace-normal"
                  >{value}</bdi
                >
              {:else}
                <span class="min-w-0 break-words whitespace-normal"
                  >{value}<ProviderOriginalDot
                    field="formattedAddress"
                    shared={originalSource?.()?.shared}
                    original={addressOriginal(
                      originalSource?.(),
                      address,
                      locales.find(item => item.tag === tag)?.key,
                      'formattedAddress',
                      divisions,
                      locationKind,
                    )}
                    {value}
                  /></span
                >
              {/if}
            </p>
          {/each}
        </div>
      </div>
    </section>
  {/if}
{/snippet}

{#if sections.length || displayRows.length || nameRows.length}
  <div
    transition:slide={{ duration, easing: cubicInOut }}
    class="border-border/70 divide-border/60 @container min-w-0 divide-y overflow-hidden rounded-xl border"
    data-address-parts
  >
    {@render localizedSection(true, nameRows)}
    {@render localizedSection(false, displayRows)}
    {#each sections as section (section.key)}
      <section
        data-address-block={section.key}
        animate:flip={{ duration }}
        transition:slide={{
          duration,
          easing: cubicInOut,
        }}
        class="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-3 px-4 py-4"
      >
        <section.Icon class="text-muted-foreground mt-0.5 size-4" aria-hidden="true" />
        <div class="min-w-0 space-y-3">
          <h3 class="text-muted-foreground text-xs font-semibold tracking-wide">
            {section.title}
          </h3>
          {#each section.rows as row, index (index)}
            <dl
              class="grid min-w-0 grid-cols-1 gap-x-6 gap-y-3 @min-[24rem]:grid-cols-2"
            >
              {#each row.fields as { field, values, shared } (field)}
                <div class="min-w-0" data-address-part={field}>
                  <dt class="text-muted-foreground mb-1 text-xs">
                    {labels[field]}{@render overrideDot(field, values)}
                    {#if row.primary && field === 'buildingNumberExpression'}
                      <span class="text-primary ml-2"
                        >{m.building_street_primary()}</span
                      >
                    {/if}
                  </dt>
                  {#each values as { tag, value } (tag)}
                    <dd
                      animate:flip={{ duration }}
                      transition:slide={{
                        duration,
                        easing: cubicInOut,
                      }}
                      lang={tag}
                      class="text-foreground flex min-w-0 items-baseline gap-2 text-base leading-relaxed font-medium"
                    >
                      {#if !shared && tag !== primaryLocale}
                        <span class="text-muted-foreground shrink-0 font-mono text-xs"
                          >{shortLocaleLabel(tag)}</span
                        >
                      {/if}
                      <span class="min-w-0 break-words whitespace-normal"
                        >{value}<ProviderOriginalDot
                          {field}
                          shared={originalSource?.()?.shared}
                          original={addressOriginal(
                            originalSource?.(),
                            address,
                            locales.find(item => item.tag === tag)?.key,
                            field,
                          )}
                          {value}
                        /></span
                      >
                    </dd>
                  {/each}
                </div>
              {/each}
            </dl>
          {/each}
        </div>
      </section>
    {/each}
  </div>
{/if}
