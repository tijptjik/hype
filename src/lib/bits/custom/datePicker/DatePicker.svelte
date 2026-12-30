<script lang="ts">
// DISPLAY
import { eventDate } from '#lib/events/displayDate.js'
import { singleDateText } from '#lib/properties/range.js'
// BITS
import Calendar from '#lib/bits/core/calendar/Calendar.svelte'
import { Popover } from '#lib/bits/core/popover/index.js'
// ICONS
import CalendarIcon from 'virtual:icons/proicons/calendar'
let {
  value = '',
  label = 'Choose date',
  compact = false,
  disabled = false,
  min,
  max,
  onChange,
}: {
  value?: string
  label?: string
  compact?: boolean
  disabled?: boolean
  min?: string
  max?: string
  onChange: (value: string) => void
} = $props()
const display = $derived(compact && value ? eventDate(value) : 'Any date')
const samples = $derived(
  compact
    ? Array.from({ length: 12 }, (_, i) =>
        eventDate(`2000-${String(i + 1).padStart(2, '0')}-28`),
      )
    : [],
)
let open = $state(false)
</script>
{#if disabled}
  <output class="flex min-h-12 items-center text-base"
    >{singleDateText(value) || '—'}</output
  >
{:else}
  <Popover
    bind:open
    triggerProps={{
      'aria-label': compact ? `${label} ${display}` : label,
      role: 'button',
      tabindex: 0,
    }}
    triggerClass={compact
      ? 'bg-base-100 text-base-content hover:bg-base-300 focus-visible:ring-primary data-[state=open]:ring-primary flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-full px-3 text-sm whitespace-nowrap outline-none focus-visible:ring-2 data-[state=open]:ring-1'
      : 'bits-form__control-wrap bits-form__control-wrap--editing flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-lg w-full px-3 outline-none focus-visible:ring-1 focus-visible:ring-primary data-[state=open]:ring-1 data-[state=open]:ring-primary'}
    contentClass="z-[250] rounded-lg border border-border bg-panel text-foreground shadow-xl"
    contentProps={{ align: compact ? 'end' : 'start', 'aria-label': label }}
  >
    {#snippet trigger()}
      {#if compact}
        <span>{label}</span>
        <!-- Reserve the actual tabular date width in the active theme. -->
        <span class="grid font-medium tabular-nums">
          {#each samples as sample (sample)}
            <span aria-hidden="true" class="invisible col-start-1 row-start-1"
              >{sample}</span
            >
          {/each}
          <span class="col-start-1 row-start-1">{display}</span>
        </span>
      {:else}
        <span class="text-sm">{value || 'Choose date'}</span>
      {/if}
      <CalendarIcon class="text-muted-foreground size-4 shrink-0" />
    {/snippet}
    <Calendar
      {value}
      initialMonth={compact ? (min ?? max) : undefined}
      {min}
      {max}
      onChange={next => {
        onChange(next)
        open = false
      }}
    />
    <div class="border-border flex justify-end border-t px-3 py-2">
      <button
        type="button"
        class="text-muted-foreground hover:text-primary text-xs"
        onclick={() => {
          onChange('')
          open = false
        }}
      >
        Clear date
      </button>
    </div>
  </Popover>
{/if}
