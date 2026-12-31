<script lang="ts">
// SVELTE
import { onDestroy } from 'svelte'
// TRANSITIONS
import { fade, slide } from 'svelte/transition'
import { prefersReducedMotion } from 'svelte/motion'
// DOMAIN
import { divisionClassLabel } from '#lib/divisions/classes.js'
import { divisionIcons } from '#lib/divisions/icons.js'

type NeighbourhoodRow = {
  id: string
  count: number
  selected: boolean
  name: string
  level: number | null
  class: string | null
}
let {
  row,
  loading = false,
  onToggle,
  onPreview,
}: {
  row: NeighbourhoodRow
  loading?: boolean
  onToggle: (id: string) => void
  onPreview?: (id: string, active: boolean) => void
} = $props()
onDestroy(() => onPreview?.(row.id, false))
const Icon = $derived(
  divisionIcons[row.class as keyof typeof divisionIcons] ?? divisionIcons.area,
)
// The class label already identifies districts; shorten only the English name suffix.
const displayName = $derived(
  row.class === 'district' ? row.name.replace(/\s+District$/, '') : row.name,
)
</script>

<button
  type="button"
  class="group bg-panel focus-visible:outline-focus flex w-full cursor-pointer items-center justify-between gap-4 py-2 pr-7 pl-8 text-left transition-colors duration-200 focus-visible:outline-2 focus-visible:-outline-offset-2 disabled:cursor-default"
  aria-pressed={row.selected}
  disabled={!loading && !row.selected && row.count === 0}
  class:opacity-50={!loading && !row.selected && row.count === 0}
  onclick={() => onToggle(row.id)}
  onpointerenter={() => onPreview?.(row.id, true)}
  onpointerleave={() => onPreview?.(row.id, false)}
  onfocus={() => onPreview?.(row.id, true)}
  onblur={() => onPreview?.(row.id, false)}
  onkeydown={event => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      event.currentTarget.closest('section')?.querySelector('input')?.focus()
    }
  }}
  in:slide={{ axis: 'y', duration: 200 }}
  out:slide={{ axis: 'y', duration: 200 }}
>
  <span class="flex min-w-0 -translate-x-5 items-center gap-3">
    <span
      class="size-2 shrink-0 rounded-full {row.selected
        ? 'bg-primary'
        : 'bg-transparent group-hover:bg-base-content/30'}"
    ></span>
    <Icon class="text-base-content/60 size-5 shrink-0" aria-hidden="true" />
    <span class="flex min-w-0 flex-col">
      <span class="text-base-content/60 text-xs">{divisionClassLabel(row.class)}</span>
      <span class="text-base-content font-normal">{displayName}</span>
    </span>
  </span>
  <span
    class="badge flex size-8 shrink-0 items-center justify-center border-2 border-base-200 font-mono font-bold text-base-content/60 {loading
      ? 'motion-safe:animate-pulse bg-base-content/10'
      : 'bg-transparent'}"
    aria-busy={loading}
  >
    {#if !loading}
      <span in:fade={{ duration: prefersReducedMotion.current ? 0 : 200 }}
        >{row.count}</span
      >
    {/if}
  </span>
</button>
