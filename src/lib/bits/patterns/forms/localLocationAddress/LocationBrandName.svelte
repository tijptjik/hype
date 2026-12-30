<script lang="ts">
// TYPES
import type { LocationBrand } from '#lib/locations/model.js'

let {
  brand,
  name,
  organisationId,
  brandId,
}: {
  brand: LocationBrand
  name: string
  organisationId?: string | null
  brandId?: string | null
} = $props()
// Location snapshots retain the catalogue ID, not the mutable public code.
const id = $derived(brand.identifiers.catalogueId?.trim() || brandId?.trim())
</script>
{#if id}
  <a
    class="text-primary break-words underline-offset-4 hover:underline"
    href={`/admin/catalogue?id=${encodeURIComponent(id)}${organisationId ? '&organisation=' + encodeURIComponent(organisationId) : ''}`}
    >{name}</a
  >
{:else}
  {name}
{/if}
