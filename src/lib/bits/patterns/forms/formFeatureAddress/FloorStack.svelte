<script lang="ts">
// SVELTE
import type { Snippet } from 'svelte'
// I18N
import { m, getLocaleKey } from '#lib/i18n.js'
// ICONS
import ResetIcon from 'virtual:icons/lucide/rotate-ccw'
// COMPONENTS
import VenueLevelInput from '../localLocationAddress/VenueLevelInput.svelte'
// ADDRESS
import {
  expandVenueLevel,
  expandVenueLevels,
  compareVenueLevels,
  type Level,
} from '#lib/addresses/levels.js'
import { formatFloor } from '#lib/addresses/address3d.js'

let {
  root = $bindable(),
  levels,
  disabled = false,
  actions,
  onChange,
  onReset,
  onInfer,
}: {
  root?: HTMLFieldSetElement
  levels: Level[]
  disabled?: boolean
  actions?: Snippet
  onChange: (levels: Level[]) => void
  onReset?: () => void
  onInfer?: (type: Level['floorType']) => void
} = $props()

/** Expand one completed reference, retaining unfinished or conflicting drafts.
 * @param index Row that lost focus.
 * @returns Nothing.
 */
function finishLevel(index: number): void {
  if (!levels[index]) return
  const rows = expandVenueLevel(levels[index])
  if (!rows || levels.length + rows.length > 101) return
  const next = levels.toSpliced(index, 1, ...rows).sort(compareVenueLevels)
  if (
    new Set(next.map(row => formatFloor(row, 'en'))).size === next.length &&
    next.some(
      (row, i) =>
        row.floorType !== levels[i]?.floorType || row.floorRef !== levels[i]?.floorRef,
    )
  ) {
    if (rows.length === 1 && rows[0].floorType !== levels[index].floorType)
      onInfer?.(rows[0].floorType)
    onChange(next)
  }
}
</script>

<fieldset
  class="grid w-max min-w-0 gap-1"
  {disabled}
  bind:this={root}
  data-venue-levels
>
  <legend class="flex h-8 items-center gap-2 px-3 text-sm font-medium">
    <span>{m.feature_address_floorExpression()}</span>
    {#if onReset}
      <button
        type="button"
        aria-label={m.address_reset_levels()}
        data-tooltip={m.address_reset_levels()}
        data-value-action="reset"
        class="text-muted-foreground hover:text-primary focus-visible:outline-primary inline-flex size-7 shrink-0 items-center justify-center rounded focus-visible:outline-2"
        onclick={onReset}
      >
        <ResetIcon class="size-4" aria-hidden="true" />
      </button>
    {/if}
    {@render actions?.()}
  </legend>
  <!-- Share intrinsic selector width across rows. Long references scroll inside the input. -->
  <div
    class="grid grid-cols-[max-content_5rem_max-content] items-center gap-x-2 gap-y-1"
  >
    {#each levels as level, index}
      <div class="contents">
        <VenueLevelInput
          {level}
          {index}
          onBlur={() => finishLevel(index)}
          onType={next => onChange(levels.with(index, next).sort(compareVenueLevels))}
          locale={getLocaleKey()}
          onChange={next =>
            onChange(levels.map((row, i) => (i === index ? next : row)))}
        />
        <button
          type="button"
          aria-label={`Remove venue level ${index + 1}`}
          class="text-muted-foreground text-sm"
          onclick={() => onChange(levels.filter((_, i) => i !== index))}
        >
          {m.address_remove_floor()}
        </button>
      </div>
    {/each}
  </div>

  {#if !expandVenueLevels(levels)}
    <p role="alert" class="text-destructive max-w-64 text-sm">
      {m.address_levels_invalid()}
    </p>
  {/if}
</fieldset>
