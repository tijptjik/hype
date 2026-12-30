<script lang="ts">
// I18N
import { m } from '#lib/i18n.js'
// TYPES
import type { DraftLocationSearchResult } from './draftLocationSearch.types.js'

let {
  contacts,
  result = false,
}: {
  contacts?: DraftLocationSearchResult['contacts']
  result?: boolean
} = $props()
const rows = $derived([
  [m.location_field_phone(), result ? undefined : contacts?.phoneNumber?.join(' · ')],
  [m.location_emails(), contacts?.emails?.map(row => row.address).join(' · ')],
  [m.location_websites(), contacts?.websites?.join(' · ')],
  [
    m.location_socials(),
    result ? undefined : Object.values(contacts?.socials ?? {}).join(' · '),
  ],
])
</script>
{#each rows as [label, value]}
  {#if value}
    <span class="text-foreground mt-1 block text-sm break-words whitespace-normal">
      <span class="text-muted-foreground mr-2">{label}</span>{value}
    </span>
  {/if}
{/each}
