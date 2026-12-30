<script lang="ts">
// ICONS
import CommunityIcon from '#lib/bits/custom/icon/CommunityIcon.svelte'
import OverrideIcon from 'virtual:icons/lucide/pencil'
// I18N
import { m } from '#lib/i18n.js'
// CONTEXT
import { getLinkedFields, type LinkedField } from './linkedFields.svelte.js'
let {
  field,
  fields = [field],
  label,
}: { field: LinkedField; fields?: LinkedField[]; label: string } = $props()
const editor = getLinkedFields()
const uid = $props.id()
// Legacy mixed communications remain separate until an explicit whole-section choice.
const mode = $derived(
  fields.every(key => editor?.mode(key) === 'community')
    ? 'community'
    : fields.every(key => editor?.mode(key) === 'internal')
      ? 'internal'
      : 'mixed',
)
const help = $derived(
  !editor?.canShare()
    ? m.linked_manual_help()
    : mode === 'mixed'
      ? m.linked_mixed_help()
      : mode === 'community'
        ? m.linked_shared_help()
        : m.linked_override_help(),
)
</script>

{#if editor?.available() &&
  fields.some(
    key =>
      editor?.dirty(key) &&
      !editor.transfer?.sharing(key) &&
      !editor.transfer?.pending(key),
  )}
  {@const current =
    mode === 'mixed'
      ? m.linked_mixed()
      : mode === 'community'
        ? m.linked_shared()
        : m.linked_override()}
  <div
    class="ml-auto flex max-w-full min-w-0 items-center justify-end gap-3 text-xs font-normal"
    data-linked-field={field}
    data-linked-mode={mode}
  >
    <span data-save-as class="text-muted-foreground shrink-0 text-xs"
      >{m.linked_apply()}</span
    >
    <span id={uid} class="sr-only" data-linked-section-help>{help}</span>

    <button
      type="button"
      aria-label={label + ' · ' + current}
      aria-describedby={uid}
      data-tooltip={help}
      disabled={!editor.canShare() ||
        editor.profile?.pending(field) ||
        ((field === 'location' || field === 'geometry') &&
          editor.addressReset?.pending(field))}
      data-destination={mode === 'community' ? 'internal' : 'community'}
      class="border-border text-foreground hover:bg-muted focus-visible:outline-primary inline-flex min-h-8 items-center gap-1 rounded-md border px-2 text-xs focus-visible:outline-2 disabled:opacity-60"
      onclick={() =>
        editor.change(fields, mode === 'community' ? 'internal' : 'community')}
    >
      {#if mode === 'community'}
        <CommunityIcon class="size-4" aria-hidden="true" />
      {:else if mode === 'internal'}
        <OverrideIcon class="size-4" aria-hidden="true" />
      {/if}{current}
    </button>
  </div>
{/if}
