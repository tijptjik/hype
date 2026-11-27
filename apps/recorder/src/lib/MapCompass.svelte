<script lang="ts">
// I18N
import { t } from './i18n'

let { heading }: { heading: number } = $props()
</script>

<div
  role="img"
  aria-label={t('model_heading', { degrees: heading })}
  class="bg-panel text-ink border-line pointer-events-none absolute top-2 left-2 flex items-center gap-1 rounded-full border px-2 py-1 text-xs font-semibold tabular-nums shadow-md"
>
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    class="size-6"
    style:transform={`rotate(${-heading}deg)`}
  >
    <path
      d="M12 2 17 13 12 11 7 13Z"
      fill="var(--theme-primary)"
      stroke="currentColor"
      stroke-width="1"
    />
    <path d="m12 22 5-9-5 2-5-2z" fill="currentColor" opacity=".5" />
  </svg>
  {['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(heading / 45) % 8]}
  {heading}°
</div>
