// SVELTE
import { error, redirect } from '@sveltejs/kit'
// AUTH
import { recorderParameter } from '#lib/auth/recorder-pkce.js'
// TYPES
import type { PageServerLoad } from './$types'

/** Require an authenticated browser account before displaying Recorder consent.
 * @param event Browser authorization request. @returns Public request data and account label.
 */
export const load: PageServerLoad = ({ locals, url, setHeaders }) => {
  setHeaders({ 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' })
  const challenge = url.searchParams.get('code_challenge') ?? ''
  const state = url.searchParams.get('state') ?? ''
  if (!recorderParameter.test(challenge) || !recorderParameter.test(state))
    error(400, 'Start sign-in again in Recorder.')
  if (!locals.user || locals.user.isAnonymous)
    redirect(303, '/signin?returnTo=' + encodeURIComponent(url.pathname + url.search))
  return {
    challenge,
    state,
    account: locals.user.id,
    name: locals.user.name || locals.user.email,
  }
}
