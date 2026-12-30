<script lang="ts">
// API
import { eventHistory } from '#lib/api/event.remote.js'
// REVISIONS
import { diffRevisionValues } from '#lib/revisions/diff.js'
let {
  projectId,
  kind,
  resourceId,
  head,
}: {
  projectId: string
  kind: 'event' | 'attendance' | 'policy' | 'schedule'
  resourceId: string
  head: string
} = $props()
let offset = $state(0)
const history = $derived(eventHistory({ projectId, kind, resourceId, offset, head }))
</script>
{#if history.error}
  <p role="alert">History is unavailable.</p>
{:else if !history.current}
  <div aria-busy="true" class="bg-raised h-16 animate-pulse rounded-md"></div>
{:else}
  {#each history.current as revision (revision.id)}
    <details class="min-w-0 break-words">
      <summary>{revision.createdAt} · {revision.actorId} · {revision.reason}</summary>
      {#each diffRevisionValues(
        { present: true, value: JSON.parse(revision.before ?? '{}') },
        { present: true, value: JSON.parse(revision.content) },
      ) as change}
        <div class="border-border grid gap-1 border-b py-2 text-sm">
          <strong>{change.path.join('.')}</strong>
          {#if change.before.present}
            <del>{JSON.stringify(change.before.value)}</del>
          {/if}
          {#if change.after.present}
            <ins>{JSON.stringify(change.after.value)}</ins>
          {/if}
        </div>
      {:else}
        <p>Saved without content changes</p>
      {/each}
    </details>
  {/each}
  <div class="flex gap-4">
    {#if offset > 0}
      <button
        type="button"
        onclick={() => {
          offset -= 50
        }}
      >
        Newer revisions
      </button>
    {/if}
    {#if history.current.length === 50}
      <button
        type="button"
        onclick={() => {
          offset += 50
        }}
      >
        Older revisions
      </button>
    {/if}
  </div>
{/if}
