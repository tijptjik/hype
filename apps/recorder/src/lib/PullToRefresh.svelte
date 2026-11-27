<script lang="ts">
// SVELTE
import { onMount } from 'svelte'
// I18N
import { t } from './i18n'

let { disabled, onrefresh }: { disabled: boolean; onrefresh: () => Promise<void> } =
  $props()
let indicator: HTMLDivElement
let distance = $state(0)
let refreshing = $state(false)
const threshold = 76
const progress = $derived(Math.min(1, distance / threshold))

async function refresh(): Promise<void> {
  if (disabled || refreshing) return
  refreshing = true
  try {
    await onrefresh()
  } finally {
    refreshing = false
  }
}

onMount(() => {
  const main = indicator.closest('main')!
  let start: Touch | undefined
  function reset(): void {
    start = undefined
    distance = 0
  }
  function begin(event: TouchEvent): void {
    reset()
    if (
      disabled ||
      refreshing ||
      window.scrollY > 0 ||
      event.touches.length !== 1 ||
      !(event.target instanceof Element) ||
      event.target.closest(
        'dialog, footer, input, textarea, select, [contenteditable="true"]',
      ) ||
      document.querySelector('dialog[open]')
    )
      return
    start = event.touches[0]
  }
  function move(event: TouchEvent): void {
    if (!start) return
    const touch = event.touches[0]
    if (
      disabled ||
      event.touches.length !== 1 ||
      touch.identifier !== start.identifier ||
      window.scrollY > 0 ||
      !event.cancelable ||
      document.querySelector('dialog[open]')
    ) {
      reset()
      return
    }
    const dy = touch.clientY - start.clientY
    if (!distance) {
      const dx = Math.abs(touch.clientX - start.clientX)
      if (Math.max(dx, Math.abs(dy)) < 5) return
      if (dy <= dx) {
        reset()
        return
      }
    }
    // Claim only a downward drag that began at the top of this index.
    event.preventDefault()
    distance = Math.max(0, dy)
  }
  function end(): void {
    const armed = distance >= threshold
    reset()
    if (armed) void refresh()
  }
  const events = new AbortController()
  const { signal } = events
  main.addEventListener('touchstart', begin, { passive: true, signal })
  main.addEventListener('touchmove', move, { passive: false, signal })
  main.addEventListener('touchend', end, { signal })
  main.addEventListener('touchcancel', reset, { signal })
  return () => events.abort()
})
</script>

<div
  bind:this={indicator}
  data-pull-refresh
  class="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-30 flex justify-center"
>
  <button
    type="button"
    class="bg-panel text-ink sr-only focus:pointer-events-auto focus:not-sr-only focus:rounded-full focus:px-4 focus:py-2"
    disabled={disabled || refreshing}
    onclick={refresh}
  >
    {t('refresh_list')}
  </button>
  {#if distance > 0 || refreshing}
    <div
      role="status"
      aria-label={t(
        refreshing
          ? 'refreshing_list'
          : progress === 1
            ? 'release_to_refresh'
            : 'pull_to_refresh',
      )}
      class="border-line bg-panel text-accent grid size-10 place-items-center rounded-full border shadow-md"
      style:opacity={refreshing ? 1 : 0.45 + progress * 0.55}
      style:transform={`translateY(${refreshing ? 24 : 24 * progress}px)`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        class={['size-5', refreshing && 'animate-spin motion-reduce:animate-none']}
        style:transform={refreshing ? undefined : `rotate(${(progress - 1) * 150}deg)`}
      >
        <path d="M20 10a8 8 0 1 0-1.5 7M20 4v6h-6" />
      </svg>
    </div>
  {/if}
</div>

<style>
:global(html:has([data-pull-refresh])) {
  overscroll-behavior-y: none;
}
</style>
