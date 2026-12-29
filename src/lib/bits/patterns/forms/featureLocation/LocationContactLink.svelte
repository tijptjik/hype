<script lang="ts">
// SVELTE
import { tick } from 'svelte'
// ICONS
import ExternalLink from 'virtual:icons/lucide/external-link'
import SocialLinkIcon from './SocialLinkIcon.svelte'
// I18N
import { m } from '#lib/i18n.js'
// DOMAIN
import { socialHost } from '#lib/locations/socialLinks.js'
import { ContactUrlSchema } from '#lib/locations/sharedCorrection.js'

let {
  value,
  label,
  isEditing,
  onChange,
}: {
  value: string
  label: string
  isEditing: boolean
  onChange: (value: string) => void
} = $props()
let editing = $state(false)
let input = $state<HTMLInputElement>()
const valid = $derived(ContactUrlSchema.safeParse(value).success)
const host = $derived(socialHost(value))
const platforms: Record<string, string> = {
  'facebook.com': 'Facebook',
  'instagram.com': 'Instagram',
  'linkedin.com': 'LinkedIn',
  'youtube.com': 'YouTube',
  'youtu.be': 'YouTube',
  'tiktok.com': 'TikTok',
  'x.com': 'X',
  'twitter.com': 'X',
  'whatsapp.com': 'WhatsApp',
  'wa.me': 'WhatsApp',
  't.me': 'Telegram',
  'telegram.org': 'Telegram',
}
// Query only a settled, public profile path. Never send query parameters, fragments or credentials.
const account = $derived.by(() => {
  if (!valid || editing || !['facebook.com', 'm.facebook.com'].includes(host))
    return null
  const url = URL.parse(value)
  return url?.pathname.match(/^\/([a-z0-9][a-z0-9._-]{0,99})\/?$/i)?.[1] ?? null
})
let preview = $state<{ account: string; title: string } | null>(null)
$effect(() => {
  const key = account
  if (!key || preview?.account === key) return
  let active = true
  const timer = setTimeout(async () => {
    try {
      const { getFacebookTitle } = await import('#lib/api/locationContact.remote.js')
      const title = await getFacebookTitle({
        account: key,
        meta: { isAdminRequest: true },
      })
      if (active) preview = { account: key, title: title ?? '' }
    } catch {
      // Keep the platform label when a public preview is unavailable.
      if (active) preview = { account: key, title: '' }
    }
  }, 400)
  return () => {
    active = false
    clearTimeout(timer)
  }
})
const name = $derived(
  preview && preview.account === account && preview.title
    ? preview.title
    : (Object.entries(platforms).find(
        ([domain]) => host === domain || host.endsWith('.' + domain),
      )?.[1] ??
        (host || value)),
)
/** Edit only on demand, retaining the full URL for navigation and submission. */
async function edit(): Promise<void> {
  editing = true
  await tick()
  input?.focus()
}
</script>
<SocialLinkIcon {value} editing={editing || !valid} />
{#if !isEditing}
  {#if valid}
    <a
      class="hover:text-primary focus-visible:outline-primary min-w-0 rounded break-words no-underline focus-visible:outline-2"
      href={value}
      target="_blank"
      rel="noopener noreferrer"
      >{name}</a
    >
  {:else}
    <span class="min-w-0 break-words">{value}</span>
  {/if}
{:else if editing || !valid}
  <input
    bind:this={input}
    aria-label={label}
    type="url"
    {value}
    readonly={!isEditing}
    class="border-border min-w-0 flex-1 rounded-md border bg-transparent px-3 py-2"
    onfocus={() => (editing = true)}
    onblur={() => (editing = false)}
    oninput={event => onChange(event.currentTarget.value)}
    onkeydown={event => {
      if (event.key === 'Enter') {
        event.preventDefault()
        event.currentTarget.blur()
      }
    }}
  >
{:else}
  <button
    class="hover:bg-muted min-h-10 min-w-0 flex-1 rounded-md px-2 text-left break-words"
    type="button"
    title={value}
    disabled={!isEditing}
    onclick={edit}
  >
    {name}
  </button>
{/if}
{#if isEditing && valid}
  <a
    class="hover:text-primary p-2"
    href={value}
    target="_blank"
    rel="noopener noreferrer"
    aria-label={m.location_contact_open() + ' · ' + name}
  >
    <ExternalLink class="size-4" />
  </a>
{/if}
