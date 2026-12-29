<script lang="ts">
// COMMUNITY FIELDS
import CommunityIcon from '#lib/bits/custom/icon/CommunityIcon.svelte'
import { getLinkedFields } from '../linkedFields/linkedFields.svelte.js'
const linkedFields = getLinkedFields()
// SVELTE
import { onMount, tick } from 'svelte'
// I18N
import { m } from '#lib/i18n.js'
// COMPONENTS
import { reverseTabStop } from '#lib/bits/custom/form/reverseTabStop.js'
import AccessibilityFields from './AccessibilityFields.svelte'
// ICONS
import MobilityIcon from 'virtual:icons/lucide/accessibility'
import ResetIcon from 'virtual:icons/lucide/rotate-ccw'
// TYPES
import type { AccessibilityDraft } from '#lib/locations/accessibility.js'

let {
  value,
  onChange,
  hideHeading = false,
  onRemove,
}: {
  onRemove?: () => void
  hideHeading?: boolean
  value: AccessibilityDraft
  onChange: (value: AccessibilityDraft) => void
} = $props()
const uid = $props.id()
const changed = $derived(Object.values(value).some(answer => answer !== 'unknown'))
onMount(() => {
  void tick().then(() =>
    document.getElementById(`${uid}-stepFreeEntrance`)?.focus({ preventScroll: true }),
  )
})
</script>

<section
  hidden={linkedFields?.available() &&
    (linkedFields.filter === 'internal' || linkedFields.filter === 'none')}
  class="border-border space-y-3 border-t pt-5 pb-3"
  aria-label={m.accessibility_title()}
>
  {#if !hideHeading}
    <h2 class="text-muted-foreground text-xs font-medium">{m.accessibility_title()}</h2>
  {/if}
  <div class="group/subsection flex flex-wrap items-center gap-2">
    <h3 class="text-foreground flex items-center gap-2 text-base font-semibold">
      <MobilityIcon
        class="text-primary size-5"
        aria-hidden="true"
      />{m.accessibility_mobility_heading()}
    </h3>
    <button
      type="button"
      use:reverseTabStop
      aria-label={m.forms__reset()}
      class="text-muted-foreground hover:text-primary focus-visible:outline-primary flex size-7 shrink-0 items-center justify-center rounded opacity-0 transition-opacity group-focus-within/subsection:opacity-100 group-hover/subsection:opacity-100 focus-visible:opacity-100 focus-visible:outline-2"
      onclick={() => {
        if (changed) onChange({})
        onRemove?.()
      }}
    >
      <ResetIcon class="size-4" />
    </button>
    {#if linkedFields?.available() && linkedFields.dirty('accessibility')}
      <div class="ml-auto flex items-center gap-3">
        <span data-save-as class="text-muted-foreground text-xs"
          >{m.linked_apply()}</span
        >
        <button
          type="button"
          aria-disabled="true"
          data-tooltip={m.linked_mobility_help()}
          class="text-muted-foreground focus-visible:outline-primary inline-flex min-h-8 items-center gap-1 rounded text-xs focus-visible:outline-2"
        >
          <CommunityIcon class="size-3.5" aria-hidden="true" />{m.linked_shared()}
        </button>
      </div>
    {/if}
  </div>
  <AccessibilityFields {uid} {value} {onChange} />
</section>
