// SVELTE
import { SvelteSet } from 'svelte/reactivity'
// TAURI
import { isTauri } from '@tauri-apps/api/core'
import { fetch as nativeFetch } from '@tauri-apps/plugin-http'
// API
import { readRecorderAsset } from './assetCache'
import { recorderOrigin } from './hype'

type Entry = { url?: string; pending?: Promise<string>; users: number }
export type ThumbnailSource = { key: string; project: boolean }
// Frequently visited session logos have a separate budget from scrolling record photos.
// Lazy, off-screen thumbnails do not hold up background work on the index.
export const loadingThumbnails = new SvelteSet<HTMLImageElement>()
const photos = new Map<string, Entry>()
const logos = new Map<string, Entry>()

/** @param source Immutable rendition to display. @returns An already decoded URL for immediate return navigation. */
export function readyThumbnail(source: ThumbnailSource): string | undefined {
  return (source.project ? logos : photos).get(source.key)?.url
}
const prefix = 'hype-recorder-thumbnails-v1/' + recorderOrigin + '/'
let disk: Cache | undefined
let lifetime = new AbortController()

/** Select an account's thumbnails and release the previous account's memory.
 * @param accountId Verified identity, or null on sign-out.
 * @returns Once persistent storage has been selected.
 */
export async function setThumbnailAccount(accountId: string | null): Promise<void> {
  lifetime.abort()
  lifetime = new AbortController()
  for (const entries of [photos, logos]) {
    for (const entry of entries.values()) if (entry.url) URL.revokeObjectURL(entry.url)
    entries.clear()
  }
  disk = undefined
  const name = accountId ? prefix + encodeURIComponent(accountId) : null
  try {
    if (name) {
      for (const key of await caches.keys())
        if (key.startsWith(prefix) && key !== name) await caches.delete(key)
    }
    if (name) disk = await caches.open(name)
  } catch {
    // Memory caching still works when device storage is unavailable.
  }
}

/** Decode and downsize fallback originals before caching.
 * @param blob Downloaded image bytes.
 * @returns A validated thumbnail, at most 320 pixels on either edge.
 */
async function thumbnail(blob: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(blob)
  try {
    const scale = Math.min(1, 320 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Image canvas unavailable')
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        result =>
          result ? resolve(result) : reject(new Error('Image encoding failed')),
        'image/webp',
        0.85,
      ),
    )
  } finally {
    bitmap.close()
  }
}

/** Read a full-resolution photo through the same account cache for the viewer and thumbnail fallback.
 * @param key Immutable original URL without a thumbnail transform.
 * @param signal Lifetime of the requesting view or account.
 * @param decode Validate the original bytes and produce the caller's display representation.
 * @returns The decoded result, or null if the original is unavailable.
 */
export function readPhotoOriginal<T>(
  key: string,
  signal: AbortSignal,
  decode: (blob: Blob, cacheable: boolean) => Promise<T>,
): Promise<T | null> {
  return readRecorderAsset(
    key,
    AbortSignal.any([signal, AbortSignal.timeout(30000)]),
    decode,
    false,
    isTauri() ? nativeFetch : fetch,
  )
}

/** Load one immutable revision, remembering a successful original fallback under the thumbnail key.
 * @param key Immutable rendition URL.
 * @returns Reusable object URL for validated image bytes.
 */
async function load(key: string): Promise<string> {
  const cache = disk
  const signal = lifetime.signal
  const cached = await cache?.match(key).catch(() => undefined)
  let blob: Blob | undefined
  if (cached) {
    try {
      blob = await thumbnail(await cached.blob())
    } catch {
      await cache?.delete(key).catch(() => false)
    }
  }
  if (!blob) {
    const transport = isTauri() ? nativeFetch : fetch
    let cacheable = false
    try {
      const response = await transport(key, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
      })
      if (response.ok) {
        blob = await thumbnail(await response.blob())
        cacheable = !/\bno-store\b/i.test(response.headers.get('cache-control') ?? '')
      }
    } catch {
      signal.throwIfAborted()
    }
    if (!blob) {
      // Keep the full bytes for the viewer even when the thumbnail needed them first.
      blob =
        (await readPhotoOriginal(key.split('?')[0], signal, (original, canStore) => {
          cacheable = canStore
          return thumbnail(original)
        })) ?? undefined
    }
    signal.throwIfAborted()
    if (blob && cacheable && cache === disk)
      await cache?.put(key, new Response(blob)).catch(() => undefined)
  }
  signal.throwIfAborted()
  if (!blob) throw new Error('Thumbnail unavailable')
  return URL.createObjectURL(blob)
}

/** Evict only unused images; mounted images keep their URLs valid.
 * @param entries Renditions sharing a memory budget. @returns Nothing.
 */
function trim(entries: Map<string, Entry>): void {
  for (const [key, entry] of entries) {
    if (entries.size <= (entries === logos ? 32 : 128)) break
    if (entry.users || entry.pending) continue
    if (entry.url) URL.revokeObjectURL(entry.url)
    entries.delete(key)
  }
}

/** Share decoded thumbnail URLs across lists, editors and map stacks.
 * @param image Image element owned by the current view.
 * @param source Immutable rendition to display.
 * @returns View cleanup; downloads survive navigation and are shared by concurrent views.
 */
export function cachedThumbnail(
  image: HTMLImageElement,
  source: ThumbnailSource & { onFailure: (retrying: boolean) => void },
): { destroy: () => void } {
  const entries = source.project ? logos : photos
  let entry = entries.get(source.key)
  // Move reused entries to the end so active projects survive later browsing.
  if (entry) entries.delete(source.key)
  if (!entry) {
    entry = { users: 0 }
  }
  entries.set(source.key, entry)
  const current = entry
  current.users++
  let disposed = false
  const signal = lifetime.signal
  let waiting = false
  let visible = false
  let attempts = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  // Bound retries for persistent failures. A new visit to the viewport can try again.
  function retry(): void {
    if (disposed || signal.aborted || !visible) return
    const delay = [1000, 3000][attempts++]
    if (delay === undefined) loadingThumbnails.delete(image)
    source.onFailure(delay !== undefined)
    clearTimeout(timer)
    if (delay !== undefined) timer = setTimeout(show, delay)
  }
  function show(): void {
    if (disposed || signal.aborted) return
    if (
      !current.url ||
      image.src !== current.url ||
      !image.complete ||
      !image.naturalWidth
    )
      loadingThumbnails.add(image)
    if (current.url) {
      if (image.src !== current.url) image.src = current.url
      return
    }
    if (waiting) return
    waiting = true
    current.pending ??= load(source.key)
      .then(url => {
        current.url = url
        return url
      })
      .finally(() => {
        current.pending = undefined
        trim(entries)
      })
    void current.pending.then(
      url => {
        waiting = false
        if (!disposed && !signal.aborted) image.src = url
      },
      () => {
        waiting = false
        retry()
      },
    )
  }
  // An img decode error can also occur after the fetch and cache write succeeded.
  function imageError(): void {
    if (image.src === current.url) {
      URL.revokeObjectURL(current.url)
      current.url = undefined
      // The next load must also discard the rendition rejected by the image element.
      if (!signal.aborted) void disk?.delete(source.key).catch(() => false)
    }
    retry()
  }
  const observer = new IntersectionObserver(
    items => {
      const intersecting = items.at(-1)?.isIntersecting ?? false
      if (visible === intersecting) return
      visible = intersecting
      clearTimeout(timer)
      if (visible) {
        attempts = 0
        show()
      } else loadingThumbnails.delete(image)
    },
    { rootMargin: '200px' },
  )
  const loaded = () => loadingThumbnails.delete(image)
  image.addEventListener('load', loaded)
  image.addEventListener('error', imageError)
  observer.observe(image)
  if (current.url) image.src = current.url
  return {
    destroy() {
      disposed = true
      clearTimeout(timer)
      observer.disconnect()
      loadingThumbnails.delete(image)
      image.removeEventListener('load', loaded)
      image.removeEventListener('error', imageError)
      current.users--
      trim(entries)
    },
  }
}
