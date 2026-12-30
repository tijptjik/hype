<script lang="ts">
// ICONS
import Chevron from 'virtual:icons/lucide/chevron-down'
// DOMAIN
import { findHonorifics, selectedHonorific } from '#lib/people/honorific.js'
let {
  titles,
  locale,
  choose,
  custom,
}: {
  locale: string
  titles: Record<string, string>
  choose: (id: string) => void
  custom: (tag: string, value: string) => void
} = $props()
const id = $props.id()
let query = $state('')
let trigger: HTMLButtonElement
let panel: HTMLDivElement
let search: HTMLInputElement
let editing = $state(false)
const matches = $derived(findHonorifics(query))
const label = $derived(
  titles[locale] ||
    (locale === 'zh-hant' ? '無稱謂' : locale === 'zh-hans' ? '无称谓' : 'No title'),
)
function show(): void {
  if (panel.matches(':popover-open')) {
    panel.hidePopover()
    return
  }
  const rect = trigger.getBoundingClientRect()
  query = ''
  editing = false
  panel.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - 352)) + 'px'
  const above =
    rect.bottom + 330 > window.innerHeight && rect.top > window.innerHeight / 2
  panel.style.top = above ? 'auto' : rect.bottom + 4 + 'px'
  panel.style.bottom = above ? window.innerHeight - rect.top + 4 + 'px' : 'auto'
  panel.style.maxHeight =
    Math.max(100, (above ? rect.top : window.innerHeight - rect.bottom) - 14) + 'px'
  panel.showPopover()
  search.focus()
}
function pick(value: string): void {
  choose(value)
  panel.hidePopover()
  trigger.focus()
}
</script>
<button
  type="button"
  class="border-border/30 flex min-h-[42px] min-w-0 items-center justify-between gap-1 rounded-md border px-2 text-left text-sm break-words"
  aria-label="Title"
  aria-controls={id}
  bind:this={trigger}
  onclick={show}
>
  <span class="min-w-0">{label}</span><Chevron class="size-3 shrink-0" />
</button>
<div
  popover="auto"
  {id}
  bind:this={panel}
  class="bg-panel text-foreground m-0 w-[min(21rem,calc(100vw-1rem))] overflow-auto rounded-lg border p-2 text-sm shadow-lg"
>
  <input
    type="search"
    aria-label="Search titles"
    placeholder="Search titles · 搜尋稱謂"
    class="bg-panel sticky top-0 w-full rounded-md border px-2 py-2"
    bind:this={search}
    bind:value={query}
    onkeydown={e => {
      if (e.key === 'Enter') {
        e.preventDefault()
        if (matches.length === 1) pick(matches[0].id)
      }
    }}
  >
  <div class="flex justify-between gap-2 py-2">
    <button type="button" class="text-primary px-2" onclick={() => pick('')}>
      No title
    </button>
    <button
      type="button"
      class="text-primary px-2"
      onclick={() => (editing = !editing)}
    >
      Custom title
    </button>
  </div>
  {#if editing}
    <div class="grid gap-2 p-2">
      {#each ['en', 'zh-hant', 'zh-hans'] as lang}
        <label
          >{lang === 'en' ? 'English' : lang === 'zh-hant' ? '繁體中文' : '简体中文'}
          <input
            class="w-full rounded-md border px-2 py-1"
            value={titles[lang] ?? ''}
            oninput={e => custom(lang, e.currentTarget.value)}
            onkeydown={e => {
              if (e.key === 'Enter') {
                e.preventDefault()
                panel.hidePopover()
              }
            }}
          >
        </label>
      {/each}
      <small
        >For a combined title, use Prof {'{name}'}, JP. Leave the name out for simple
        titles.</small
      >
    </div>
  {:else}
    {#each matches as option, index (option.id)}
      {#if matches[index - 1]?.group !== option.group}
        <p class="text-muted-foreground px-2 pt-2 text-xs">{option.group}</p>
      {/if}
      <button
        type="button"
        class="hover:bg-muted flex w-full justify-between gap-3 rounded px-2 py-1.5 text-left"
        aria-pressed={selectedHonorific(titles) === option.id}
        onclick={() => pick(option.id)}
      >
        <span>{option.label}</span
        ><span>{option[locale === 'zh-hans' ? 'zh-hans' : 'zh-hant']}</span>
      </button>
    {/each}
  {/if}
</div>
