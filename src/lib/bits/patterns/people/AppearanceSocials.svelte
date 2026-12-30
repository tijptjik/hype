<script lang="ts">
// SVELTE
import { tick } from 'svelte'
// I18N
import { m } from '#lib/i18n.js'
// ICONS
import Website from 'virtual:icons/lucide/globe'
import Plus from 'virtual:icons/proicons/add'
import Remove from 'virtual:icons/lucide/x'
import Instagram from 'virtual:icons/simple-icons/instagram'
import Facebook from 'virtual:icons/simple-icons/facebook'
import LinkedIn from 'virtual:icons/simple-icons/linkedin'
import Mastodon from 'virtual:icons/simple-icons/mastodon'
import Bluesky from 'virtual:icons/simple-icons/bluesky'
import Youtube from 'virtual:icons/simple-icons/youtube'
import Github from 'virtual:icons/simple-icons/github'
import Threads from 'virtual:icons/simple-icons/threads'
import X from 'virtual:icons/simple-icons/x'
// BITS
import SiteName from './SiteName.svelte'
import ProviderOriginalDot from '../forms/localLocationAddress/ProviderOriginalDot.svelte'
import AppearanceLabel from './AppearanceLabel.svelte'
import { fieldLabelStyles } from '#lib/bits/custom/form/fieldTypography.styles.js'
// DOMAIN
import { LinkUrl } from '#lib/properties/value.js'
import { socialKeys, type Profile, type Appearance } from '#lib/people/model.js'
import { network } from '#lib/people/links.js'
let {
  person,
  patch = $bindable(),
  shared = false,
  editing,
}: { shared?: boolean; person: Profile; patch: Appearance; editing: boolean } = $props()
const icons = {
  website: Website,
  instagram: Instagram,
  facebook: Facebook,
  linkedin: LinkedIn,
  mastodon: Mastodon,
  bluesky: Bluesky,
  youtube: Youtube,
  github: Github,
  threads: Threads,
  x: X,
}
type Key = (typeof socialKeys)[number]
const rows = $derived([
  ...socialKeys.flatMap(key => {
    const changed = patch.socials[key] !== undefined
    const url = changed ? patch.socials[key] : person.socials[key]
    return url || changed ? [{ key: key as Key | number, url: url ?? '', changed }] : []
  }),
  ...(patch.links ?? []).map((url, key) => ({
    key: key as Key | number,
    url,
    changed: true,
  })),
])
let target = $state<Key | number | 'add' | null>(null)
let input = $state<HTMLInputElement>()
let value = $state('')
let problem = $state('')
async function edit(key: typeof target, url = ''): Promise<void> {
  target = key
  value = url
  problem = ''
  await tick()
  input?.focus()
}
function reset(key: Key | number): void {
  if (typeof key === 'number') {
    patch.links?.splice(key, 1)
    if (!patch.links?.length) delete patch.links
  } else delete patch.socials[key]
  target = null
}
// Keep typed URLs in the feature draft even if the user collapses the row before pressing Enter.
function typeUrl(raw: string): void {
  value = raw
  if (target === 'add') {
    if (!raw) return
    target = patch.links?.length ?? 0
    patch.links = [...(patch.links ?? []), raw]
  } else if (typeof target === 'number' && patch.links) patch.links[target] = raw
  else if (typeof target === 'string') {
    if (raw === person.socials[target]) delete patch.socials[target]
    else patch.socials[target] = raw || null
  }
  problem = LinkUrl.safeParse(raw).success
    ? ''
    : 'Use an HTTP or HTTPS URL without credentials.'
}
function apply(raw: string): void {
  const parsed = LinkUrl.safeParse(raw)
  if (!parsed.success) {
    problem = 'Use an HTTP or HTTPS URL without credentials.'
    return
  }
  const url = parsed.data
  if (rows.some(row => row.key !== target && row.url === url)) {
    problem = 'This link is already listed.'
    return
  }
  if (typeof target === 'number' && patch.links) {
    const kind = network(url)
    const slot = socialKeys.find(
      key => key === kind && !person.socials[key] && patch.socials[key] === undefined,
    )
    if (slot) {
      patch.socials[slot] = url
      reset(target)
    } else patch.links[target] = url
  } else if (target !== null && target !== 'add' && typeof target === 'string') {
    if (url === person.socials[target]) delete patch.socials[target]
    else patch.socials[target] = url
  }
  target = null
  problem = ''
}
</script>
{#if editing || rows.length || person.links?.length}
  <div class={['grid min-w-0 gap-1', !editing && !shared && 'pl-6']}>
    <div class="flex items-center gap-2">
      <span class={fieldLabelStyles}>Links and socials</span>
      {#if editing}
        <button
          type="button"
          class="text-primary inline-flex items-center gap-1 text-xs hover:underline"
          onclick={() => edit('add')}
        >
          <Plus class="size-4" aria-hidden="true" />{m.wacky_home_sawfish_accept()}
        </button>
      {/if}
    </div>
    {#each person.links ?? [] as url}
      {@const hidden = patch.hiddenLinks?.includes(url)}
      {#if !patch.links?.includes(url)}
        <div class="group/value flex min-w-0 items-center gap-2">
          <Website class="text-muted-foreground size-4 shrink-0" />
          {#if hidden}
            <span>Website · Hidden</span>
          {:else}
            <a
              class="text-primary min-w-0 break-words underline"
              href={url}
              title={url}
              target="_blank"
              rel="noopener noreferrer"
              ><SiteName {url} /></a
            >
          {/if}
          {#if editing}
            {#if hidden}
              <AppearanceLabel
                label="Website"
                original={url}
                reset={() => {
                  patch.hiddenLinks = patch.hiddenLinks?.filter(item => item !== url)
                  if (!patch.hiddenLinks?.length) delete patch.hiddenLinks
                }}
              />
            {:else}
              <button
                type="button"
                class="ml-auto p-1"
                aria-label={'Hide ' + url}
                onclick={() =>
                  (patch.hiddenLinks = [...(patch.hiddenLinks ?? []), url])}
              >
                <Remove class="size-4" />
              </button>
            {/if}
          {:else if hidden}
            <ProviderOriginalDot shared profile field="Website" original={url} />
          {/if}
        </div>
      {/if}
    {/each}
    {#each rows as row (row.key)}
      {@const kind = network(row.url)}
      {@const Icon = icons[kind]}
      {@const label =
        row.key === 'professionalProfile'
          ? 'Professional profile'
          : row.url
            ? kind
            : String(row.key)}
      <div class="group/value flex min-w-0 items-center gap-2">
        <Icon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
        {#if editing}
          <div class="min-w-0 flex-1">
            <button
              type="button"
              class="text-primary max-w-full text-left text-sm break-words hover:underline"
              aria-label={'Edit ' + label + ' ' + row.url}
              onclick={() => edit(row.key, row.url)}
            >
              {#if row.url}
                <SiteName url={row.url} lookup={target !== row.key} />
              {:else}
                Hidden
              {/if}
            </button>
          </div>
          {#if !shared && row.changed}
            <AppearanceLabel
              {label}
              original={typeof row.key === 'string'
                ? person.socials[row.key]
                : undefined}
              reset={() => reset(row.key)}
            />
          {/if}
          {#if !LinkUrl.safeParse(row.url).success &&
            (row.url || typeof row.key === 'number')}
            <small role="alert">Invalid URL</small>
          {/if}
          {#if row.url || typeof row.key === 'number'}
            <button
              type="button"
              class="text-muted-foreground hover:text-primary grid size-7 shrink-0 place-items-center"
              aria-label={'Remove ' + row.url}
              onclick={() => {
                const key = row.key
                if (typeof key === 'string' && person.socials[key]) {
                  patch.socials[key] = null
                  target = null
                } else reset(key)
              }}
            >
              <Remove class="size-4" />
            </button>
          {/if}
        {:else}
          {#if LinkUrl.safeParse(row.url).success}
            <a
              href={row.url}
              class="text-primary min-w-0 text-sm break-words underline underline-offset-4"
              target="_blank"
              rel="noopener noreferrer"
              title={row.url}
              ><SiteName url={row.url} /></a
            >
          {:else if row.changed}
            <span>{label} · Hidden</span>
          {/if}
          {#if !shared && row.changed}
            <ProviderOriginalDot
              shared
              profile
              field={label}
              original={typeof row.key === 'string'
                ? person.socials[row.key]
                : undefined}
            />
          {/if}
        {/if}
      </div>
    {/each}
    {#if editing && target === null}
      <input
        type="url"
        class="w-full rounded-md border px-2 py-1 text-sm"
        aria-label="Paste a link"
        placeholder="Paste a URL"
        oninput={e => {
          target = 'add'
          typeUrl(e.currentTarget.value)
          void tick().then(() => input?.focus())
        }}
        onpaste={e => {
          const url = e.clipboardData?.getData('text/plain').trim()
          if (url) {
            e.preventDefault()
            target = 'add'
            typeUrl(url)
            apply(url)
          }
        }}
      >
    {:else if editing && target !== null}
      {#if shared &&
        (target === 'add' || target === 'professionalProfile') &&
        !patch.socials.professionalProfile}
        <label class="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={target === 'professionalProfile'}
            onchange={e =>
              (target = e.currentTarget.checked ? 'professionalProfile' : 'add')}
          >
          Professional profile
        </label>
      {/if}
      <input
        type="url"
        aria-label="Social URL"
        placeholder="https://"
        class="w-full min-w-0 rounded-md border px-2 py-1 text-sm"
        bind:this={input}
        {value}
        oninput={e => typeUrl(e.currentTarget.value)}
        onpaste={e => {
          const text = e.clipboardData?.getData('text/plain')?.trim()
          if (text) {
            e.preventDefault()
            typeUrl(text)
            apply(text)
          }
        }}
        onkeydown={e => {
          if (e.key === 'Enter') {
            e.preventDefault()
            apply(value)
          } else if (e.key === 'Escape') {
            e.stopPropagation()
            target = null
          }
        }}
      >
      {#if problem}
        <small role="alert">{problem}</small>
      {/if}
      <div class="flex gap-3 text-sm">
        <button type="button" class="text-primary" onclick={() => apply(value)}>
          Done
        </button><button type="button" onclick={() => (target = null)}>Close</button>
      </div>
    {/if}
  </div>
{/if}
