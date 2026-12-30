<script lang="ts">
// ICONS
import LanguagesIcon from 'virtual:icons/lucide/languages'
// I18N
import { m } from '#lib/i18n.js'

let { expanded = $bindable(false) }: { expanded: boolean } = $props()
</script>

<button
  type="button"
  aria-label={m.locale_controls_multilingual()}
  title={m.locale_controls_multilingual()}
  aria-expanded={expanded}
  class="text-muted-foreground hover:bg-primary/10 hover:text-primary focus-visible:outline-primary aria-expanded:bg-primary/10 aria-expanded:text-primary inline-flex h-9 shrink-0 items-center gap-2 rounded-md px-2 text-xs font-medium focus-visible:outline-2"
  onclick={() => (expanded = !expanded)}
>
  <LanguagesIcon class="size-4" aria-hidden="true" />
  <span class="hidden @min-[520px]:inline">{m.locale_controls_multilingual()}</span>
</button>
