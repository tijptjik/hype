<script module lang="ts">
// API
import { getLinkTitle } from '#lib/api/link.remote.js'
// DOMAIN
import { network } from '#lib/people/links.js'
import { LinkUrl } from '#lib/properties/value.js'

const names = {
  bluesky: 'Bluesky',
  mastodon: 'Mastodon',
  instagram: 'Instagram',
  linkedin: 'LinkedIn',
  facebook: 'Facebook',
  youtube: 'YouTube',
  github: 'GitHub',
  threads: 'Threads',
  x: 'X',
}
const cache = new Map<string, { expires: number; result: Promise<string> }>()
function lookupSite(origin: string): Promise<string> {
  const cached = cache.get(origin)
  if (cached && cached.expires > Date.now()) return cached.result
  if (cache.size >= 128) cache.delete(cache.keys().next().value!)
  const result = Promise.resolve()
    .then(() =>
      getLinkTitle({ url: origin, siteOnly: true, meta: { isAdminRequest: true } }),
    )
    .then(value => value?.title ?? '')
    .catch(() => '')
  const entry = { expires: Date.now() + 900000, result }
  cache.set(origin, entry)
  void result.then(name => {
    if (!name) entry.expires = Date.now() + 60000
  })
  return result
}
</script>
<script lang="ts">
let { url, lookup = true }: { url: string; lookup?: boolean } = $props()
const kind = $derived(network(url))
const destination = $derived(LinkUrl.safeParse(url).success ? new URL(url) : null)
const origin = $derived(destination?.origin)
let resolved = $state<{ origin: string; name: string }>()
$effect(() => {
  const site = origin
  if (
    !lookup ||
    !site ||
    kind !== 'website' ||
    destination?.port ||
    /\.(?:example|invalid|test|local|internal)$/.test(destination?.hostname ?? '')
  )
    return
  let active = true
  const timer = setTimeout(() => {
    void lookupSite(site).then(name => {
      if (active) resolved = { origin: site, name }
    })
  }, 200)
  return () => {
    active = false
    clearTimeout(timer)
  }
})
</script>
<bdi
  >{kind !== 'website'
    ? names[kind]
    : (resolved?.origin === origin && resolved?.name) ||
      destination?.hostname.replace(/^www\./, '') ||
      'Website'}</bdi
>
