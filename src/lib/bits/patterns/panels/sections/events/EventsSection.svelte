<script lang="ts">
// ICONS
import Calendar from 'virtual:icons/proicons/calendar'
// I18N
import { m } from '#lib/i18n.js'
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
</script>

{#snippet headerActions()}
  {#if events.from || events.to}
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
        <label
          class="focus-within:ring-focus grid grid-cols-[3rem_minmax(0,1fr)] items-center gap-1 px-3 py-2 focus-within:ring-2 focus-within:ring-inset"
        >
          <span class="text-muted-foreground text-xs font-medium">{field.label}</span>
          <input
            type="datetime-local"
            value={events[field.key]}
            aria-invalid={events.invalid}
            aria-describedby={events.invalid ? errorId : undefined}
            class="text-base-content min-h-8 w-full min-w-0 bg-transparent text-sm tabular-nums outline-none"
            onchange={e =>
              events.set({
                from: events.from,
                to: events.to,
                [field.key]: e.currentTarget.value,
              })}
          >
        </label>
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
      <span>{m.filters__event_zone()}</span>
      <button
        type="button"
        class="text-primary hover:underline"
        title={m.filters__event_all()}
        onclick={() => events.set(bounds)}
      >
        {bounds.from.replace('T', ' ')} –
        {bounds.to.slice(0, 10) === bounds.from.slice(0, 10)
          ? bounds.to.slice(11)
          : bounds.to.replace('T', ' ')}
      </button>
    </div>
  </div>
</Section>
