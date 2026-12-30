<script lang="ts">
// ICONS
import Pin from 'virtual:icons/proicons/location'
import Search from 'virtual:icons/proicons/search'
// I18N
import { m } from '#lib/i18n.js'
// TYPES
import type { OmnibarNewFeatureProps } from './omnibarPrimitives.types'

let { onCreateFeature, onSearch }: OmnibarNewFeatureProps = $props()
</script>

<div
  class="border-border bg-panel flex flex-wrap items-center justify-center gap-2 border-t px-3 py-2"
>
  <span class="text-muted-foreground px-1 text-sm font-semibold"
    >{m.whole_house_cougar_hurl()}</span
  >
  <div class="grid grid-cols-2 gap-2">
    <button
      type="button"
      onclick={onCreateFeature}
      class="bg-surface text-base-content hover:bg-raised flex min-h-11 items-center justify-center gap-2 rounded-full px-3 text-sm font-medium"
    >
      <Pin class="text-primary size-4 shrink-0" aria-hidden="true" />
      {m.new_place__location()}
    </button>
    <button
      type="button"
      onclick={onSearch}
      class="bg-surface text-base-content hover:bg-raised flex min-h-11 items-center justify-center gap-2 rounded-full px-3 text-sm font-medium"
    >
      <Search class="text-primary size-4 shrink-0" aria-hidden="true" />
      {m.new_place__search()}
    </button>
  </div>
</div>
