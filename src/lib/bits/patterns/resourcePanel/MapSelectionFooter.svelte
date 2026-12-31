<script lang="ts">
// SVELTE
import { onDestroy } from 'svelte'
// ICONS
import ShareIcon from 'virtual:icons/proicons/share'
// I18N
import { m } from '#lib/i18n.js'
// SHARING
import { isMobile } from '#lib/constants.js'
import { mapSelectionLink, shareMapSelection } from '#lib/sharing/mapSelection.js'
// TYPES
import type { Prisms } from '#lib/types.js'
import type { ResourcePanelSection } from './resourcePanel.types.js'

let { sections, prisms }: { sections: ResourcePanelSection[]; prisms: Prisms } =
  $props()
const count = $derived(prisms.layer.length)
const label = $derived(
  count === 0
    ? m.maps__share_empty()
    : count === 1
      ? m.maps__share_one()
      : m.maps__share_many({ n: count }),
)
// Selected pins remain available outside the current search and page. Never share a partial selection.
const selected = $derived(
  sections.flatMap(section => section.rows.filter(row => row.selected)),
)
const available = $derived(
  count > 0 &&
    selected.length === prisms.organisation.length + prisms.project.length + count &&
    selected.every(row => row.published),
)
const signature = $derived(JSON.stringify(prisms))
let sharedSelection = $state('')
let busy = $state(false)
let status = $state('')
let manual = $state('')
let timer: ReturnType<typeof setTimeout> | undefined
onDestroy(() => clearTimeout(timer))

/** Shares directly within the user gesture, retaining a selectable link if copying fails. */
async function share(): Promise<void> {
  const url = mapSelectionLink(window.location.origin, prisms)
  if (!available || !url || busy) return
  sharedSelection = signature
  busy = true
  clearTimeout(timer)
  status = ''
  manual = ''
  try {
    const result = await shareMapSelection(url, isMobile(), navigator)
    if (result === 'manual') manual = url
    if (result === 'copied') status = m.maps__copied()
    if (result === 'shared') status = m.maps__shared()
    if (status)
      timer = setTimeout(() => {
        status = ''
      }, 2500)
  } finally {
    busy = false
  }
}
</script>

<div
  class="space-y-2 px-5 pt-4 {import.meta.env.HYPE_DEV_PERSONA
    ? 'pb-10'
    : 'pb-[max(1rem,env(safe-area-inset-bottom))]'}"
  data-map-selection
>
  <button
    type="button"
    class="focus-visible:outline-focus flex min-h-12 w-full items-center justify-center gap-2.5 rounded-full bg-[color-mix(in_srgb,var(--color-primary)_78%,black)] px-4 text-base font-semibold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 enabled:hover:bg-[color-mix(in_srgb,var(--color-primary)_70%,black)] disabled:opacity-50"
    disabled={!available || busy}
    onclick={share}
  >
    <ShareIcon aria-hidden="true" class="size-5" />
    <span aria-live="polite"
      >{sharedSelection === signature && status ? status : label}</span
    >
  </button>
  {#if manual && sharedSelection === signature}
    <label class="block text-xs"
      >{m.maps__manual()}
      <input
        readonly
        value={manual}
        onfocus={event => event.currentTarget.select()}
        class="border-border mt-1 w-full rounded-md border p-2"
      >
    </label>
  {/if}
</div>
