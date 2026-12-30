<script lang="ts">
// SVELTE
import { tick } from 'svelte'
// DIALOG
import { Dialog } from 'bits-ui'
// I18N
import { m } from '#lib/i18n.js'
// ICONS
import TemplateIcon from '#lib/bits/custom/icon/TemplateIcon.svelte'
import Braces from 'virtual:icons/lucide/braces'
import Languages from 'virtual:icons/lucide/languages'
import LinkIcon from 'virtual:icons/lucide/link'
import MapPin from 'virtual:icons/lucide/map-pin'
import Pencil from 'virtual:icons/lucide/pencil'
import Split from 'virtual:icons/lucide/split'
// BITS
import Badge from '#lib/bits/custom/badge/Badge.svelte'
// COMPONENTS
import FeatureTitleTemplate from './FeatureTitleTemplate.svelte'
// TYPES
import type { FeatureNameRule } from '#lib/features/locationPolicy.js'

let {
  rule = null,
  scopeId,
  templateHref,
  locale,
  fromLocation = false,
  compactActions = false,
  custom = false,
  editable = false,
  required = false,
  editingBase = false,
  onBaseName,
  onCustomize,
  onRestore,
  onLocation,
  onApplyAll,
}: {
  rule?: FeatureNameRule | null
  scopeId: string
  templateHref?: string
  locale: string
  fromLocation?: boolean
  compactActions?: boolean
  custom?: boolean
  editable?: boolean
  required?: boolean
  editingBase?: boolean
  onBaseName?: () => void
  onCustomize: () => void
  onRestore: () => void
  onLocation: () => void
  onApplyAll?: () => void
} = $props()
let expanded = $state(false)
// A retained naming template does not imply that a Location is still associated.
const template = $derived(
  Boolean(rule?.registry || rule?.conditions.length || rule?.base === 'feature'),
)
const automatic = $derived(!custom && (fromLocation || Boolean(rule)))
const iconClass =
  'text-primary hover:bg-muted focus-visible:outline-primary inline-flex size-7 items-center justify-center rounded focus-visible:outline-2 focus-visible:outline-offset-2'
const actionClass =
  'text-primary decoration-primary/40 focus-visible:outline-primary inline-flex items-center gap-1.5 rounded py-1 text-[10px] font-semibold uppercase underline-offset-4 hover:underline hover:decoration-current focus-visible:underline focus-visible:outline-2 focus-visible:outline-offset-2'

/** Keep the displayed title as an override and immediately enter its inline editor.
 * @param event Click identifying the corresponding language row.
 * @returns Completion once the updated title control has opened.
 */
async function customize(event: MouseEvent): Promise<void> {
  const button = event.currentTarget as HTMLButtonElement
  const field = button.closest('[data-profile-field]')
  onCustomize()
  await tick()
  const row = Array.from(
    field?.querySelectorAll<HTMLElement>('[data-profile-locale]') ?? [],
  ).find(element => element.dataset.profileLocale === locale)
  row?.querySelector<HTMLElement>('[role="button"]')?.click()
}
</script>

<Dialog.Root bind:open={expanded}>
  <div
    class="@container/title-actions flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 text-xs"
    data-title-source
  >
    <span class="text-muted-foreground inline-flex min-h-7 items-center">
      {#if custom || template || fromLocation}
        <Badge
          text={custom
            ? m.feature_title_custom()
            : template
              ? m.feature_title_from_template()
              : m.feature_name_derived_help()}
          class="mr-1 px-2 py-0.5 text-[10px] tracking-wider"
        />
        {#if editable && fromLocation && !template && compactActions}
          <button
            type="button"
            class={iconClass}
            aria-label={m.feature_title_go_location()}
            title={m.feature_title_go_location()}
            onclick={onLocation}
          >
            <LinkIcon class="size-4" aria-hidden="true" />
          </button>
        {/if}
        {#if !custom && template && fromLocation}
          · {m.feature_name_derived_help()}
        {/if}
      {/if}
    </span>
    <div
      class="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-x-4 gap-y-1"
    >
      <!-- Registered templates open the permission-checked editor. Legacy rules only have a viewer. -->
      {#if editable && !custom && template && onBaseName}
        <button
          type="button"
          class={`${actionClass} disabled:cursor-not-allowed disabled:no-underline disabled:opacity-40`}
          disabled={editingBase}
          title={m.feature_title_base_name()}
          onclick={onBaseName}
        >
          <Pencil class="size-4" aria-hidden="true" />
          <span class="@max-[19rem]/title-actions:sr-only"
            >{m.feature_title_base_name()}</span
          >
        </button>
      {/if}
      {#if editable && !custom && templateHref}
        <a
          href={templateHref}
          class={actionClass}
          aria-label={m.feature_title_edit_template()}
          title={m.feature_title_edit_template()}
        >
          <Braces class="size-4" aria-hidden="true" />
          <span class="@max-[23.5rem]/title-actions:sr-only"
            >{m.feature_title_template()}</span
          >
        </a>
      {:else if template && !rule?.registry && !(editable && custom)}
        <Dialog.Trigger type="button" class={actionClass}
          >{m.feature_title_view_template()}</Dialog.Trigger
        >
      {/if}
      {#if editable}
        {#if fromLocation && !template && !compactActions}
          <button
            type="button"
            class={actionClass}
            title={m.feature_title_go_location()}
            onclick={onLocation}
          >
            {#if custom}
              <LinkIcon class="size-4" aria-hidden="true" />
            {:else}
              <MapPin class="size-4" aria-hidden="true" />
            {/if}
            <span
              class={onApplyAll
                ? '@max-[28rem]/title-actions:sr-only'
                : '@max-[21rem]/title-actions:sr-only'}
              >{m.feature_title_go_location()}</span
            >
          </button>
        {/if}
        {#if custom && (rule || fromLocation)}
          <button
            type="button"
            class={actionClass}
            onclick={onRestore}
            title={template
              ? m.feature_title_use_template()
              : m.feature_title_use_location()}
          >
            {#if template}
              <TemplateIcon class="size-4" />
            {:else}
              <MapPin class="size-4" aria-hidden="true" />
            {/if}
            <span
              class={onApplyAll
                ? '@max-[23rem]/title-actions:sr-only'
                : '@max-[17rem]/title-actions:sr-only'}
            >
              {template
                ? m.feature_title_use_template()
                : m.feature_title_use_location()}
            </span>
          </button>
        {/if}
        {#if automatic && !required}
          <button
            type="button"
            class={actionClass}
            title={m.feature_title_customize_help()}
            aria-label={m.feature_title_use_custom()}
            onclick={customize}
          >
            <Split class="size-4" aria-hidden="true" />
            {#if template}
              <span class="@max-[16.5rem]/title-actions:sr-only"
                >{m.feature_title_custom()}</span
              >
            {:else}
              <span
                class={onApplyAll
                  ? '@max-[23rem]/title-actions:sr-only'
                  : '@max-[17rem]/title-actions:sr-only'}
                >{m.feature_title_custom()}</span
              >
            {/if}
          </button>
        {/if}
        {#if onApplyAll && (custom || (fromLocation && !template))}
          <button
            type="button"
            class={actionClass}
            onclick={onApplyAll}
            title={m.feature_title_apply_all()}
          >
            <Languages class="size-4" aria-hidden="true" />
            <span class="@max-[17rem]/title-actions:sr-only"
              >{m.feature_title_apply_all()}</span
            >
          </button>
        {/if}
      {/if}
    </div>
  </div>
  {#if rule}
    <Dialog.Portal>
      <Dialog.Overlay class="bits-dialog__overlay" />
      <Dialog.Content
        class="bits-dialog__content bits-theme max-h-[85dvh] w-[calc(100vw-2rem)] max-w-xl overflow-y-auto"
      >
        <Dialog.Title class="bits-dialog__title"
          >{m.feature_title_template()}</Dialog.Title
        >
        <Dialog.Description class="text-muted-foreground mb-4 text-sm"
          >{m.feature_title_template_help()}</Dialog.Description
        >
        <FeatureTitleTemplate {scopeId} {rule} {locale} />
        <Dialog.Close class={`${actionClass} mt-4`}
          >{m.feature_title_close()}</Dialog.Close
        >
      </Dialog.Content>
    </Dialog.Portal>
  {/if}
</Dialog.Root>
