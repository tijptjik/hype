<script lang="ts">
// DOMAIN
import { formatFloor } from '#lib/addresses/address3d.js'

import { recordedBuildingName } from '#lib/locations/kinds.i18n.js'

let {
  areas,
  initial = [],
  onChoose,
}: {
  areas: import('#lib/locations/venueLevel.js').AreaTarget[]
  initial?: string[]
  onChoose: (ids: string[]) => void
} = $props()
let chosen = $state<string[]>([])
$effect(() => {
  chosen = [...initial]
})
</script>
<fieldset
  data-venue-targets
  class="border-border ml-12 grid gap-2 border-l pl-4 text-sm"
>
  <legend class="text-muted-foreground mb-1">Venue areas</legend>
  <button
    type="button"
    class="text-primary w-fit rounded-md px-2 py-1 font-medium"
    onclick={() => onChoose([])}
  >
    Whole venue
  </button>
  {#each areas as area (area.id)}
    <label class="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1">
      <input type="checkbox" value={area.id} bind:group={chosen}>
      <span class="min-w-0 break-words whitespace-normal"
        >{recordedBuildingName(area.names)}{area.level
          ? ' · ' + formatFloor(area.level, 'en')
          : ''}</span
      >
    </label>
  {/each}
  <button
    type="button"
    class="bg-primary w-fit rounded-md px-3 py-2 font-medium text-white disabled:opacity-50"
    disabled={!chosen.length}
    onclick={() => onChoose([...chosen])}
  >
    Use selected areas ({chosen.length})
  </button>
</fieldset>
