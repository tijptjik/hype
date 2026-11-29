<script lang="ts">
// AUTH
import { signOut } from '#lib/auth/client.js'
// TYPES
import type { PageProps } from './$types'

let { data, form }: PageProps = $props()
const returnTo = $derived(encodeURIComponent(data.path))
let switchError = $state('')

async function switchAccount(): Promise<void> {
  try {
    const result = await signOut()
    if (result.error) throw new Error()
    window.location.assign(`/signin?returnTo=${returnTo}`)
  } catch {
    switchError = 'Could not switch accounts. Please try again.'
  }
}
</script>

<svelte:head
  ><title>Invitation · Hype</title>
  <meta name="robots" content="noindex,nofollow"></svelte:head
>
<main class="bg-background text-foreground grid min-h-dvh place-items-center p-6">
  <section
    class="border-border bg-panel w-full max-w-md space-y-5 rounded-2xl border p-8"
  >
    <h1 class="text-2xl font-semibold">
      {data.accepted ? 'Invitation accepted' : 'You’re invited'}
    </h1>
    {#if data.accepted}
      <p>{data.account?.label} accepted the invitation to {data.target}.</p>
      <a class="font-medium underline" href={data.destination}
        >Open {data.destination === '/' ? 'Hype' : data.target}</a
      >
    {:else}
      <p>
        {data.inviter} invited you to join {data.target}{data.scope === 'platform'
          ? ''
          : ' on Hype'}.
      </p>
      {#if data.scope !== 'platform'}
        <p>Role: <strong>{data.role}</strong></p>
      {/if}
      {#if data.account}
        <p>Accept with <strong class="break-words">{data.account.label}</strong>?</p>
        <form method="POST">
          <input type="hidden" name="accountId" value={data.account.id}>
          <button
            type="submit"
            class="bg-primary text-primary-foreground rounded-lg px-4 py-2 font-medium"
          >
            Accept invitation
          </button>
        </form>
        <button type="button" class="underline" onclick={switchAccount}>
          Use another account
        </button>
      {:else}
        <div class="flex items-center gap-5">
          <a
            class="bg-primary text-primary-foreground rounded-lg px-4 py-2 font-medium"
            href={`/signup?returnTo=${returnTo}`}
            >Create account</a
          >
          <a class="underline" href={`/signin?returnTo=${returnTo}`}>Sign in</a>
        </div>
      {/if}
      {#if form?.message || switchError}
        <p role="alert">{form?.message || switchError}</p>
      {/if}
    {/if}
  </section>
</main>
