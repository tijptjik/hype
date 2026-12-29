<script lang="ts">
// I18N
import { m } from '#lib/i18n.js'
let { original, value }: { original?: string; value?: string } = $props()
</script>
{#if original && value && original !== value}
  <button
    type="button"
    data-provider-name
    aria-label={m.provider_name_original({ value: original })}
    data-tooltip={m.provider_name_original({ value: original })}
    class="text-primary focus-visible:outline-primary inline-grid size-5 shrink-0 place-items-center rounded-full align-middle focus-visible:outline-2"
  >
    <span class="size-1.5 rounded-full bg-current"></span>
  </button>
{/if}
