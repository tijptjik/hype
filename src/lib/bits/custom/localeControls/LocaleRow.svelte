<script lang="ts">
// TYPES
import type { Snippet } from 'svelte'

let {
  visible,
  spaced,
  locale,
  sticky = false,
  gutter = false,
  children,
}: {
  visible: boolean
  spaced: boolean
  locale?: string
  sticky?: boolean
  gutter?: boolean
  children: Snippet
} = $props()
</script>

<!-- Keep the natural row height and its contents intact throughout both directions. -->
<div
  data-locale-row
  aria-hidden={!visible}
  inert={!visible}
  class="grid min-w-0 transition-[grid-template-rows,opacity,margin] duration-200 motion-reduce:transition-none"
  style:grid-template-rows={visible ? '1fr' : '0fr'}
  style:opacity={visible ? 1 : 0}
  style:margin-top={visible && spaced ? '8px' : '0px'}
  style:scroll-margin-top={locale
    ? 'calc(var(--profile-locale-toolbar-height, 0px) + var(--profile-field-header-height, 0px))'
    : undefined}
  data-profile-locale={locale}
>
  <div
    class="relative min-h-0 min-w-0 {sticky && visible
      ? 'overflow-visible'
      : 'overflow-hidden'} {gutter
      ? 'grid grid-cols-[2.5rem_minmax(0,1fr)] items-start gap-2'
      : ''}"
  >
    {@render children()}
  </div>
</div>
