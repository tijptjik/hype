<script lang="ts">
// ARTWORK
import artwork from './assets/recorder-wordmark.svg'
// I18N
import { t } from './i18n'

let { class: className }: { class: string } = $props()
</script>

<span
  role="img"
  aria-label={t('recorder')}
  class={['block aspect-[326/50] bg-current', className]}
  style:mask={`url("${artwork}") center / contain no-repeat`}
></span>
