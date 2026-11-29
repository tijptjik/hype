<script lang="ts">
// SVELTE
import { onMount } from 'svelte'
// TYPES
import type { PageProps } from './$types'

// The return link carries no credentials. Recorder redeems its own device grant.
const returnUrl = 'hk.hype.recorder://signin/return'
let { data }: PageProps = $props()
let busy = $state(false)
let message = $state('')
let finished = $state(false)
let ready = $state(false)

onMount(() => {
  ready = true
})

/** Submit the signed-in contributor's decision for the displayed device grant.
 * @param approve Whether the contributor accepts the connection.
 * @returns After presenting the result and requesting the return to Recorder.
 */
async function decide(approve: boolean): Promise<void> {
  busy = true
  try {
    const review = await fetch(
      '/api/auth/device?user_code=' + encodeURIComponent(data.code),
    )
    const grant = await review.json()
    if (
      !review.ok ||
      grant.status !== 'pending' ||
      grant.client_id !== 'hk.hype.recorder'
    ) {
      throw new Error('This code is unavailable. Start sign-in again in Recorder.')
    }
    const result = await fetch('/api/auth/device/' + (approve ? 'approve' : 'deny'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ userCode: data.code }),
    })
    if (!result.ok) throw new Error('The request could not be completed. Try again.')
    finished = true
    message = approve
      ? 'Connected. You can return to Hype Recorder.'
      : 'Connection declined.'
  } catch (cause) {
    message = cause instanceof Error ? cause.message : 'Please try again.'
  } finally {
    busy = false
  }
  // A browser that requires a fresh tap can use the same link below.
  if (finished && data.returnToRecorder) window.location.assign(returnUrl)
}
</script>

<svelte:head><title>Connect Hype Recorder</title></svelte:head>
<main class="mx-auto grid max-w-md gap-5 p-6">
  <h1 class="text-3xl font-bold">Connect Hype Recorder</h1>
  {#if !finished}
    <p>
      Connect as {data.name}. Approve only if this code matches the one on your device.
    </p>
    <strong class="text-2xl tracking-widest">{data.code}</strong>
    <button
      type="button"
      class="rounded-lg bg-white p-3 text-black"
      disabled={!ready || busy}
      onclick={() => decide(true)}
    >
      Connect device
    </button>
    <button type="button" disabled={!ready || busy} onclick={() => decide(false)}>
      Decline
    </button>
  {/if}
  <p role="status">{message}</p>
  {#if finished && data.returnToRecorder}
    <a href={returnUrl} class="rounded-lg bg-white p-3 text-center text-black"
      >Return to Recorder</a
    >
  {/if}
</main>
