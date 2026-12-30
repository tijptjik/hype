<script lang="ts">
// I18N
import { m } from '#lib/i18n.js'
// DOMAIN
import { lifecycleLabel } from '#lib/locations/lifecycle.i18n.js'
import { lifecycleStatus } from '#lib/locations/lifecycle.js'
// TYPES
import type { LocationLifecycleSummary } from '#lib/locations/lifecycle.js'
let {
  value,
  former = false,
}: {
  value?: LocationLifecycleSummary | null
  former?: boolean
} = $props()
const status = $derived(lifecycleStatus(value))
</script>

{#if former || status !== 'unknown'}
  <span
    class="border-border bg-muted text-muted-foreground inline-flex rounded border px-2 py-0.5 text-xs"
    data-tooltip={former ? m.feature_period_title() : m.location_lifecycle_title()}
    >{former ? m.feature_period_previous_location() : lifecycleLabel(status)}</span
  >
{/if}
