<script lang="ts">
// I18N
import { t } from './i18n'
// COMPONENTS
import OptionIcon from './OptionIcon.svelte'
import { selectorIcons } from './selectorIcons'
// TYPES
import type { SpatialRealm } from '../../../../src/lib/fieldResearch/recorder'
let {
  value,
  onchange,
  disabled = false,
}: {
  value: SpatialRealm | null
  onchange: (realm: SpatialRealm) => void
  disabled?: boolean
} = $props()
</script>

<fieldset
  class="border-line bg-panel flex self-stretch rounded-xl border p-1"
  {disabled}
>
  <legend class="sr-only">{t('spatial_realm')}</legend>
  {#each ['interior', 'exterior'] as const as realm (realm)}
    <button
      type="button"
      aria-label={t(realm)}
      title={t(realm)}
      aria-pressed={value === realm}
      class={[
        'focus-visible:outline-accent grid min-h-11 w-11 place-items-center self-stretch rounded-lg disabled:opacity-45',
        value === realm ? 'bg-accent text-on-accent' : 'text-muted',
      ]}
      onclick={() => onchange(realm)}
    >
      <OptionIcon
        path={realm === 'interior'
          ? selectorIcons.layer
          : 'm12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10'}
      />
    </button>
  {/each}
</fieldset>
