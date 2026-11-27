// TAURI
import { isTauri } from '@tauri-apps/api/core'
import { fetch as nativeFetch } from '@tauri-apps/plugin-http'

const cacheName = 'hype-recorder-public-basemap-v1'
const tileLimit = 256
let writesUntilTrim = 1

/** Remove the oldest tile downloads in batches, keeping the small source index.
 * @param cache Shared public basemap cache.
 * @returns Once excess entries have been removed.
 */
async function trim(cache: Cache): Promise<void> {
  if (--writesUntilTrim > 0) return
  writesUntilTrim = 16
  const tiles = (await cache.keys()).filter(key =>
    new URL(key.url).pathname.endsWith('.mvt'),
  )
  const excess = tiles.slice(0, Math.max(0, tiles.length - tileLimit))
  await Promise.all(excess.map(key => cache.delete(key)))
}

/** Read public TileJSON and vector tiles through the same transport for all Recorder maps.
 * @param url First-party HTTPS URL, including the tile archive version.
 * @param signal Lifetime of this MapLibre request.
 * @param decode Decode a complete response before it is admitted to storage.
 * @returns Decoded map data, including a previously downloaded copy during a temporary outage.
 */
export async function readRecorderTile<T>(
  url: string,
  signal: AbortSignal,
  decode: (bytes: ArrayBuffer) => T,
): Promise<T> {
  const cache = await globalThis.caches?.open(cacheName).catch(() => undefined)
  const cached = await cache?.match(url).catch(() => undefined)
  signal.throwIfAborted()
  if (cached && Date.now() < Number(cached.headers.get('expires-at'))) {
    try {
      return decode(await cached.arrayBuffer())
    } catch {
      await cache?.delete(url).catch(() => false)
    }
  }

  // A stale copy can bridge a temporary outage, while cancellation still belongs to the requesting map.
  let response: Response
  try {
    response = await (isTauri() ? nativeFetch : fetch)(url, {
      headers: isTauri() ? { origin: 'https://hype.hk' } : {},
      signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    })
    if (response.status >= 500) throw new Error('Street geometry unavailable')
  } catch (error) {
    signal.throwIfAborted()
    if (cached && !cached.bodyUsed && !cached.headers.has('must-revalidate')) {
      return decode(await cached.arrayBuffer())
    }
    throw error
  }
  if (!response.ok) throw new Error('Street geometry unavailable')
  const policy = response.headers.get('cache-control') ?? ''
  if (!cache || /\b(no-store|no-cache|private)\b/i.test(policy)) {
    if (cached) await cache?.delete(url).catch(() => false)
    return decode(await response.arrayBuffer())
  }

  // Keep decoded transport bytes. Native response headers can describe the compressed wire representation.
  const bytes = await response.arrayBuffer()
  const data = decode(bytes)
  signal.throwIfAborted()
  const maxAge = Number(policy.match(/\bmax-age=(\d+)/i)?.[1] ?? 300)
  const age = Number(response.headers.get('age') ?? 0)
  const headers: Record<string, string> = {
    'expires-at': String(Date.now() + Math.max(0, maxAge - age) * 1000),
  }
  if (/\bmust-revalidate\b/i.test(policy)) headers['must-revalidate'] = '1'
  // Storage writes must not delay rendering or prevent a successful download being used.
  void cache
    .put(url, new Response(bytes, { headers }))
    .then(() => trim(cache))
    .catch(() => undefined)
  return data
}
