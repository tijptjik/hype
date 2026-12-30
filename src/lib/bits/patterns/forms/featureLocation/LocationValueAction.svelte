<script lang="ts">
// ICONS
import ResetIcon from 'virtual:icons/lucide/rotate-ccw'
import XIcon from 'virtual:icons/lucide/x'
// I18N
import { m } from '#lib/i18n.js'
let {
  label,
  populated,
  changed,
  cleared = false,
  onAction,
  compact = false,
}: {
  label: string
  populated: boolean
  changed: boolean
  cleared?: boolean
  compact?: boolean
  onAction: (action: 'reset' | 'clear' | 'remove') => void
} = $props()
const action = $derived(
  changed && !(cleared && !populated) ? 'reset' : populated ? 'clear' : 'remove',
)
const description = $derived(
  `${action === 'reset' ? m.forms__reset() : action === 'clear' ? m.filters__clear() : m.admin__forms_common_remove()}: ${label}`,
)
</script>
<button
  type="button"
  data-value-action={action}
  aria-label={description}
  data-tooltip={description}
  class="text-muted-foreground hover:text-primary focus-visible:outline-primary inline-flex shrink-0 items-center justify-center rounded opacity-0 transition-opacity group-focus-within/value:opacity-100 group-hover/value:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 {compact
    ? 'size-7'
    : 'size-9'}"
  onclick={() => onAction(action)}
>
  {#if action === 'reset'}
    <ResetIcon class="size-4" aria-hidden="true" />
  {:else}
    <XIcon class="size-4" aria-hidden="true" />
  {/if}
</button>
