<script lang="ts">
// TYPES
import type { PhysicalBuildingMember } from '#lib/locations/physicalBuilding.js'
import type { Coverage } from '#lib/locations/buildingPlacement.js'
let {
  members,
  value = $bindable(),
  disabled = false,
}: {
  members: PhysicalBuildingMember[]
  value: Coverage
  disabled?: boolean
} = $props()
</script>
<fieldset class="grid gap-1 text-sm" {disabled}>
  <legend class="mb-1 font-medium">Applies to</legend>
  <label class="flex items-center gap-2"
    ><input
      type="checkbox"
      checked={value.whole}
      onchange={e => (value = { whole: e.currentTarget.checked, members: [] })}
    >Whole building</label
  >
  {#each members as member}
    {@const id = member.childLocationId}
    {#if id}
      <label class="flex items-center gap-2"
        ><input
          type="checkbox"
          checked={value.members.includes(id)}
          onchange={e =>
            (value = {
              whole: false,
              members: e.currentTarget.checked
                ? [...value.members, id]
                : value.members.filter(item => item !== id),
            })}
        >
        {member.names?.en ||
          Object.values(member.names ?? {})[0] ||
          member.source.id}</label
      >
    {/if}
  {/each}
  {#each value.members.filter(
    id => !members.some(member => member.childLocationId === id),
  ) as previous}
    <label class="flex items-center gap-2"
      ><input
        type="checkbox"
        checked
        onchange={() =>
          (value = {
            whole: false,
            members: value.members.filter(id => id !== previous),
          })}
      >Former constituent · {previous}</label
    >
  {/each}
  {#if !value.whole && !value.members.length}
    <span class="text-muted-foreground text-xs">Unassigned</span>
  {/if}
</fieldset>
