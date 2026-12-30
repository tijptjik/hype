<script lang="ts">
// SVELTE
import { onDestroy } from 'svelte'
// I18N
import { m } from '#lib/i18n.js'
// API
import {
  searchCatalogueLogos,
  importCatalogueLogo,
} from '#lib/api/identityCatalogue.remote.js'
let {
  name,
  organisationId,
  disabled = false,
  onSelect,
}: {
  name: string
  organisationId?: string | null
  disabled?: boolean
  onSelect: (path: string, domain: string) => void
} = $props()
let busy = $state(false)
let failed = $state(false)
let matches = $state<{ name: string; domain: string; preview: string }[]>()
let generation = 0
$effect.pre(() => {
  name
  organisationId
  generation++
  matches = undefined
  failed = false
  busy = false
})
onDestroy(() => generation++)
/** Ignore delayed provider responses after a name change or dialog close. */
async function search(domain?: string): Promise<void> {
  if (disabled || busy || name.trim().length < 2) return
  const request = ++generation
  busy = true
  failed = false
  const scope = organisationId ?? undefined
  try {
    if (domain) {
      const result = await importCatalogueLogo({ domain, organisationId: scope })
      if (generation === request && !disabled) {
        onSelect(result.logo, domain)
        matches = undefined
      }
    } else {
      const result = await searchCatalogueLogos({
        name: name.trim(),
        organisationId: scope,
      })
      if (request === generation) {
        matches = result.matches ?? undefined
        failed = !result.matches
      }
    }
  } catch {
    if (request === generation) failed = true
  } finally {
    if (request === generation) busy = false
  }
}
</script>
<div class="min-w-0 space-y-2 text-sm" aria-busy={busy}>
  <button
    class="border-border hover:bg-muted rounded-md border px-3 py-2 disabled:opacity-50"
    type="button"
    disabled={busy || disabled || name.trim().length < 2}
    onclick={() => search()}
  >
    {m.logo_dev_search()}
  </button>
  {#if busy}
    <div
      class="bg-muted h-12 animate-pulse rounded-md motion-reduce:animate-none"
    ></div>
  {:else if failed}
    <p role="status">{m.logo_dev_unavailable()}</p>
  {:else if matches}
    {#each matches as item (item.domain)}
      <button
        type="button"
        {disabled}
        class="hover:bg-muted flex w-full items-center gap-2 rounded-md p-1 text-left"
        onclick={() => search(item.domain)}
      >
        <img
          src={item.preview}
          alt=""
          referrerpolicy="no-referrer"
          class="size-10 rounded bg-white object-contain"
          onerror={() => (matches = matches?.filter(row => row.domain !== item.domain))}
        >
        <span class="min-w-0 break-words"
          >{item.name}<small class="text-muted-foreground block"
            >{item.domain}</small
          ></span
        >
      </button>
    {:else}
      <p role="status">{m.logo_dev_empty()}</p>
    {/each}
    <a
      href="https://logo.dev"
      target="_blank"
      rel="noreferrer"
      class="text-muted-foreground text-xs underline"
      >Logos provided by Logo.dev</a
    >
  {/if}
</div>
