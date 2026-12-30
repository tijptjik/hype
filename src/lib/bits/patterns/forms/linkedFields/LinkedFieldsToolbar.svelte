<script lang="ts">
// SVELTE
import { slide } from 'svelte/transition'
import { prefersReducedMotion } from 'svelte/motion'
// ICONS
import LinkIcon from 'virtual:icons/lucide/link'
import CommunityIcon from '#lib/bits/custom/icon/CommunityIcon.svelte'
import OverrideIcon from 'virtual:icons/lucide/pencil'
// I18N
import { m } from '#lib/i18n.js'
// CONTEXT
import { getLinkedFields } from './linkedFields.svelte.js'

let { divider = false }: { divider?: boolean } = $props()
const editor = getLinkedFields()
const id = $props.id()
let expanded = $state(false)
const items = $derived([
  { value: 'community', label: m.linked_shared_filter(), Icon: CommunityIcon },
  {
    value: 'internal',
    label: editor?.transfer ? m.linked_local_filter() : m.linked_overrides(),
    Icon: OverrideIcon,
  },
] as const)
</script>

{#if editor?.available()}
  <div
    class="flex shrink-0 items-center justify-end gap-1 whitespace-nowrap"
    data-linked-fields-toolbar
  >
    {#if divider}
      <span class="bg-border mr-1 h-5 w-px shrink-0" aria-hidden="true"></span>
    {/if}
    <button
      type="button"
      class="text-muted-foreground hover:bg-muted focus-visible:outline-primary inline-flex h-9 shrink-0 items-center gap-2 rounded-md px-3 py-2 text-xs focus-visible:outline-2"
      aria-label={m.linked_fields_filter()}
      aria-controls={id}
      aria-expanded={expanded}
      onclick={() => (expanded = !expanded)}
    >
      <LinkIcon class="size-4" aria-hidden="true" />{m.linked_fields_filter()}
      {#if !expanded && editor.addressReset?.any()}
        <span
          role="img"
          aria-label={m.feature_address_overridden()}
          class="size-1.5 shrink-0 rounded-full bg-current"
          data-section-dot
        ></span>
      {/if}
    </button>
    {#if expanded}
      <div
        {id}
        class="flex shrink-0 items-center justify-end gap-1 whitespace-nowrap"
        transition:slide={{
          axis: 'x',
          duration: prefersReducedMotion.current ? 0 : 180,
        }}
      >
        {#each items as { value, label, Icon }}
          <button
            type="button"
            class="text-muted-foreground hover:bg-muted inline-flex min-h-8 items-center gap-1 rounded-md px-2 text-xs aria-pressed:bg-black aria-pressed:text-white"
            aria-pressed={(!editor.transfer && editor.filter === 'all') ||
              editor.filter === value}
            onclick={() => {
              editor.filter = editor.transfer
                ? editor.filter === value
                  ? 'all'
                  : value
                : editor.filter === 'all'
                  ? value === 'internal'
                    ? 'community'
                    : 'internal'
                  : editor.filter === 'none'
                    ? value
                    : editor.filter === value
                      ? 'none'
                      : 'all'
            }}
          >
            <Icon class="size-4 shrink-0" aria-hidden="true" />{label}
          </button>
        {/each}
      </div>
    {/if}
  </div>
{/if}
