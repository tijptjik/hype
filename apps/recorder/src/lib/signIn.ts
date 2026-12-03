// TAURI
import { openUrl } from '@tauri-apps/plugin-opener'
// AUTH
import {
  recorderDevReturnUrl,
  recorderDigest,
  recorderNonce,
  recorderParameter,
  recorderReturnUrl,
} from '../../../../src/lib/auth/recorder-pkce'
import { recorderOrigin } from './hype'

const useDevCallback = import.meta.env.VITE_RECORDER_DEBUG === 'true'
const storageKey = 'recorder.sign-in.v1'
export interface SignInAttempt {
  state: string
  verifier: string
  expires: number
}

/** @returns A persisted attempt so Android may recreate the activity while signing in. */
export function startSignIn(): SignInAttempt {
  const attempt = {
    state: recorderNonce(),
    verifier: recorderNonce(),
    expires: Date.now() + 600_000,
  }
  localStorage.setItem(storageKey, JSON.stringify(attempt))
  return attempt
}

/** @returns The unexpired request that belongs to this installation, if available. */
export function savedSignIn(): SignInAttempt | undefined {
  try {
    const attempt = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (
      attempt &&
      recorderParameter.test(attempt.state) &&
      recorderParameter.test(attempt.verifier) &&
      attempt.expires > Date.now()
    )
      return attempt
  } catch {
    // A partial storage write cannot resume sign-in.
  }
  clearSignIn()
}

/** @returns After discarding the verifier for a completed or cancelled request. */
export function clearSignIn(): void {
  localStorage.removeItem(storageKey)
}

/** @param attempt The current local request. @returns Once the Custom Tab has opened. */
export async function openSignIn(attempt: SignInAttempt): Promise<void> {
  const url = new URL('/recorder/connect/app', recorderOrigin)
  url.searchParams.set('code_challenge', await recorderDigest(attempt.verifier))
  url.searchParams.set('state', attempt.state)
  if (useDevCallback) url.searchParams.set('callback', 'dev')
  await openUrl(url.href, 'inAppBrowser')
}

/** @param value Android intent URI. @param attempt The pending app request.
 * @returns A matching approval or cancellation, ignoring unrelated or stale callbacks.
 */
export function signInDecision(
  value: string,
  attempt: SignInAttempt,
): { code: string } | 'cancel' | null {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return null
  }
  if (
    url.href.split('?')[0] !==
      (useDevCallback ? recorderDevReturnUrl : recorderReturnUrl) ||
    url.searchParams.get('state') !== attempt.state ||
    Date.now() >= attempt.expires
  )
    return null
  if (url.searchParams.get('error') === 'access_denied') return 'cancel'
  const code = url.searchParams.get('code') ?? ''
  return recorderParameter.test(code) ? { code } : null
}
