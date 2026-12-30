// VALIDATION
import { LinkUrl } from '../properties/value'

/** Identify a service from a validated URL, without trusting arbitrary host suffixes.
 * @param value Absolute pasted URL
 * @returns Recognised network or generic website
 */
export function network(value: string) {
  const safe = LinkUrl.safeParse(value)
  if (!safe.success) return 'website'
  const url = new URL(safe.data)
  const host = url.hostname.replace(/^www\./, '')
  if (url.port) return 'website'
  if (host === 'bsky.app' && /^\/profile\/[^/]+/.test(url.pathname)) return 'bluesky'
  if (
    [
      'mastodon.social',
      'mastodon.online',
      'fosstodon.org',
      'hachyderm.io',
      'mstdn.social',
      'mas.to',
      'infosec.exchange',
    ].includes(host) &&
    /^\/@[\w.-]+/.test(url.pathname)
  )
    return 'mastodon'
  if (host === 'instagram.com') return 'instagram'
  if (host === 'linkedin.com' || /^[a-z]{2}\.linkedin\.com$/.test(host))
    return 'linkedin'
  if (host === 'facebook.com' || host === 'm.facebook.com') return 'facebook'
  if (host === 'youtube.com' || host === 'youtu.be') return 'youtube'
  if (host === 'github.com') return 'github'
  if (host === 'threads.net' || host === 'threads.com') return 'threads'
  if (host === 'x.com' || host === 'twitter.com') return 'x'
  return 'website'
}
