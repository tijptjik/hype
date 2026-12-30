<script lang="ts">
// ICONS
import ResetIcon from 'virtual:icons/lucide/rotate-ccw'
// COMPONENTS
import ProviderOriginalDot from '../forms/localLocationAddress/ProviderOriginalDot.svelte'
let {
  label,
  original,
  portrait,
  reset,
}: { label: string; original?: string | null; portrait?: string; reset: () => void } =
  $props()
</script>
<div class="inline-flex min-h-7 shrink-0 items-center">
  <ProviderOriginalDot shared profile field={label} {original} {portrait} />
  <button
    type="button"
    title={'Reset ' + label}
    aria-label={'Reset ' + label}
    class="text-muted-foreground hover:text-primary focus-visible:outline-primary inline-flex size-7 items-center justify-center rounded group-focus-within/value:opacity-100 group-hover/value:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 pointer-fine:opacity-0"
    onclick={reset}
  >
    <ResetIcon class="size-4" aria-hidden="true" />
  </button>
</div>
