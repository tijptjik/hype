<script lang="ts">
// SVELTE
import { tick, type Snippet } from 'svelte'
// I18N
import { m } from '#lib/i18n.js'
// ICONS
import RemoveIcon from 'virtual:icons/lucide/x'
import TrashIcon from 'virtual:icons/proicons/delete'
// VALUE FORMATTING
import { phoneDisplay } from '#lib/utils/phone-property.js'
// COMPONENTS
import FeatureFieldInput from './FeatureFieldInput.svelte'
let active = $state(-1)
/** Reveal the input without changing the number or its validation state. */
async function editNumber(index: number): Promise<void> {
  active = index
  await tick()
  document.getElementById(id + '-' + index)?.focus()
}
let {
  id,
  value = '',
  placeholder = '',
  isEditing = true,
  compact = false,
  allowRemoveLast = false,
  headerAction = false,
  indicator,
  rowAction,
  onChange,
}: {
  indicator?: Snippet<[number]>
  rowAction?: Snippet<[number]>
  compact?: boolean
  allowRemoveLast?: boolean
  headerAction?: boolean
  id: string
  value?: string | null
  placeholder?: string
  isEditing?: boolean
  onChange: (value: string) => void
} = $props()
const numbers = $derived.by((): string[] => {
  if (!value?.trim()) return ['']
  if (value.trim().startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(value)
      if (Array.isArray(parsed) && parsed.every(item => typeof item === 'string'))
        return parsed.length ? parsed : ['']
    } catch {
      /* Preserve invalid legacy input for correction. */
    }
    return [value]
  }
  return value.split(/\r?\n/)
})
function save(next: string[]): void {
  onChange(JSON.stringify(next.filter(number => number.trim())))
}
/** Add another editable number.
 * @returns Nothing; emits the updated collection.
 */
export function add(): void {
  if (!canAdd()) return
  const next = numbers.length
  onChange(JSON.stringify([...numbers, '']))
  if (compact) void editNumber(next)
}
/** Whether the current collection can accept another number.
 * @returns True when all existing entries contain text.
 */
export function canAdd(): boolean {
  return !numbers.some(number => !number.trim())
}
</script>
<div class="min-w-0 flex-1 space-y-2">
  {#each numbers as number, index}
    {@const display = phoneDisplay(number)}
    {#if !isEditing}
      <div class="text-foreground flex min-h-12 items-center gap-3 text-base">
        {#if display.flag}
          <span role="img" aria-label={display.country} class="text-xl leading-none"
            >{display.flag}</span
          >
        {/if}
        <span class="inline-flex min-w-0 items-center">
          {#if display.href}
            <a
              href={display.href}
              class="hover:text-primary tabular-nums"
              title={compact ? display.text : undefined}
              aria-label={compact ? display.text : undefined}
              >{compact ? display.national : display.text}</a
            >
          {:else}
            <span>{display.text || '—'}</span>
          {/if}
          {@render indicator?.(index)}</span
        >
      </div>
    {:else}
      <div class="group/value flex items-center gap-2">
        <div class="flex min-w-0 flex-1 items-center">
          {#if compact && active !== index && display.href}
            <button
              class="hover:bg-muted flex min-h-10 min-w-0 items-center gap-4 rounded-md text-left [overflow-wrap:anywhere] tabular-nums"
              type="button"
              onclick={() => editNumber(index)}
            >
              {#if display.flag}
                <span class="w-5 shrink-0 text-center" aria-hidden="true"
                  >{display.flag}</span
                >
              {/if}
              {display.text}
            </button>
          {:else}
            <div
              class="min-w-0 flex-1 [&_.bits-form\_\_label]:hidden!"
              onfocusin={() => (active = index)}
              onfocusout={() => (active = -1)}
            >
              <FeatureFieldInput
                id={`${id}-${index}`}
                isPhone={true}
                value={number}
                {placeholder}
                {isEditing}
                onChange={next => {
                  const updated = [...numbers]
                  updated[index] = next
                  onChange(
                    !rowAction && updated.every(item => !item.trim())
                      ? ''
                      : JSON.stringify(updated),
                  )
                }}
              />
            </div>
          {/if}
          {@render indicator?.(index)}
        </div>
        {#if rowAction}
          {@render rowAction(index)}
        {:else if isEditing && (allowRemoveLast || numbers.length > 1)}
          <button
            type="button"
            class="text-muted-foreground hover:bg-destructive/10 hover:text-destructive {compact
              ? active !== index && display.href
                ? 'mt-0.5'
                : 'mt-[3px]'
              : 'mt-1.5'} flex size-9 shrink-0 items-center justify-center rounded"
            data-tooltip={m.location_contact_remove_phone()}
            aria-label={`${m.location_contact_remove_phone()} ${index + 1}`}
            onclick={() => save(numbers.filter((_, i) => i !== index))}
          >
            {#if compact}
              <RemoveIcon class="size-4" />
            {:else}
              <TrashIcon class="size-5" />
            {/if}
          </button>
        {/if}
      </div>
    {/if}
  {/each}
  {#if isEditing && !headerAction}
    <button
      type="button"
      class="text-xs underline disabled:opacity-40"
      disabled={numbers.some(number => !number.trim())}
      onclick={add}
    >
      {m.location_contact_add_phone()}
    </button>
  {/if}
</div>
