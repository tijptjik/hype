<script lang="ts">
// API
import { eventArtwork } from '#lib/api/event.remote.js'
let {
  projectId,
  value,
  change,
}: { projectId: string; value?: string; change: (id?: string) => void } = $props()
const gallery = $derived(eventArtwork({ projectId }))
</script>
<div class="grid gap-2">
  {#if value}
    {#key value}
      <img
        class="max-h-64 rounded-lg object-contain"
        src={`/api/images/revisions/${value}?t=c_fit,h_1024,w_1024`}
        alt="Event artwork"
      >
    {/key}
  {/if}
  {#if gallery.current}
    <label
      >Event artwork
      <select
        class="border-border bg-panel w-full rounded-md border p-2"
        value={value ?? ''}
        onchange={e => change(e.currentTarget.value || undefined)}
      >
        <option value="">No project image</option>
        {#if value && !gallery.current.some(item => item.id === value)}
          <option {value}>Current artwork</option>
        {/if}
        {#each gallery.current as item (item.id)}
          <option value={item.id}>{item.title} · {item.id.slice(0, 8)}</option>
        {/each}
      </select>
    </label>
  {:else if gallery.error}
    <p role="alert">Project images unavailable.</p>
  {:else}
    <div class="skeleton h-12"></div>
  {/if}
</div>
