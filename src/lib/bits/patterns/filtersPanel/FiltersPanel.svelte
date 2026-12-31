<script lang="ts">
// I18N
import { m } from '#lib/i18n.js'
// BITS
import Panel from '#lib/bits/patterns/panels/components/PanelRoot.svelte'
// COMPONENTS
import Header from '#lib/bits/patterns/panels/components/common/Header.svelte'
import Info from '#lib/bits/patterns/panels/components/info/Filters.svelte'
import Reset from '#lib/bits/patterns/panels/components/controls/Reset.svelte'
import Divisions from '#lib/bits/patterns/panels/sections/divisions/DivisionsSection.svelte'
import Events from '#lib/bits/patterns/panels/sections/events/EventsSection.svelte'
import Categories from '#lib/bits/patterns/panels/sections/categories/CategoriesSection.svelte'
// CONTEXT

// ENUMS
import { Panel as PanelType, PanelSide } from '#lib/enums.js'
// TYPES
import type { PanelProps } from '#lib/bits/patterns/panels/panel.types.js'
import type { usePanelShellModel } from '#lib/adapters/panels/usePanelShellModel.svelte.js'
import type { useEventPeriod } from '#lib/adapters/panels/useEventPeriod.svelte.js'
import type { FilterPanelModel } from '#lib/adapters/panels/useFilterPanelModel.svelte.js'

// CONTEXT

let {
  shell,
  model,
  events,
}: {
  events?: ReturnType<typeof useEventPeriod>
  shell: ReturnType<typeof usePanelShellModel>
  model: FilterPanelModel
} = $props()

// STATE
let isInfoOpen = $state(false)
// svelte-ignore non_reactive_update
let panelContainer: HTMLDivElement

let handleToggleInfo = (e: MouseEvent | TouchEvent) => {
  e.stopPropagation()
  isInfoOpen = !isInfoOpen
  if (isInfoOpen) {
    setTimeout(() => {
      panelContainer?.scrollTo({ top: 0, behavior: 'smooth' })
    }, 300)
  }
}

const panelProps = $derived(shell.panel)
</script>

<!-- Filter changes are applied to the already-loaded feature collection so marker updates
     and viewport fitting stay synchronous with the selected filter state. -->

<Panel isOpen={shell.open} bind:panelContainer preserveContentWidth {...panelProps}>
  <Header
    onClose={shell.onClose}
    {...panelProps}
    title={m.menu_filters()}
    onToggleInfo={e => {
      handleToggleInfo(e)
    }}
  />
  <Info isOpen={isInfoOpen} />
  <div class="flex flex-col pb-24">
    <div class="flex max-h-[40vh] min-h-0 shrink-0 grow flex-col">
      <Divisions {model} {...panelProps} />
    </div>
    {#if events?.available}
      <Events {events} {...panelProps} />
    {/if}
    <div class="flex min-h-0 shrink-0 flex-col">
      <Categories {model} {...panelProps} />
    </div>
  </div>
  <Reset
    text={events?.active ? m.filters__reset() : model.resetText}
    active={model.hasActiveFilters || !!events?.active}
    onReset={() => {
      events?.clear(false)
      model.reset()
    }}
  />
</Panel>
