<script lang="ts">
// SVELTE
import { onMount } from 'svelte'
// AUTH
import { recorderDevReturnUrl, recorderReturnUrl } from '#lib/auth/recorder-pkce.js'
// COMPONENTS
import RecorderSignInFrame from '#lib/bits/patterns/recorder/RecorderSignInFrame.svelte'
import { primaryAction } from '#lib/bits/patterns/recorder/RecorderSignInFrame.styles.js'
// TYPES
import type { PageProps } from './$types'

let { data }: PageProps = $props()
let ready = $state(false)
let busy = $state(false)
let message = $state('')
let callback = $state('')
onMount(() => {
  ready = true
})

/** Authorize this account and return the one-time code to Recorder.
 * @returns After navigation is requested.
 */
async function authorize(): Promise<void> {
  if (busy || callback) return
  busy = true
  message = ''
  const pageUrl = new URL(window.location.href)
  const useDevCallback =
    pageUrl.hostname === 'fi.tailb49776.ts.net' &&
    pageUrl.searchParams.get('callback') === 'dev'
  const url = new URL(useDevCallback ? recorderDevReturnUrl : recorderReturnUrl)
  url.searchParams.set('state', data.state)
  try {
    const response = await fetch('/api/auth/recorder/authorize', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        challenge: data.challenge,
        state: data.state,
        account: data.account,
      }),
    })
    if (!response.ok) throw new Error()
    url.searchParams.set('code', (await response.json()).code)
    callback = url.href
    window.location.assign(callback)
  } catch {
    message = 'Could not finish sign-in. Try again.'
  } finally {
    busy = false
  }
}
</script>

<svelte:head><title>Sign in to Hype Recorder</title></svelte:head>
<RecorderSignInFrame
  title={callback ? 'Ready to record' : 'Sign in to Recorder'}
  {message}
>
  {#if callback}
    <a href={callback} class={primaryAction}>Return to Recorder</a>
  {:else}
    <button
      type="button"
      disabled={!ready || busy}
      onclick={authorize}
      class={primaryAction}
    >
      Continue as {data.name}
    </button>
  {/if}
</RecorderSignInFrame>
