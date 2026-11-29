<script lang="ts">
import { fade } from 'svelte/transition'
import { t } from './i18n'

let {
  visible,
  onclick,
  disabled = false,
}: {
  visible: boolean
  onclick: () => void
  disabled?: boolean
} = $props()
</script>

{#if visible}
  <button
    type="button"
    class="bg-panel text-ink border-line absolute top-2 right-2 flex size-[2.125rem] items-center justify-center rounded-full border p-1 shadow-md"
    aria-label={t('stack_reset')}
    title={t('stack_reset')}
    {disabled}
    {onclick}
    transition:fade={{ duration: 180 }}
  >
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      class="size-5"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d="M3 10a9 9 0 1 1 2.6 8.4M3 4v6h6" />
    </svg>
  </button>
{/if}
