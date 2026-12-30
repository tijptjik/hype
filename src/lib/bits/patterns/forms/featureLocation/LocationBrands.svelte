<script lang="ts">
// COMPONENTS
import LocationBrandName from '../localLocationAddress/LocationBrandName.svelte'
// LOCATION EVIDENCE
import ProviderOriginalDot from '#lib/bits/patterns/forms/localLocationAddress/ProviderOriginalDot.svelte'

// I18N
import { getLocaleKey, m } from '#lib/i18n.js'
import { locationNameRows } from '#lib/locations/canonicalNames.js'
// TYPES
import type { LocationBrand } from '#lib/locations/model.js'

let {
  brands,
  originals,
  hideHeading = false,
  multilingual = false,
  location,
}: {
  originals?: LocationBrand[]
  brands: LocationBrand[]
  hideHeading?: boolean
  multilingual?: boolean
  location?: { brandId?: string | null; organisationId?: string | null }
} = $props()
const names = $derived(
  brands.flatMap((brand, index) => {
    const rows = locationNameRows(brand.names, getLocaleKey())
    if (multilingual) return rows.map(row => ({ row, brand, index }))
    const row =
      rows.find(row => row.current) ?? rows.find(row => row.locale === 'en') ?? rows[0]
    return row ? [{ row, brand, index }] : []
  }),
)
</script>
{#if names.length}
  <section
    class="col-span-full min-w-0 space-y-2"
    aria-label={m.location_brand_title()}
  >
    {#if !hideHeading}
      <h2 class="flex min-h-10 items-center text-lg font-semibold">
        {m.location_brand_title()}
      </h2>
    {/if}
    <ul class="border-border/70 divide-border/60 divide-y rounded-xl border">
      {#each names as { row, brand, index }}
        <li class="p-4 break-words" lang={row.locale}>
          {#if location}
            <LocationBrandName
              {brand}
              name={row.name}
              organisationId={location.organisationId}
              brandId={brands.length === 1 ? location.brandId : undefined}
            />
          {:else}
            {row.name}
          {/if}
          {#if !originals?.some(item => item.names[row.locale] === row.name)}
            <ProviderOriginalDot
              field="brand"
              shared
              original={originals?.[index]?.names[row.locale]}
              value={row.name}
            />
          {/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}
