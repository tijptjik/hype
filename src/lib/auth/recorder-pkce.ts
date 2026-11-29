// A 32-byte random value or S256 challenge in unpadded base64url.
export const recorderParameter = /^[A-Za-z0-9_-]{43}$/
export const recorderReturnUrl = 'hk.hype.recorder://signin/return'
export const recorderDevReturnUrl = 'hk.hype.recorder.dev://signin/return'

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}

/** @returns A cryptographically random verifier, state, or authorization code. */
export function recorderNonce(): string {
  return base64url(crypto.getRandomValues(new Uint8Array(32)))
}

/** @param value Input to SHA-256. @returns Its unpadded base64url digest for PKCE S256. */
export async function recorderDigest(value: string): Promise<string> {
  return base64url(
    new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)),
    ),
  )
}
