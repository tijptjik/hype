<script lang="ts">
// I18N
import { t } from './i18n'
let {
  locator,
  onglobal,
  onlocator,
}: {
  locator: boolean
  onglobal?: () => void
  onlocator: () => void
} = $props()
</script>
<div class="flex shrink-0 items-center">
  {#if onglobal}
    <button
      type="button"
      aria-label={t('global_map')}
      title={t('global_map')}
      onclick={onglobal}
      class="text-accent grid size-11 place-items-center"
    >
      <svg
        aria-hidden="true"
        class="size-5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.7"
      >
        <path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16" />
      </svg>
    </button>
  {/if}
  {#if locator}
    <button
      type="button"
      aria-label={t('record_locator')}
      title={t('record_locator')}
      onclick={onlocator}
      class="text-accent grid size-11 place-items-center"
    >
      <svg
        aria-hidden="true"
        class="size-5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.7"
      >
        <path
          d="M4 8V4h4m8 0h4v4m0 8v4h-4M8 20H4v-4M16 10c0 3-4 7-4 7s-4-4-4-7a4 4 0 1 1 8 0Z"
        />
        <circle cx="12" cy="10" r="1" />
      </svg>
    </button>
  {/if}
</div>
