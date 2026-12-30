<script lang="ts">
// COMPONENTS
import LocaleToolbar from '#lib/bits/custom/localeControls/LocaleToolbar.svelte'
import { displayedLocales } from '#lib/bits/custom/localeControls/localeControls.js'
import { contentLocaleOptions } from './contentLocaleOptions'
// I18N
import { getLocaleKey } from '#lib/i18n.js'
import { normalizeContentLocales } from '#lib/content-locales/model.js'
// TYPES
import type { Snippet } from 'svelte'

let {
  expanded = $bindable(false),
  header,
  locales,
  stored = [],
  integratedToolbar = false,
  editing,
  children,
}: {
  expanded?: boolean
  header?: Snippet<[Snippet]>
  locales: string[]
  stored?: string[]
  integratedToolbar?: boolean
  editing: boolean
  children: Snippet<[string[], boolean, string[]]>
} = $props()
let choices = $state<string[] | undefined>()
let visible = $state<string[] | undefined>()
const initial = $derived(normalizeContentLocales([...locales, ...stored]))
const selected = $derived(choices ?? (initial.length ? initial : ['en']))
const shown = $derived(
  displayedLocales(
    { selectedLocales: selected, visibleLocales: visible ?? selected },
    expanded,
  ),
)
</script>
{#snippet controls()}
  {#if integratedToolbar || !header || expanded}
    <LocaleToolbar
      alwaysExpanded={!!header && !integratedToolbar}
      horizontal={integratedToolbar}
      shortLabels={integratedToolbar}
      class={integratedToolbar
        ? 'max-w-full [&_[data-control-label]]:hidden @min-[520px]:[&_[data-control-label]]:inline'
        : ''}
      selectedLocales={selected}
      visibleLocales={visible ?? selected}
      options={contentLocaleOptions(getLocaleKey())}
      {expanded}
      allowAdd={editing}
      mode={editing ? 'membership' : 'visibility'}
      onExpandedChange={value => (expanded = value)}
      onChange={change => {
        choices = change.selectedLocales
        visible = change.visibleLocales
        if (change.action === 'add') expanded = true
      }}
    />
  {/if}
{/snippet}
{#if header}
  {@render header(controls)}
{:else}
  {@render controls()}
{/if}
{#if stored.some(locale => !selected.includes(locale))}
  <small>Removing a language hides its fields. Saved translations are retained.</small>
{/if}
{@render children(shown, expanded, selected)}
