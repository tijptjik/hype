<script lang="ts">
// BITS
import Icon from '#lib/bits/custom/icon/Icon.svelte'
// I18N
import { m } from '#lib/i18n.js'
// ICONS
import ChevronLeft from 'virtual:icons/proicons/chevron-left'
import ChevronRight from 'virtual:icons/proicons/chevron-right'
// TYPES
import type { OmnibarNavigationArrowProps } from './omnibarPrimitives.types'

let { direction, disabled = false, onClick }: OmnibarNavigationArrowProps = $props()
</script>

<button
  type="button"
  class="group flex h-full min-h-11 w-12 flex-none touch-none items-center justify-center rounded-none bg-panel transition-colors duration-300 focus:outline-none {direction ===
  'right'
    ? 'w-140:rounded-r-md'
    : 'w-140:rounded-l-md'}"
  aria-label={direction === 'left'
    ? m.linked_events_previous()
    : m.linked_events_next()}
  {disabled}
  onclick={onClick}
>
  <Icon
    src={direction === 'left' ? ChevronLeft : ChevronRight}
    class="h-5 w-5 transition-opacity duration-200 group-hover:text-neutral-content {disabled
      ? 'opacity-50'
      : ''}"
  />
</button>
