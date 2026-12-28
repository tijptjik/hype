<script lang="ts">
import type { Snippet } from 'svelte'
// TYPES
import type { PhysicalBuildingMember } from '#lib/locations/physicalBuilding.js'
let {
  members,
  membershipEditor,
  value = $bindable(''),
  disabled = false,
}: {
  membershipEditor?: Snippet
  members: PhysicalBuildingMember[]
  value?: string
  disabled?: boolean
} = $props()
let dialog = $state<HTMLDialogElement>()
let managing = $state(false)
</script>
<label class="grid min-w-0 gap-1 text-sm font-medium">
  Building
  <select class="bg-panel w-full rounded border p-2" bind:value {disabled}>
    <option value="">Whole building</option>
    {#each members as member}
      {#if member.childLocationId}
        <option value={member.childLocationId}>
          {member.names?.en ||
            Object.values(member.names ?? {})[0] ||
            member.source.id}{member.outlineRole ? ' · ' + member.outlineRole : ''}
        </option>
      {/if}
    {/each}
  </select>
</label>
{#if membershipEditor}
  <button
    type="button"
    class="text-primary text-left text-xs underline"
    onclick={() => {
      managing = true
      dialog?.showModal()
    }}
  >
    Edit building relationships
  </button>
  <dialog
    bind:this={dialog}
    onclose={() => (managing = false)}
    aria-label="Building relationships"
    class="bg-panel text-foreground m-auto max-h-[85dvh] w-[min(48rem,95vw)] overflow-auto rounded-lg border p-4 backdrop:bg-black/50"
  >
    <form method="dialog" class="sticky top-0 z-10 flex justify-end">
      <button type="submit" class="bg-panel rounded border px-3 py-1">Close</button>
    </form>
    {#if managing}
      {@render membershipEditor()}
    {/if}
  </dialog>
{/if}
