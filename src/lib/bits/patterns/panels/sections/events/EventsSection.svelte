<script lang="ts">
// BITS
import { Popover } from 'bits-ui'
import DateCalendar from '#lib/bits/core/calendar/Calendar.svelte'
// ICONS
import Chevron from 'virtual:icons/proicons/chevron-down'
import Calendar from 'virtual:icons/proicons/calendar'
// I18N
import { getLocale, m } from '#lib/i18n.js'
// COMPONENTS
import Section from '#lib/bits/patterns/panels/components/common/Section.svelte'
// TYPES
import type { PanelProps } from '#lib/bits/patterns/panels/panel.types.js'
import type { useEventPeriod } from '#lib/adapters/panels/useEventPeriod.svelte.js'

let {
  events,
  ...panelProps
}: PanelProps & { events: ReturnType<typeof useEventPeriod> } = $props()
const errorId = $props.id()
const bounds = $derived(events.bounds)
const fields = $derived([
  { key: 'from', label: m.filters__event_from() },
  { key: 'to', label: m.filters__event_to() },
] as const)
let opened = $state('')
const locale = $derived(getLocale() === 'en' ? 'en-GB' : getLocale())
const formatter = $derived(
  new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }),
)
const date = (value: string) =>
  formatter.format(new Date(value.slice(0, 10) + 'T00:00Z'))
const range = $derived.by(() => {
  const same = bounds.from.slice(0, 10) === bounds.to.slice(0, 10)
  if (!bounds.timed)
    return same ? date(bounds.from) : date(bounds.from) + ' – ' + date(bounds.to)
  return (
    date(bounds.from) +
    ', ' +
    bounds.from.slice(11) +
    (same ? '–' : ' – ' + date(bounds.to) + ', ') +
    bounds.to.slice(11)
  )
})
const units = $derived([
  { label: m.filters__event_hour(), offset: 11, column: 'hours' },
  { label: m.filters__event_minute(), offset: 14, column: 'minutes' },
] as const)
function update(key: 'from' | 'to', value: string): void {
  events.set({ from: events.from, to: events.to, [key]: value })
}
function center(node: HTMLElement): void {
  requestAnimationFrame(() => {
    const checked = node.querySelector('input:checked')
    if (checked instanceof HTMLElement)
      node.scrollTop =
        checked.offsetTop - node.clientHeight / 2 + checked.offsetHeight / 2
  })
}
</script>

{#snippet headerActions()}
  {#if events.active || events.invalid}
    <button
      type="button"
      class="text-primary hover:bg-surface rounded-lg px-2 py-1 text-sm font-medium"
      onclick={() => events.clear()}
    >
      {m.filters__clear()}
    </button>
  {/if}
{/snippet}
<Section
  title={m.filters__event_title()}
  icon={Calendar}
  {headerActions}
  {...panelProps}
>
  <div class="mx-6 mb-4 flex flex-col gap-3">
    <div
      class="divide-border border-border bg-surface divide-y overflow-hidden rounded-xl border"
    >
      {#each fields as field}
        {@const value = events[field.key]}
        <div
          class="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-1 px-3 py-1"
        >
          <span class="text-muted-foreground text-xs font-medium">{field.label}</span>
          {#each bounds.timed ? ['date', 'time'] : ['date'] as part}
            {@const id = field.key + part}
            {@const text = part === 'date' ? date(value) : value.slice(11)}
            <Popover.Root
              open={opened === id}
              onOpenChange={open => {
                if (open) opened = id
                else if (opened === id) opened = ''
              }}
            >
              <Popover.Trigger
                onkeydown={event => {
                  if (opened === id && event.key === 'Escape') {
                    event.stopPropagation()
                    opened = ''
                  }
                }}
                aria-label={field.label + ' ' + text}
                aria-invalid={events.invalid}
                aria-describedby={events.invalid ? errorId : undefined}
                class="text-base-content hover:bg-primary/10 focus-visible:ring-primary data-[state=open]:bg-primary/10 flex min-h-11 cursor-pointer items-center justify-between gap-1 rounded-lg px-1.5 text-left text-sm font-medium tabular-nums outline-none focus-visible:ring-2"
              >
                {text}
                <Chevron class="text-muted-foreground size-4 shrink-0" />
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  onkeydown={event => {
                    event.stopPropagation()
                    if (event.key === 'Escape') opened = ''
                  }}
                  align="end"
                  sideOffset={6}
                  collisionPadding={8}
                  aria-label={field.label + ' ' + text}
                  class="bits-theme border-border bg-panel text-foreground z-[250] max-h-[var(--bits-popover-content-available-height)] overflow-auto rounded-xl border shadow-xl"
                >
                  {#if part === 'date'}
                    <DateCalendar
                      value={value.slice(0, 10)}
                      navigation={{
                        locale,
                        previous: m.filters__event_previous(),
                        next: m.filters__event_next(),
                      }}
                      onChange={day => {
                        if (day) update(field.key, day + value.slice(10))
                        opened = ''
                      }}
                    />
                  {:else}
                    {@const options = events.clockOptions(value)}
                    <div class="divide-border grid w-48 grid-cols-2 divide-x py-2">
                      {#each units as unit}
                        <fieldset class="min-w-0 px-2">
                          <legend
                            class="text-muted-foreground mx-auto pb-2 text-xs font-medium"
                          >
                            {unit.label}
                          </legend>
                          <div
                            use:center
                            class="relative h-60 overflow-y-auto overscroll-contain"
                          >
                            {#each options[unit.column] as i (i)}
                              {@const digits = String(i).padStart(2, '0')}
                              <label
                                class="hover:bg-primary/10 has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-primary flex h-10 cursor-pointer items-center justify-center rounded-lg text-sm font-medium tabular-nums has-focus-visible:ring-2 has-focus-visible:ring-inset"
                              >
                                <input
                                  type="radio"
                                  class="sr-only"
                                  name={errorId + id + unit.offset}
                                  checked={value.slice(unit.offset, unit.offset + 2) ===
                                    digits}
                                  onchange={() =>
                                    update(
                                      field.key,
                                      value.slice(0, unit.offset) +
                                        digits +
                                        value.slice(unit.offset + 2),
                                    )}
                                >
                                {digits}
                              </label>
                            {/each}
                          </div>
                        </fieldset>
                      {/each}
                    </div>
                  {/if}
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
          {/each}
        </div>
      {/each}
    </div>
    {#if events.invalid}
      <p id={errorId} role="alert" class="text-error text-sm">
        {m.filters__event_invalid()}
      </p>
    {/if}
    <div
      class="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs"
    >
      {#if bounds.timed}
        <span>{m.filters__event_zone()}</span>
      {/if}
      <button
        type="button"
        class="text-primary min-h-8 cursor-pointer text-left hover:underline"
        title={m.filters__event_all()}
        onclick={() => events.clear()}
      >
        {range}
      </button>
    </div>
  </div>
</Section>
