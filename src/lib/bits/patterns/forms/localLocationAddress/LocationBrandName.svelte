<script lang="ts">
// ICONS
import TagIcon from 'virtual:icons/lucide/tag'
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
    class="text-primary inline-flex max-w-full items-center gap-2 align-middle underline-offset-4 hover:underline"
    href={`/admin/catalogue?id=${encodeURIComponent(id)}${organisationId ? '&organisation=' + encodeURIComponent(organisationId) : ''}`}
  >
    {#if brand.logo}
      <img src={brand.logo} alt="" class="size-6 shrink-0 rounded object-contain">
    {:else}
      <TagIcon aria-hidden="true" class="size-5 shrink-0" />
    {/if}
    <span class="min-w-0 break-words">{name}</span>
  </a>
{:else}
  {name}
{/if}
