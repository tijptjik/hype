<script lang="ts">
// BITS COMPONENTS
import { Button } from '#lib/bits/core/button/index.js'
// I18N
import { m } from '#lib/i18n.js'
// ICONS
import ChevronLeftIcon from 'virtual:icons/proicons/chevron-left'
import ChevronRightIcon from 'virtual:icons/proicons/chevron-right'

let {
  inline = false,
  hasPrevious,
  hasNext,
  onNavigatePrevious,
  onNavigateNext,
}: {
  inline?: boolean
  hasPrevious?: boolean
  hasNext?: boolean
  onNavigatePrevious?: () => void
  onNavigateNext?: () => void
} = $props()
</script>
<div
  data-feature-stepper
  class={inline
    ? 'inline-flex items-center gap-1'
    : 'bg-panel text-foreground inline-flex min-h-11 items-center gap-2 rounded-full border border-[color:color-mix(in_oklab,var(--color-foreground)_12%,transparent)] px-2.5 py-1 backdrop-blur-[14px]'}
>
  <Button
    text={m.slimy_helpful_shad_vent()}
    iconComponent={ChevronLeftIcon}
    color="dark"
    style="transparent"
    size="sm"
    hideLabel={true}
    hideLabelInstantly={true}
    disabled={!hasPrevious}
    iconClasses="h-5.5 w-5.5"
    class="h-10 w-6 !border-0 !bg-transparent p-0 text-[var(--color-foreground)] shadow-none transition-[background-color,opacity] duration-180 ease-out disabled:opacity-35"
    onClick={() => onNavigatePrevious?.()}
  />
  <Button
    text={m.curly_flaky_panther_mop()}
    iconComponent={ChevronRightIcon}
    color="dark"
    style="transparent"
    size="sm"
    hideLabel={true}
    hideLabelInstantly={true}
    disabled={!hasNext}
    iconClasses="h-5.5 w-5.5"
    class="h-10 w-6 hover:text-white disabled:opacity-35"
    onClick={() => onNavigateNext?.()}
  />
</div>
