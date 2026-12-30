<script lang="ts">
// ICONS
import DetailsIcon from 'virtual:icons/lucide/list'
import FieldsIcon from 'virtual:icons/lucide/sliders-horizontal'
import IdentifiersIcon from 'virtual:icons/lucide/fingerprint'
// SVELTE
import { tick, type Snippet } from 'svelte'
// ICONS
import PanelLeftIcon from 'virtual:icons/lucide/panel-left'
// I18N
import { getLocaleKey, m } from '#lib/i18n.js'

let {
  fields,
  record,
  open,
  overlay,
  toggle,
}: {
  fields?: Snippet
  record: Snippet<['details' | 'identifiers']>
  open: boolean
  overlay: boolean
  toggle?: () => void
} = $props()
const uid = $props.id()
type View = 'fields' | 'details' | 'identifiers'
const views = $derived<View[]>(
  fields ? ['fields', 'details', 'identifiers'] : ['details', 'identifiers'],
)
let active = $derived<View>(fields ? 'fields' : 'details')
let counts = $state({ fields: 0, details: 0, identifiers: 0 })
const labels = $derived({
  fields: m.admin__forms_common_fields(),
  details: { en: 'Details', zhHans: '详情', zhHant: '詳情' }[getLocaleKey()],
  identifiers: m.admin__project_identifiers_title(),
})

/** Count the rendered actions or data items, including conditional metadata while collapsed. */
function observeItems(node: HTMLElement, view: View) {
  const update = () => {
    const previous = counts[view]
    counts[view] = node.querySelectorAll(
      view === 'fields'
        ? 'button:not([hidden]):not([disabled])'
        : 'dt,h3,[data-record-item]',
    ).length
    // Leave focus on the newly added editor. A temporary busy/disabled state is not exhaustion.
    if (
      view === 'fields' &&
      previous > 0 &&
      counts.fields === 0 &&
      !node.querySelector('button[disabled]') &&
      active === 'fields' &&
      open
    )
      toggle?.()
  }
  const observer = new MutationObserver(update)
  observer.observe(node, {
    childList: true,
    subtree: true,
    attributeFilter: ['disabled', 'hidden'],
  })
  update()
  return () => observer.disconnect()
}
async function switchPanel(view: View) {
  active = view
  toggle?.()
  await tick()
  document
    .getElementById(open ? uid + '-close' : uid + '-open-' + view)
    ?.focus({ preventScroll: true })
}
</script>
<div
  data-address-parts-panel
  data-location-panel
  class="relative flex min-h-0 min-w-0 flex-col {overlay
    ? ''
    : open
      ? '-ml-6 overflow-clip'
      : 'overflow-clip'}"
>
  {#if !open}
    <div
      class="border-border bg-panel mt-5 flex w-8 flex-col divide-y rounded-md border"
    >
      {#each views as view}
        <button
          type="button"
          id={uid + '-open-' + view}
          disabled={view === 'fields' && !counts.fields}
          aria-expanded="false"
          aria-controls={uid + '-' + view}
          class="text-muted-foreground hover:text-primary flex flex-col items-center gap-2 py-3 text-xs"
          onclick={() => void switchPanel(view)}
        >
          <span class="font-medium [writing-mode:vertical-rl]">{labels[view]}</span
          ><span class="tabular-nums">{counts[view]}</span>
        </button>
      {/each}
    </div>
  {/if}
  <section
    data-address-additions
    hidden={!open}
    aria-label={labels[active]}
    class={overlay
      ? 'border-border bg-panel absolute top-3 left-0 z-30 flex max-h-[80dvh] w-80 max-w-[calc(100vw-3rem)] flex-col overflow-hidden rounded-lg border shadow-lg'
      : 'border-border/60 bg-muted/20 flex min-h-0 w-86 flex-1 flex-col border-r'}
  >
    <div
      class="flex min-h-10 shrink-0 items-center justify-between gap-2 pr-3 {fields
        ? 'mt-2'
        : 'mt-5'} {overlay ? 'pl-3' : 'pl-9'}"
    >
      <h2 class="flex min-h-10 items-center gap-2 text-lg font-semibold">
        {#if active === 'details'}
          <DetailsIcon class="text-primary size-5 shrink-0" aria-hidden="true" />
        {:else if active === 'fields'}
          <FieldsIcon class="text-primary size-5 shrink-0" aria-hidden="true" />
        {:else}
          <IdentifiersIcon class="text-primary size-5 shrink-0" aria-hidden="true" />
        {/if}
        {labels[active]}
        <span class="text-muted-foreground text-sm tabular-nums">{counts[active]}</span>
      </h2>
      <button
        type="button"
        id={uid + '-close'}
        aria-label={m.address_parts_hide()}
        aria-expanded="true"
        class="text-muted-foreground hover:text-primary grid size-8 place-items-center"
        onclick={() => void switchPanel(active)}
      >
        <PanelLeftIcon class="size-4" />
      </button>
    </div>
    {#each views as view}
      <div
        hidden={active !== view}
        id={uid + '-' + view}
        data-location-view={view}
        {@attach node => observeItems(node, view)}
        class="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain py-3 pr-3 {overlay
          ? 'pl-3'
          : 'pl-9'}"
      >
        {#if view === 'fields'}
          {@render fields?.()}
        {:else}
          {@render record(view)}
        {/if}
      </div>
    {/each}
    <div
      data-location-tabs
      class="border-border bg-panel grid shrink-0 border-t {fields
        ? 'grid-cols-3'
        : 'grid-cols-2'}"
    >
      {#each views as view}
        <button
          type="button"
          disabled={view === 'fields' && !counts.fields}
          aria-pressed={active === view}
          aria-controls={uid + '-' + view}
          class="text-muted-foreground hover:text-primary aria-pressed:bg-primary/10 aria-pressed:text-primary h-8 min-w-0 px-1 text-xs font-medium"
          onclick={() => (active = view)}
        >
          {labels[view]}
        </button>
      {/each}
    </div>
  </section>
</div>
