<script lang="ts">
// COMPONENTS
import BuildingIllustration from './BuildingIllustration.svelte'
// I18N
import { t } from './i18n'
</script>

<div
  role="status"
  aria-label={t('loading_building_model')}
  class="bg-panel absolute inset-0 grid place-items-center"
>
  <BuildingIllustration animated />
</div>
