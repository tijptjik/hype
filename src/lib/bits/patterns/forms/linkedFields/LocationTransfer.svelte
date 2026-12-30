<script lang="ts">
// ICONS
import CommunityIcon from '#lib/bits/custom/icon/CommunityIcon.svelte'
import ResetIcon from 'virtual:icons/lucide/rotate-ccw'
import SaveIcon from 'virtual:icons/lucide/save'
import UndoIcon from 'virtual:icons/lucide/undo-2'
// I18N
import { m } from '#lib/i18n.js'
// CONTEXT
import { getLinkedFields, type TransferField } from './linkedFields.svelte.js'

let {
  field,
  locale,
  label,
  showReset = true,
}: {
  field: TransferField
  locale?: string
  label?: string
  showReset?: boolean
} = $props()
const editor = getLinkedFields()
const actions = editor?.transfer
const pending = $derived(actions?.pending(field, locale))
const outward = $derived(actions?.sharing(field, locale))
// A draft already has a destination selector. Do not promote a second, saved value.
const canPromote = $derived(
  editor?.canShare() && actions?.canContribute() && !editor.dirty(field),
)
const control =
  'border-border bg-muted/40 text-foreground hover:bg-muted focus-visible:outline-primary inline-flex min-h-7 items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-xs font-medium whitespace-nowrap focus-visible:outline-2 disabled:opacity-50'
const title = $derived(
  {
    location: m.feature_address_title(),
    geometry: m.linked_marker(),
    names: m.field_name(),
    phoneNumber: m.location_field_phone(),
    websites: m.location_websites(),
    socials: m.location_socials(),
    brands: m.location_brand_title(),
    accessibility: m.accessibility_title(),
    emails: m.location_emails(),
  }[field],
)
const scope = $derived(locale ? title + ' · ' + locale : title)
</script>
{#if editor?.available() && actions?.owned(field, locale)}
  <div
    class="flex min-w-0 flex-wrap items-center gap-1.5 text-xs font-normal"
    class:ml-auto={outward && !label}
    data-transfer={field}
    data-language={locale}
  >
    {#if label}
      <strong>{label}</strong>
    {/if}
    {#if outward}
      <div
        data-staged={field}
        class="ml-auto inline-flex max-w-full min-w-0 items-center gap-2 text-xs font-normal"
      >
        <span data-save-as class="text-muted-foreground shrink-0"
          >{m.linked_apply()}</span
        >
        <span
          class="border-border text-foreground inline-flex min-h-8 items-center gap-1 rounded-md border px-2"
        >
          <CommunityIcon
            class="size-4"
            aria-hidden="true"
          />{m.linked_community_source()}
        </span>
        <!-- Reserve space so hovering the section never shifts the destination. Touch keeps Undo reachable. -->
        <button
          type="button"
          data-undo={field}
          title={m.linked_undo_share()}
          aria-label={m.linked_undo_share() + ' · ' + scope}
          class="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-primary inline-flex min-h-8 items-center gap-1 rounded-md px-2 group-focus-within/transfer:opacity-100 group-hover/transfer:opacity-100 focus-visible:outline-2 [@media(hover:hover)]:opacity-0"
          onclick={() => actions?.toggle(field, locale, true)}
        >
          <ResetIcon class="size-3.5" aria-hidden="true" />
        </button>
      </div>
    {:else if showReset || pending || canPromote}
      <fieldset
        aria-label={scope}
        data-transfer-controls
        class="inline-flex max-w-full min-w-0 items-center gap-1"
      >
        {#if showReset || pending}
          <button
            type="button"
            disabled={!actions.canRelease()}
            data-restore={field}
            aria-label={(pending ? m.linked_undo_address() : m.linked_restore()) +
              ' · ' +
              scope}
            title={pending
              ? m.linked_undo_address()
              : m.linked_restore() + ' · ' + m.linked_source_rule()}
            aria-pressed={pending}
            class={control}
            onclick={() => actions?.toggle(field, locale)}
          >
            {#if pending}
              <UndoIcon class="size-3.5" aria-hidden="true" />
            {:else}
              <ResetIcon class="size-3.5" aria-hidden="true" />
            {/if}
            <span
              class={field === 'names' ? 'hidden @min-[20rem]/name:inline' : undefined}
              >{pending ? m.linked_transfer_undo() : m.forms__reset()}</span
            >
          </button>
        {/if}
        {#if !pending && canPromote}
          <button
            type="button"
            data-propagate={field}
            aria-label={m.linked_share() + ' · ' + scope}
            title={m.linked_share() + ' · ' + scope}
            class={control}
            onclick={() => actions?.toggle(field, locale, true)}
          >
            <SaveIcon class="size-3.5" aria-hidden="true" /><span
              class={field === 'names' ? 'hidden @min-[20rem]/name:inline' : undefined}
              >{m.forms__save()}</span
            >
          </button>
        {/if}
        {#if !pending}
          <span
            aria-hidden="true"
            class={[
              'text-muted-foreground ml-0.5 leading-tight',
              field === 'names' && 'hidden @min-[30rem]/name:inline',
            ]}
            >{m.linked_transfer_suffix()}</span
          >
        {/if}
      </fieldset>
    {/if}
  </div>
{/if}
