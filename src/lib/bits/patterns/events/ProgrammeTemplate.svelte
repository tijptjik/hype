<script lang="ts">
// API
import {
  programmeTemplate,
  saveProgrammeTemplate,
} from '#lib/api/programmeTemplate.remote.js'
let { id }: { id: string } = $props()
const meta = { isAdminRequest: true } as const
const query = $derived(programmeTemplate({ id, meta }))
let selected = $state<'general' | 'books'>()
let busy = $state(false)
let notice = $state('')
/** Save only against the revision shown to the manager. */
async function save(): Promise<void> {
  if (!query.current || !selected || busy) return
  busy = true
  try {
    await saveProgrammeTemplate({
      id,
      meta,
      revisionId: query.current.revisionId,
      choice: selected,
    })
    await query.refresh()
    selected = undefined
    notice = 'Template saved'
  } catch {
    notice = 'Unable to save the template. Reload and check permissions.'
  } finally {
    busy = false
  }
}
</script>
{#if query.loading}
  <div class="skeleton h-12 w-full"></div>
{:else if query.current}
  <fieldset disabled={busy} class="flex flex-wrap items-end gap-3">
    <label class="grid gap-1"
      >Microsite template
      <select
        class="bg-panel border-border rounded-md border p-2"
        value={selected ?? query.current.choice}
        onchange={event => {
          selected = event.currentTarget.value === 'books' ? 'books' : 'general'
          notice = ''
        }}
      >
        <option value="general">General</option>
        <option value="books">Books</option>
      </select></label
    >
    <button
      type="button"
      class="bg-foreground text-panel rounded-md px-4 py-2"
      disabled={!selected || selected === query.current.choice}
      onclick={save}
    >
      Save template
    </button>
    <output>{notice}</output>
  </fieldset>
{/if}
