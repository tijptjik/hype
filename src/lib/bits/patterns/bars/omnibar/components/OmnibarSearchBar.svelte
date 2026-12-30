<script lang="ts">
import { tick, onDestroy, untrack } from 'svelte'
import { prefersReducedMotion } from 'svelte/motion'
import { slide } from 'svelte/transition'
// ACTIONS
import { fitSearchTray } from '../fitSearchTray'
import {
  clickOutside,
  focusOnSlash,
  handleEscape,
  selectOnEnter,
} from '#lib/actions.js'
// BITS
import ScrollableText from '#lib/bits/custom/text/ScrollableText.svelte'
import Icon from '#lib/bits/custom/icon/Icon.svelte'
// COMPONENTS
import OmnibarNavigationArrow from './OmnibarNavigationArrow.svelte'
import type { PlaceSelection } from '#lib/context/featureDraft.svelte.js'
import OmnibarPlaceResults from './OmnibarPlaceResults.svelte'
import OmnibarNewFeature from './OmnibarNewFeature.svelte'
import OmnibarResults from './OmnibarResults.svelte'
// I18N
import { getLocale, getLocaleKey, m } from '#lib/i18n.js'
// ICONS
import ReturnArrow from 'virtual:icons/lucide/undo-2'
import Sliders from 'virtual:icons/lucide/sliders-horizontal'
import Close from 'virtual:icons/proicons/cancel'
import MagnifyingGlass from 'virtual:icons/proicons/search'
// STYLES
import {
  getOmnibarResultsClasses,
  getOmnibarSearchBarClasses,
  getOmnibarSurfaceClasses,
} from '../omnibar.styles'
// TYPES
import type { OmnibarSearchBarProps } from './omnibarPrimitives.types'

let { search, hasElevatedChrome, effectiveAppMainWidth }: OmnibarSearchBarProps =
  $props()
let placeTerm = $state<string | null>(null)
let activeIndex = $state(-1)
let settings = $state(false)
let inputElement = $state<HTMLInputElement>()

let preview = $state.raw<{ rows: PlaceSelection[]; index: number } | null>(null)
const list = $derived(preview?.rows ?? [])
const position = $derived(preview?.index ?? 0)
const candidate = $derived(preview?.rows[preview.index])
const candidateAddress = $derived(candidate ? display(candidate.addresses) : '')
let releaseMarker: (() => void) | undefined
let backButton = $state<HTMLButtonElement>()

function previewPoint(row: PlaceSelection | null): void {
  releaseMarker?.()
  releaseMarker = row
    ? untrack(() => search.onPreviewPlace?.(row.coordinates))
    : undefined
}

onDestroy(() => releaseMarker?.())

function showCandidate(rows: PlaceSelection[], index: number): void {
  activeIndex = index
  preview = { rows, index }
  previewPoint(rows[index])
  void tick().then(() => backButton?.focus())
}

function display(values: Record<string, string>): string {
  return (
    values[getLocale()] ||
    values[getLocaleKey()] ||
    Object.values(values).find(Boolean) ||
    ''
  )
}

function backToResults(): void {
  previewPoint(candidate ?? null)
  preview = null
  void tick().then(() => inputElement?.focus())
}

function exitPlaceSearch(): void {
  previewPoint(null)
  placeTerm = null
  inputElement?.focus()
}

function escapeSearch(): void {
  if (preview) backToResults()
  else if (placeTerm !== null) exitPlaceSearch()
  else search.onClearSearchOrCloseTray()
}

$effect(() => {
  if (!search.isTrayOpen) placeTerm = null
  if (placeTerm === null) {
    settings = false
    preview = null
    previewPoint(null)
  }
})

const updating = $derived(
  placeTerm === null &&
    search.isTrayOpen &&
    (search.updating ?? search.sections.some(section => section.loading)),
)
const searchBarClasses = $derived(
  getOmnibarSearchBarClasses({ hasElevatedChrome, effectiveAppMainWidth }),
)
const resultsClasses = $derived(
  getOmnibarResultsClasses({ hasElevatedChrome, effectiveAppMainWidth }),
)
const surfaceClasses = $derived(
  getOmnibarSurfaceClasses({ hasElevatedChrome, effectiveAppMainWidth }),
)

/** Navigate only result buttons that the fitted tray currently displays. */
function navigateResults(node: HTMLElement): { destroy: () => void } {
  async function onKeyDown(event: KeyboardEvent): Promise<void> {
    const target = event.target
    if (!(target instanceof HTMLElement)) return
    if (preview && event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      backToResults()
      return
    }
    const input = node.querySelector<HTMLInputElement>('#omni-search-bar')
    const isInput = target === input
    // Tab enters the results directly, even when the operating status controls are open.
    if (placeTerm !== null && event.key === 'Tab' && !preview) {
      const first = node.querySelector<HTMLButtonElement>('[data-place-result]')
      if (isInput && !event.shiftKey && first) {
        event.preventDefault()
        first.focus()
      } else if (target === first && event.shiftKey) {
        event.preventDefault()
        input?.focus()
      }
      return
    }
    if (
      !isInput &&
      !target.matches('[data-omni-result]') &&
      !(placeTerm !== null && event.key === 'Escape')
    )
      return

    if (event.key === 'Escape' && !isInput) {
      event.preventDefault()
      event.stopPropagation()
      input?.focus()
      escapeSearch()
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    event.preventDefault()
    if (!search.isTrayOpen) {
      search.onOpenTray()
      await tick()
    }
    const results = [
      ...node.querySelectorAll<HTMLButtonElement>('[data-omni-result]'),
    ].filter(result => result.getClientRects().length > 0)
    if (!results.length) return
    const index = results.indexOf(target as HTMLButtonElement)
    const next =
      event.key === 'ArrowDown'
        ? (results[index + 1] ?? input)
        : index < 0
          ? results.at(-1)
          : (results[index - 1] ?? input)
    next?.focus()
  }
  node.addEventListener('keydown', onKeyDown)
  return { destroy: () => node.removeEventListener('keydown', onKeyDown) }
}
</script>

<div
  class="relative flex min-h-0 flex-col"
  data-omni-search
  use:navigateResults
  use:clickOutside={() => {
    if (search.isTrayOpen) {
      search.onCloseTray()
    }
  }}
>
  <div class={surfaceClasses}>
    {#if preview && candidate}
      <div class={searchBarClasses} data-place-candidate>
        <OmnibarNavigationArrow
          direction="left"
          disabled={position === 0}
          onClick={() => showCandidate(list, position - 1)}
        />
        <button
          type="button"
          bind:this={backButton}
          aria-label={m.admin__project_license_back()}
          class="text-primary hover:bg-raised grid size-11 shrink-0 place-items-center rounded-full"
          onclick={event => {
            event.stopPropagation()
            backToResults()
          }}
        >
          <ReturnArrow class="size-5" aria-hidden="true" />
        </button>
        <div class="min-w-0 flex-1 px-2 py-2 text-sm break-words" aria-live="polite">
          <strong>{display(candidate.names)}</strong>
          {#if candidateAddress}
            {#key candidateAddress}
              <div
                data-place-address
                class="text-muted-foreground h-4 min-w-0 text-xs leading-4"
                title={candidateAddress}
              >
                {#if prefersReducedMotion.current}
                  <span
                    class="block h-4 [scrollbar-width:none] overflow-x-auto whitespace-nowrap"
                    >{candidateAddress}</span
                  >
                {:else}
                  <ScrollableText text={candidateAddress} containerClass="h-4" />
                {/if}
              </div>
            {/key}
          {/if}
        </div>
        <button
          type="button"
          data-place-accept
          aria-label={m.accept()}
          class="min-h-11 min-w-11 shrink-0 rounded-full bg-white px-3 text-sm font-semibold text-black"
          onclick={event => search.onCreateFeature(event, candidate)}
        >
          OK
        </button>
        <OmnibarNavigationArrow
          direction="right"
          disabled={position + 1 === list.length}
          onClick={() => showCandidate(list, position + 1)}
        />
      </div>
    {:else}
      <div class={searchBarClasses}>
        {#if placeTerm !== null}
          <span
            class="border-border text-primary ml-4 shrink-0 border-r pr-3 text-sm font-semibold"
            >{m.whole_house_cougar_hurl_menu()}</span
          >
        {/if}
        {#if placeTerm !== null}
          <div class="order-last mr-2 flex shrink-0 items-center">
            <button
              type="button"
              class="hover:bg-raised grid size-10 place-items-center rounded-full"
              aria-expanded={settings}
              aria-label={m.feature_location_settings()}
              onclick={() => (settings = !settings)}
            >
              <Sliders class="size-5" />
            </button>
            <button
              type="button"
              class="hover:bg-raised grid size-10 place-items-center rounded-full"
              aria-label={m.cancel()}
              onclick={event => {
                event.stopPropagation()
                exitPlaceSearch()
              }}
            >
              <Close class="size-5" />
            </button>
          </div>
        {/if}
        <input
          aria-label={placeTerm === null
            ? m.omni__placeholder()
            : m.new_place__placeholder()}
          id="omni-search-bar"
          type="text"
          bind:this={inputElement}
          value={placeTerm ?? search.term}
          maxlength={placeTerm === null ? undefined : 200}
          placeholder={placeTerm === null
            ? m.omni__placeholder()
            : m.new_place__placeholder()}
          oninput={event => {
            if (placeTerm !== null) placeTerm = event.currentTarget.value
            else search.onSearchTermChange(event.currentTarget.value)
          }}
          onfocus={search.onOpenTray}
          class="bg-panel text-base-content placeholder:text-muted-foreground h-12 w-full min-w-0 appearance-none rounded-lg border-0 text-sm caret-current focus:outline-none {placeTerm ===
          null
            ? 'pr-20 pl-6'
            : 'px-3'}"
          use:focusOnSlash={() => void null}
          use:selectOnEnter={() => {
            if (placeTerm === null) search.onSelectFirstResult()
            else
              inputElement
                ?.closest('[data-omni-search]')
                ?.querySelector<HTMLButtonElement>(
                  '[data-place-result][aria-current=true]',
                )
                ?.click()
          }}
          use:handleEscape={escapeSearch}
        >
        {#if placeTerm === null}
          <div
            class="pointer-events-none absolute inset-y-0 right-2 flex items-center gap-3 pr-3"
          >
            <span
              role="status"
              class="flex size-4 items-center justify-center transition-opacity duration-150 motion-reduce:transition-none {updating
                ? 'opacity-100'
                : 'opacity-0'}"
            >
              <span
                aria-hidden="true"
                class="border-primary/20 border-t-primary size-3 rounded-full border-2 motion-safe:animate-spin"
              ></span>
              <span class="sr-only">{updating ? m.resource_loading() : ''}</span>
            </span>
            <Icon src={MagnifyingGlass} tone="base" class="h-6 w-6" />
          </div>
        {/if}
      </div>
    {/if}
  </div>

  {#if search.isTrayOpen}
    <div class="pointer-events-none absolute inset-x-0 top-full z-40">
      {#if placeTerm !== null}
        <div
          class={resultsClasses}
          style:display={preview || (!settings && !placeTerm.trim())
            ? 'none'
            : undefined}
          data-omni-tray
          style="max-height: calc(var(--omni-available-height, 100dvh) - 4rem);"
        >
          <OmnibarPlaceResults
            bind:activeIndex
            term={placeTerm}
            {settings}
            onSelect={showCandidate}
            onPreview={previewPoint}
          />
        </div>
      {:else}
        <div
          class={resultsClasses}
          data-omni-tray
          use:fitSearchTray={{
            viewport: search.viewport,
            expanded: search.expanded,
            sections: search.sections,
          }}
          style="max-height: calc(var(--omni-available-height, 100dvh) - 4rem);"
          in:slide={{ duration: 200 }}
          out:slide={{ duration: 160 }}
        >
          <div data-omni-scroll class="min-h-0 flex-1 overflow-y-auto">
            <OmnibarResults sections={search.sections} {updating} />
          </div>
          <div data-omni-footer class="shrink-0">
            <OmnibarNewFeature
              onCreateFeature={search.onCreateFeature}
              onSearch={() => {
                if (search.canStartPlaceSearch?.() === false) return
                placeTerm = search.term
                inputElement?.focus()
                inputElement?.select()
              }}
            />
          </div>
        </div>
      {/if}
    </div>
  {/if}
</div>
