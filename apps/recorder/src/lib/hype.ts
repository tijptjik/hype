// TAURI
import { fetch as nativeFetch } from '@tauri-apps/plugin-http'
// TYPES
import type { RecorderEditor } from '../../../../src/lib/fieldResearch/recorderEditor'
import { recorderPhotoThumbnailTransform } from '../../../../src/lib/fieldResearch/recorderPhotos'
import type { PendingPhoto } from './recordDraft'
// I18N
import { t } from './i18n'

const origin =
  import.meta.env.VITE_RECORDER_DEBUG === 'true'
    ? 'https://fi.tailb49776.ts.net:9443'
    : 'https://hype.hk'
export { origin as recorderOrigin }

/**
 * Bounds the full request, including a server that accepts TCP but never replies.
 * @param signal - Optional cancellation when the contributor abandons sign-in.
 * @returns A signal shared by native transport and response body reads.
 */
function requestDeadline(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(15000)
  return signal ? AbortSignal.any([signal, timeout]) : timeout
}

export const connectionHint =
  import.meta.env.VITE_RECORDER_DEBUG === 'true'
    ? t('could_not_reach_hype_on_fi_check_tailscale_and_try_again')
    : t('could_not_reach_hype_check_your_connection_and_try_again')

/**
 * Forwards SvelteKit's generated requests from the local bundle to the HYPE runtime.
 * @returns Nothing. Other local assets keep their original fetch implementation.
 */
export function installRemoteTransport(): void {
  const browser: Window = window
  const fetchAsset = browser.fetch.bind(browser)
  browser.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input, location.href)
    const modelFile =
      /^\/api\/location-exterior\/[^/]+\/[a-f0-9-]{36}\/(?:placement\.json|comparison-[0-9a-f]{64}\.glb|[a-zA-Z0-9_.-]+\.(?:gltf|bin|jpe?g|png))$/i.test(
        url.pathname,
      )
    const mapRelease =
      /^\/api\/premises-maps\/[a-z0-9-]+\/releases\/[a-f0-9]{64}$/.test(url.pathname)
    if (
      url.origin !== location.origin ||
      (!modelFile && !mapRelease && !url.pathname.startsWith('/_app/remote/'))
    ) {
      return fetchAsset(input, init)
    }
    const request = new Request(input instanceof Request ? input : url, init)
    const headers = new Headers(request.headers)
    headers.set('origin', origin)
    return nativeFetch(origin + url.pathname + url.search, {
      method: request.method,
      headers,
      body: request.body ? await request.arrayBuffer() : undefined,
      signal:
        modelFile || mapRelease
          ? AbortSignal.any([request.signal, AbortSignal.timeout(60000)])
          : requestDeadline(request.signal),
      maxRedirections: 0,
    })
  }
}

/** @param revision Immutable image revision. @param project Use the square project logo rendition.
 * @returns Target environment's thumbnail URL.
 */
export function photoThumbnail(revision: string, project = false): string {
  return (
    origin +
    '/api/images/revisions/' +
    encodeURIComponent(revision) +
    '?t=' +
    (project ? 'c_fill,h_128,w_128' : recorderPhotoThumbnailTransform)
  )
}

/** Retry the same saved revision at original size if its thumbnail cannot be displayed.
 * @param image Gallery image whose request failed. @returns After at most one fallback per revision.
 */
export function retryOriginal(image: Element): void {
  if (!(image instanceof HTMLImageElement)) return
  const source = new URL(image.src)
  if (source.searchParams.has('t')) {
    source.searchParams.delete('t')
    image.src = source.href
  }
}

/** @param recordId Editable record. @param photo Selected capture with a stable retry ID.
 * @returns Editor with the acknowledged gallery revision.
 */
export async function uploadRecorderPhoto(
  recordId: string,
  photo: PendingPhoto,
  signal?: AbortSignal,
): Promise<RecorderEditor> {
  const url = new URL(
    '/api/recorder/records/' + encodeURIComponent(recordId) + '/photos/' + photo.id,
    origin,
  )
  url.searchParams.set('filename', photo.file.name)
  const response = await nativeFetch(url.href, {
    method: 'PUT',
    headers: {
      origin,
      'content-type': photo.file.type,
      'x-photo-size': String(photo.file.size),
    },
    body: photo.file,
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(120000)])
      : AbortSignal.timeout(120000),
    maxRedirections: 0,
  })
  if (!response.ok) throw new Error(t('photo_save_failed'))
  return response.json()
}

async function authRequest(
  path: string,
  body: Record<string, string>,
  signal?: AbortSignal,
) {
  const headers = new Headers({
    'content-type': 'application/json',
    'x-hype-recorder': '1',
    origin,
  })
  return nativeFetch(origin + '/api/auth/' + path, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: requestDeadline(signal),
    maxRedirections: 0,
  })
}

/** Exchange an app-bound browser authorization for a separate native session.
 * @param code One-time callback code. @param verifier Original app secret.
 * @param state Correlation value of the pending request. @returns When the cookie has been issued.
 */
export async function exchangeSignIn(
  code: string,
  verifier: string,
  state: string,
): Promise<void> {
  const response = await authRequest('recorder/exchange', { code, verifier, state })
  if (!response.ok)
    throw new Error(
      response.status === 401 ? t('sign_in_expired_try_again') : connectionHint,
    )
}

/** @returns Once HYPE revokes this device session. */
export async function disconnect(): Promise<void> {
  const response = await authRequest('sign-out', {})
  if (!response.ok)
    throw new Error(t('could_not_sign_out_check_your_connection_and_try_again'))
}
