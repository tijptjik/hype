<script lang="ts">
// I18N
import { getLocaleKey, m } from '#lib/i18n.js'
import { locationNameRows } from '#lib/locations/canonicalNames.js'
// TYPES
import type { LocationBrand } from '#lib/locations/model.js'

let { brands }: { brands: LocationBrand[] } = $props()
const names = $derived(
  brands
    .map(brand => {
      const rows = locationNameRows(brand.names, getLocaleKey())
      return (
        rows.find(row => row.current) ??
        rows.find(row => row.locale === 'en') ??
        rows[0]
      )
    })
    .filter(Boolean),
)
</script>
{#if names.length}
  <section
    class="col-span-full min-w-0 space-y-2"
    aria-label={m.location_brand_title()}
  >
    <h2 class="flex min-h-10 items-center text-lg font-semibold">
      {m.location_brand_title()}
    </h2>
    <ul class="border-border/70 divide-border/60 divide-y rounded-xl border">
      {#each names as row}
        <li class="p-4 break-words" lang={row.locale}>{row.name}</li>
      {/each}
    </ul>
  </section>
{/if}
