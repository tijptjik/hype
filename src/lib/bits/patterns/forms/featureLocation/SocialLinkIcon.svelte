<script lang="ts">
// ICONS
import Facebook from 'virtual:icons/simple-icons/facebook'
import Instagram from 'virtual:icons/simple-icons/instagram'
import YouTube from 'virtual:icons/simple-icons/youtube'
import TikTok from 'virtual:icons/simple-icons/tiktok'
import LinkedIn from 'virtual:icons/simple-icons/linkedin'
import X from 'virtual:icons/simple-icons/x'
import WhatsApp from 'virtual:icons/simple-icons/whatsapp'
import Telegram from 'virtual:icons/simple-icons/telegram'
import Link from 'virtual:icons/lucide/link'
// DOMAIN
import { socialHost } from '#lib/locations/socialLinks.js'

let { value, editing }: { value: string; editing: boolean } = $props()
const platforms = {
  'facebook.com': Facebook,
  'instagram.com': Instagram,
  'youtube.com': YouTube,
  'youtu.be': YouTube,
  'tiktok.com': TikTok,
  'linkedin.com': LinkedIn,
  'x.com': X,
  'twitter.com': X,
  'whatsapp.com': WhatsApp,
  'wa.me': WhatsApp,
  't.me': Telegram,
  'telegram.org': Telegram,
}
const host = $derived(socialHost(value))
const Icon = $derived(
  Object.entries(platforms).find(
    ([domain]) => host === domain || host.endsWith('.' + domain),
  )?.[1],
)
let failed = $state('')
// Load only committed public hostnames through a fixed image provider. Never request the supplied URL.
</script>
<span
  class="flex size-5 shrink-0 items-center justify-center"
  title={host}
  aria-hidden="true"
>
  {#if Icon}
    <Icon class="size-4" />
  {:else if !editing && host && host !== failed}
    <img
      src={'https://www.google.com/s2/favicons?sz=32&domain=' +
        encodeURIComponent(host)}
      referrerpolicy="no-referrer"
      loading="lazy"
      width="16"
      height="16"
      alt=""
      onerror={() => (failed = host)}
    >
  {:else}
    <Link class="size-4" />
  {/if}
</span>
