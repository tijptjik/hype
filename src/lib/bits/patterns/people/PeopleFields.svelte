<script lang="ts">
// API
import {
  peopleProjects,
  peopleFields,
  createPeopleField,
  selectPeopleField,
} from '#lib/api/people.remote.js'
let { projectId, layerId = '' }: { projectId: string; layerId?: string } = $props()
const meta = { isAdminRequest: true } as const
const projects = $derived(peopleProjects({ meta }))
const fields = $derived(
  projects.current?.some(p => p.id === projectId)
    ? peopleFields({ projectId, layerId, meta })
    : null,
)
let role = $state(''),
  label = $state(''),
  multiple = $state(false),
  notice = $state(''),
  busy = $state(false)
async function save(key?: string, enabled = false): Promise<void> {
  busy = true
  try {
    if (key) await selectPeopleField({ projectId, layerId, role: key, enabled, meta })
    else {
      await createPeopleField({ projectId, role, label, multiple, meta })
      role = ''
      label = ''
      multiple = false
    }
    await fields?.refresh()
    notice = 'People fields saved'
  } catch {
    notice = 'Check the role key and reload if the field already exists.'
  } finally {
    busy = false
  }
}
</script>
{#if fields?.current}
  <section class="grid shrink-0 gap-3 border-b p-6" aria-label="People fields">
    <h2 class="text-lg font-semibold">People</h2>
    <p>
      Changes here save separately.
      {layerId
        ? 'Unchecking a role keeps its assignments.'
        : 'Keys and cardinality are permanent.'}
    </p>
    {#each fields.current as item (item.role)}
      {@const description = `${item.label} · ${item.role} · ${item.multiple ? 'Multiple' : 'Single'}`}
      {#if layerId}
        <label class="flex items-center gap-2">
          <input
            type="checkbox"
            disabled={busy}
            checked={!!item.enabled}
            onchange={e => save(item.role, e.currentTarget.checked)}
          >
          {description}
        </label>
      {:else}
        <div>{description}</div>
      {/if}
    {/each}
    {#if !layerId}
      <div class="flex flex-wrap items-center gap-3">
        <input
          class="rounded border p-2"
          aria-label="Role key"
          placeholder="Role key, e.g. curator"
          bind:value={role}
        >
        <input
          class="rounded border p-2"
          aria-label="Role label"
          placeholder="Label"
          bind:value={label}
        >
        <label><input type="checkbox" bind:checked={multiple}> Multiple people</label>
        <button
          type="button"
          class="rounded border p-2"
          disabled={busy || !label.trim() || !/^[a-z][a-z0-9_]{0,47}$/.test(role)}
          onclick={() => save()}
        >
          Add role
        </button>
      </div>
    {/if}
    <output>{notice}</output>
  </section>
{:else if projects.loading || fields?.loading}
  <div class="bg-muted h-32 animate-pulse"></div>
{/if}
