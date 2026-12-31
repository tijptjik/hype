<script lang="ts">
// I18N
import { getLocaleKey, m } from '#lib/i18n.js'
// COMPONENTS
import LocationIcon from '#lib/bits/custom/locationIcon/LocationIcon.svelte'
// DOMAIN
import { formatFloor } from '#lib/addresses/address3d.js'

import { recordedBuildingName } from '#lib/locations/kinds.i18n.js'

let {
  standalone = false,
  areas,
  initial = [],
  onChoose,
}: {
  standalone?: boolean
  areas: import('#lib/locations/venueLevel.js').AreaTarget[]
  initial?: string[]
  onChoose: (ids: string[]) => void
} = $props()
let chosen = $state<string[]>([])
$effect(() => {
  chosen = [...initial]
})
</script>
<div
  data-venue-targets
  class={[
    'mx-auto grid w-full max-w-md min-w-0 gap-3 text-sm',
    !standalone && 'mb-2 px-2 pt-4',
  ]}
>
  <button
    type="button"
    class="border-primary/50 text-primary hover:bg-primary/10 focus-visible:outline-primary flex min-h-10 items-center justify-center gap-2 rounded-lg border px-3 py-2 font-semibold"
    onclick={() => onChoose([])}
  >
    <LocationIcon kind="establishment" class="size-4 shrink-0" aria-hidden="true" />
    {m.venue_whole()}
  </button>
  <fieldset class="border-border grid min-w-0 gap-2 border-t pt-2">
    <legend
      class="text-muted-foreground mx-auto px-3 text-center text-xs font-semibold tracking-wide"
    >
      {m.venue_choose_areas()}
    </legend>
    {#each areas as area (area.id)}
      <label
        class="border-border hover:bg-muted has-checked:border-primary has-checked:bg-primary/10 has-focus-visible:outline-primary flex min-w-0 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 has-focus-visible:outline-2"
      >
        <input
          type="checkbox"
          class="accent-primary size-4 shrink-0"
          value={area.id}
          bind:group={chosen}
        >
        <span class="min-w-0 flex-1 font-medium break-words whitespace-normal"
          >{recordedBuildingName(area.names)}</span
        >
        {#if area.level}
          <span class="text-muted-foreground min-w-0 text-xs break-words"
            >{formatFloor(area.level, getLocaleKey())}</span
          >
        {/if}
      </label>
    {/each}
    <button
      type="button"
      class="bg-primary focus-visible:outline-primary mt-1 rounded-lg px-3 py-2 font-medium text-white disabled:opacity-50"
      disabled={!chosen.length}
      onclick={() => onChoose([...chosen])}
    >
      {m.venue_use_areas({ count: chosen.length })}
    </button>
  </fieldset>
</div>
