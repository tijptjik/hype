<script lang="ts">
// ICONS
import AcceptIcon from 'virtual:icons/lucide/check'
import ReviewIcon from 'virtual:icons/lucide/clipboard-check'
import KeepIcon from 'virtual:icons/lucide/ban'
import ReplaceIcon from 'virtual:icons/lucide/replace'
import DistanceIcon from 'virtual:icons/lucide/ruler'

let { mode = 'follow', label }: { mode?: string; label: string } = $props()
// Pair the four actions with distinct shapes. Distance-limited Update uses the same blue.
const Icon = $derived(
  mode === 'review'
    ? ReviewIcon
    : mode === 'replace'
      ? ReplaceIcon
      : mode === 'fixed'
        ? KeepIcon
        : mode === 'withinDistance'
          ? DistanceIcon
          : AcceptIcon,
)
const colour = $derived(
  mode === 'review'
    ? 'light-dark(#735200, #ffda66)'
    : mode === 'replace'
      ? 'light-dark(#11613c, #76e2a5)'
      : mode === 'fixed'
        ? 'light-dark(#a32030, #ff9598)'
        : 'light-dark(#144f9c, #8fc7ff)',
)
</script>
<span
  data-policy-mode={mode}
  style:color={colour}
  class="inline-flex min-w-0 items-center gap-1.5 whitespace-normal"
>
  <Icon class="size-4 shrink-0" aria-hidden="true" />
  <span>{label}</span>
</span>
