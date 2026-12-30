// SVELTEKIT
import { dev } from '$app/env'
// NODE
import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { Readable } from 'node:stream'
import { resolve4, resolve6 } from 'node:dns/promises'
import { isIP } from 'node:net'

// TABLE OF CONTENTS: destination validation; bounded retrieval; title extraction.

/** Checks whether a resolved address is eligible for public page metadata requests.
 * @param address Resolved IPv4 or IPv6 address.
 * @returns Whether the address is globally routable unicast.
 */
export function isPublicAddress(address: string): boolean {
  if (isIP(address) === 4) {
    const [a, b] = address.split('.').map(Number)
    return !(
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && [0, 88, 168].includes(b)) ||
      (a === 198 && [18, 19, 51].includes(b)) ||
      (a === 203 && b === 0)
    )
  }
  // Accept only global IPv6 unicast; exclude documentation, transition ranges
  // and mapped IPv4, including compressed forms of the 2001::/23 special block.
  if (isIP(address) !== 6 || !/^[23]/i.test(address) || /^2002:|^3fff:/i.test(address))
    return false
  if (/^2001:/i.test(address)) {
    const subnet = Number.parseInt(address.split(':')[1] || '0', 16)
    if (subnet < 0x200 || subnet === 0xdb8) return false
  }
  return true
}

/** Resolves both address families within the shared metadata deadline.
 * @param hostname Public website hostname.
 * @param signal Deadline shared with redirects and body retrieval.
 * @returns Resolved addresses; rejects when the deadline expires.
 * @remarks DNS itself may continue in the runtime after the caller stops waiting.
 */
async function resolveAddresses(
  hostname: string,
  signal: AbortSignal,
): Promise<string[]> {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const abort = (): void => reject(signal.reason)
    signal.addEventListener('abort', abort, { once: true })
    // Neither resolver is allowed to keep the metadata request waiting past its deadline.
    void Promise.all([
      resolve4(hostname).catch(() => [] as string[]),
      resolve6(hostname).catch(() => [] as string[]),
    ]).then(
      addresses => {
        signal.removeEventListener('abort', abort)
        resolve(addresses.flat())
      },
      reason => {
        signal.removeEventListener('abort', abort)
        reject(reason)
      },
    )
  })
}

/** Validates each destination, including redirects, before retrieving metadata.
 * @param url Candidate destination.
 * @param signal Shared metadata deadline.
 * @returns A validated public destination address.
 */
async function validateDestination(url: URL, signal: AbortSignal): Promise<string> {
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.port
  )
    throw new Error('Use a public HTTP or HTTPS page')
  const hostname = url.hostname.replace(/^\[|\]$/g, '')
  if (
    !hostname.includes('.') ||
    /(?:^|\.)(?:localhost|local|internal|test|invalid)$/i.test(hostname)
  )
    throw new Error('Use a public website')
  const addresses = isIP(hostname)
    ? [hostname]
    : await resolveAddresses(hostname, signal)
  if (!addresses.length || !addresses.every(isPublicAddress))
    throw new Error('Use a public website')
  return addresses[0]
}

/** Pins local development requests to the validated IP to prevent DNS rebinding.
 * @param url Public page URL retaining its TLS hostname.
 * @param address Previously validated public IP.
 * @param signal Shared request deadline.
 * @returns Streaming response without automatic redirects or ambient credentials.
 * @remarks Production uses Workers public-network fetch; local Node requests need
 * explicit IP pinning because the development server can reach private networks.
 */
async function requestPage(
  url: URL,
  address: string,
  signal: AbortSignal,
): Promise<Response> {
  const headers = { Accept: 'text/html', Range: 'bytes=0-131071' }
  if (!dev)
    return fetch(url, { redirect: 'manual', signal, credentials: 'omit', headers })
  return new Promise((resolve, reject) => {
    const request = url.protocol === 'https:' ? httpsRequest : httpRequest
    const outgoing = request(
      {
        protocol: url.protocol,
        hostname: address,
        servername: url.hostname,
        port: url.protocol === 'https:' ? 443 : 80,
        path: url.pathname + url.search,
        method: 'GET',
        signal,
        headers: { ...headers, Host: url.host },
      },
      response => {
        const responseHeaders = new Headers()
        for (const [name, value] of Object.entries(response.headers)) {
          if (value !== undefined)
            responseHeaders.set(name, Array.isArray(value) ? value.join(', ') : value)
        }
        const status = response.statusCode ?? 502
        const body = [204, 205, 304].includes(status)
          ? null
          : (Readable.toWeb(response) as unknown as ReadableStream<Uint8Array>)
        if (!body) response.destroy()
        resolve(new Response(body, { status, headers: responseHeaders }))
      },
    )
    outgoing.on('error', reject)
    outgoing.end()
  })
}

/** Decodes title text without returning executable HTML.
 * @param text HTML title contents.
 * @returns Plain title, bounded to the link-label limit.
 */
function plainTitle(text: string): string {
  const entities: Record<string, string> = {
    amp: '&',
    quot: '"',
    apos: "'",
    lt: '<',
    gt: '>',
    nbsp: ' ',
  }
  return text
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (whole, key: string) => {
      if (!key.startsWith('#')) return entities[key.toLowerCase()] ?? whole
      const code =
        key[1].toLowerCase() === 'x'
          ? Number.parseInt(key.slice(2), 16)
          : Number(key.slice(1))
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ''
    })
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 256)
}

/** Read a bounded plain site name, never the page title.
 * @param html Bounded document head. @param origin Validated final site origin.
 * @returns Open Graph or matching WebSite name, otherwise empty.
 */
function siteName(html: string, origin: string): string {
  const clean = (raw: unknown): string => {
    if (typeof raw !== 'string' || raw.length > 512) return ''
    const name = plainTitle(raw)
      .replace(/[\p{Cc}\p{Cf}]/gu, '')
      .trim()
    return name.length <= 70 && !/[<>]|https?:\/\//i.test(name) ? name : ''
  }
  const head = html.split(/<\/head\s*>/i, 1)[0].replace(/<!--[\s\S]*?-->/g, '')
  for (const [meta] of head.matchAll(/<meta\s[^>]{1,2048}>/gi)) {
    const attributes = new Map(
      Array.from(
        meta.matchAll(/\s([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g),
        m => [m[1].toLowerCase(), m[2] ?? m[3] ?? m[4]] as const,
      ),
    )
    if (
      (attributes.get('property') ?? attributes.get('name'))?.toLowerCase() !==
      'og:site_name'
    )
      continue
    const name = clean(attributes.get('content'))
    if (name) return name
  }
  for (const [, body] of head.matchAll(
    /<script\s[^>]{0,512}type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi,
  )) {
    try {
      const data = JSON.parse(body)
      for (const node of Array.isArray(data)
        ? data
        : Array.isArray(data?.['@graph'])
          ? data['@graph']
          : [data]) {
        if (node?.['@type'] !== 'WebSite' || typeof node.url !== 'string') continue
        const url = new URL(node.url)
        if (
          url.origin !== origin ||
          url.username ||
          url.password ||
          url.pathname !== '/'
        )
          continue
        const name = clean(node.name)
        if (name) return name
      }
    } catch {
      /* Invalid structured data is optional. */
    }
  }
  return ''
}

/** Retrieves only a public page's title; never forwards user credentials.
 * @param input Absolute page URL. @param siteOnly Look up only site identity at the origin.
 * @returns Plain title and detected label locale, or null for pages without a title.
 * @remarks Redirects are revalidated; response size, redirects and duration are bounded.
 */
export async function fetchLinkTitle(
  input: string,
  siteOnly = false,
): Promise<{ title: string; locale: 'en' | 'zhHant' | 'zhHans' } | null> {
  let url = new URL(input)
  if (siteOnly) {
    if (url.username || url.password || !['http:', 'https:'].includes(url.protocol))
      return null
    url = new URL(url.origin)
  }
  const signal = AbortSignal.timeout(6000)
  for (let redirects = 0; redirects <= 3; redirects++) {
    const address = await validateDestination(url, signal)
    signal.throwIfAborted()
    const response = await requestPage(url, address, signal)
    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel()
      const location = response.headers.get('location')
      if (!location) return null
      url = new URL(location, url)
      continue
    }
    if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) {
      await response.body?.cancel()
      return null
    }
    // Stop reading once the head is complete or the metadata budget is exhausted.
    const reader = response.body?.getReader()
    if (!reader) return null
    const decoder = new TextDecoder()
    let html = '',
      bytes = 0
    try {
      while (bytes < 131072) {
        const { done, value } = await reader.read()
        if (done) break
        const chunk = value.subarray(0, 131072 - bytes)
        bytes += chunk.length
        html += decoder.decode(chunk, { stream: true })
        if (/<\/head\s*>/i.test(html)) break
      }
    } finally {
      await reader.cancel()
    }
    const title = siteOnly
      ? siteName(html, url.origin)
      : plainTitle(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(html)?.[1] ?? '')
    const lang = /<html\b[^>]*\blang\s*=\s*["']([^"']+)/i.exec(html)?.[1] ?? ''
    return title
      ? {
          title,
          locale: /^zh-(?:hant|hk|tw)/i.test(lang)
            ? 'zhHant'
            : /^zh/i.test(lang)
              ? 'zhHans'
              : 'en',
        }
      : null
  }
  return null
}
