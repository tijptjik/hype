// VALIDATION
import { z } from 'zod'

type Transport = (input: string | URL, init?: RequestInit) => Promise<Response>
type Keys = { LOGO_DEV_PUBLISHABLE_KEY?: string; LOGO_DEV_SECRET_KEY?: string }
export const LogoDomain = z
  .string()
  .max(253)
  .toLowerCase()
  .regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/)
const candidate = z.object({
  name: z.string().trim().min(1).max(300),
  domain: LogoDomain,
})

/** Build a fixed-host CDN request, never trusting upstream links or returning a secret.
 * @param domain Candidate host. @param keys Worker bindings. @returns Public PNG preview or null.
 */
export function logoPreview(domain: string, keys: Keys): string | null {
  const key = keys.LOGO_DEV_PUBLISHABLE_KEY
  if (!key?.startsWith('pk_') || !LogoDomain.safeParse(domain).success) return null
  const url = new URL('https://img.logo.dev/' + domain)
  url.search = new URLSearchParams({
    token: key,
    format: 'png',
    size: '512',
    fallback: '404',
  }).toString()
  return url.href
}

/** Look up a short list of candidates with the server credential.
 * @param name Brand name. @param keys Worker bindings. @param request Transport for isolated tests.
 * @returns Only validated candidates, or null on configuration or provider failure.
 */
export async function lookupBrandLogos(
  name: string,
  keys: Keys,
  request: Transport = fetch,
): Promise<{ name: string; domain: string; preview: string }[] | null> {
  if (
    !keys.LOGO_DEV_SECRET_KEY?.startsWith('sk_') ||
    !keys.LOGO_DEV_PUBLISHABLE_KEY?.startsWith('pk_')
  )
    return null
  try {
    const url = new URL('https://api.logo.dev/v2/search')
    url.search = new URLSearchParams({ q: name, limit: '5' }).toString()
    const response = await request(url, {
      headers: { Authorization: 'Bearer ' + keys.LOGO_DEV_SECRET_KEY },
      redirect: 'error',
      signal: AbortSignal.timeout(7000),
    })
    if (!response.ok) return null
    const { data } = z
      .object({ data: z.array(z.unknown()) })
      .parse(await response.json())
    const seen = new Set<string>()
    return data.slice(0, 5).flatMap(raw => {
      const result = candidate.safeParse(raw)
      if (!result.success || seen.has(result.data.domain)) return []
      const preview = logoPreview(result.data.domain, keys)
      seen.add(result.data.domain)
      return preview ? [{ ...result.data, preview }] : []
    })
  } catch {
    return null
  }
}

/** Fetch only a selected PNG, bounded before it enters the normal catalogue upload validation.
 * @param domain Selected candidate. @param keys Worker bindings. @param request CDN transport.
 * @returns Bounded bytes or null on a missing or unusable result.
 */
export async function selectedLogo(
  domain: string,
  keys: Keys,
  request: Transport = fetch,
): Promise<Uint8Array | null> {
  const url = logoPreview(domain, keys)
  if (!url) return null
  try {
    const response = await request(url, {
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    })
    if (
      !response.ok ||
      response.headers.get('content-type')?.split(';')[0] !== 'image/png' ||
      !response.body
    )
      return null
    const reader = response.body.getReader()
    const bytes = new Uint8Array(1024 * 1024)
    let offset = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) return bytes.slice(0, offset)
      if (offset + value.length > bytes.length) {
        await reader.cancel()
        return null
      }
      bytes.set(value, offset)
      offset += value.length
    }
  } catch {
    return null
  }
}
