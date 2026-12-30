<script lang="ts">
// SVELTE
import type { Snippet } from 'svelte'
// I18N
import { m } from '#lib/i18n.js'
// ICONS
import Check from 'virtual:icons/lucide/check'
import X from 'virtual:icons/lucide/x'
// COMPONENTS
import FormI18nInlineRow from '../formI18nSection/components/FormI18nInlineRow.svelte'

type TitleFields = {
  title: {
    as(type: 'hidden', value: string): Record<string, unknown>
    issues(): import('$app/server').RemoteFormIssue[] | undefined
  }
  titleGen: { as(type: 'hidden', value: string): Record<string, unknown> }
}

let {
  preview,
  value,
  override,
  generated,
  label,
  prefix = '',
  editable,
  fields,
  baseName,
  baseEditor,
  required,
  onChange,
  onEditStart,
}: {
  preview?: Snippet
  value: string
  override?: string
  generated: boolean
  label: string
  prefix?: string
  editable: boolean
  fields: object
  baseEditor?: {
    accept: (value: string) => Promise<void>
    cancel: () => void
  }
  baseName: string
  required: boolean
  onChange: (value: string | undefined, generated: boolean) => void
  onEditStart: () => void
} = $props()
const controls = $derived(fields as TitleFields)
let beforeEdit: { override: string | undefined; generated: boolean } | undefined
let draft = $state('')
let busy = $state(false)

/** Focus the temporary input without submitting its value to the main form. */
function startBaseEdit(input: HTMLInputElement): void {
  draft = baseName
  input.focus({ preventScroll: true })
}

/** Keep the input open if rendering the draft fails. */
async function acceptBase(): Promise<void> {
  if (busy || !baseEditor) return
  busy = true
  try {
    await baseEditor.accept(draft)
  } finally {
    busy = false
  }
}
</script>

<!-- Submit the authored base separately: the visible title is the naming rule's result. -->
<input {...controls.title.as('hidden', baseName)}>
<input {...controls.titleGen.as('hidden', generated ? 'true' : 'false')}>
{#snippet baseInput()}
  {#if baseEditor}
    <div class="absolute inset-0 flex min-w-0 items-center gap-1">
      <input
        {@attach startBaseEdit}
        class="border-input h-[42px] min-w-0 flex-1 rounded-md border pl-[11px] text-[15px] leading-[22px]"
        aria-label={`${m.feature_title_base_name()} · ${label}`}
        bind:value={draft}
        readonly={busy}
        onkeydown={event => {
          if ((event.key !== 'Escape' && event.key !== 'Enter') || event.isComposing)
            return
          event.preventDefault()
          event.stopPropagation()
          if (event.key === 'Escape') baseEditor?.cancel()
          else void acceptBase()
        }}
      >
      <button
        type="button"
        class="hover:bg-muted rounded p-2"
        aria-label={m.cancel()}
        title={m.cancel()}
        onclick={baseEditor.cancel}
      >
        <X class="size-4" />
      </button>
      <button
        type="button"
        class="text-primary hover:bg-muted rounded p-2"
        disabled={busy}
        aria-label={m.feature_title_accept_base()}
        title={m.feature_title_accept_base()}
        onclick={acceptBase}
      >
        <Check class="size-4" />
      </button>
    </div>
  {/if}
{/snippet}
<FormI18nInlineRow
  inlineEditor={baseEditor ? baseInput : undefined}
  {preview}
  {value}
  {label}
  {prefix}
  {editable}
  {required}
  isGenAI={generated}
  issues={controls.title.issues()}
  attrs={{
    value,
    'aria-label': label,
    oninput: (event: Event) => {
      onChange((event.currentTarget as HTMLInputElement).value, false)
      onEditStart()
    },
  }}
  onStart={() => {
    beforeEdit = { override, generated }
    onEditStart()
  }}
  onCancel={() => {
    if (beforeEdit) onChange(beforeEdit.override, beforeEdit.generated)
  }}
  onClear={() => {
    onChange('', false)
    onEditStart()
  }}
  onToggle={() => onChange(override, !generated)}
/>
