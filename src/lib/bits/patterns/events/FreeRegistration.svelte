<script lang="ts">
// API
import {
  registrationOptions,
  freeRegistration,
  advanceWaitlist,
} from '#lib/api/event.remote.js'
let {
  projectId,
  id,
  changed,
}: { projectId: string; id: string; changed?: () => Promise<void> } = $props()
const query = $derived(registrationOptions({ projectId, id }))
const info = $derived(query.current)
let scope = $state<'whole' | 'days' | 'sessions'>('whole')
let selected = $state<string[]>([])
let message = $state('')
let busy = $state(false)
const button = 'rounded-md border border-border px-3 py-2 disabled:opacity-50'
/** @param action Requested attendance transition. No identity is submitted. */
async function update(
  action: 'register' | 'withdraw' | 'wait' | 'promote',
): Promise<void> {
  if (!info || busy) return
  busy = true
  try {
    if (action === 'promote') {
      message = (await advanceWaitlist({ projectId, id }))
        ? 'Seat filled'
        : 'No eligible waiter or available seat'
    } else {
      await freeRegistration({
        projectId,
        id,
        action,
        eventRevisionId: info.revisionId,
        previousRevisionId: info.prior,
        days: action !== 'withdraw' && scope === 'days' ? selected : undefined,
        sessions: action !== 'withdraw' && scope === 'sessions' ? selected : undefined,
      })
      message =
        action === 'withdraw'
          ? 'Withdrawn'
          : action === 'wait'
            ? 'On the waitlist'
            : 'Registered'
    }
  } catch {
    message =
      'Registration changed or capacity was reached. Check availability and try again.'
  } finally {
    busy = false
    await query.refresh()
    await changed?.()
  }
}
</script>
{#if query.error}
  <button type="button" onclick={() => query.refresh()}>Retry registration</button>
{:else if query.loading && !info}
  <div class="h-10 w-48 animate-pulse rounded-md bg-neutral-200"></div>
{:else if info}
  <div class="grid gap-2 py-2 text-sm">
    {#if info.mode === 'walkIn'}
      <p>Walk-in admission</p>
    {:else if info.mode === 'included'}
      <p>
        {info.covered
          ? 'Admission included in your registration'
          : 'Included with programme registration'}
      </p>
    {:else if !info.account}
      <p>Sign in to register for free.</p>
    {:else if info.claimed || info.waiting}
      <p>{info.claimed ? 'Registered' : 'On the waitlist'}</p>
      {#if info.type === 'programme' && info.claimed}
        <p>Withdrawing also releases dependent workshop seats and waitlist places.</p>
      {/if}
      <button
        type="button"
        class={button}
        disabled={busy}
        onclick={() => update('withdraw')}
      >
        {info.waiting ? 'Leave waitlist' : 'Withdraw'}
      </button>
    {:else if info.mode === 'reservation' && !info.covered}
      <p>
        Register for the programme first. This session requires a separate reservation.
      </p>
    {:else}
      {#if info.type === 'programme' && info.sessions.length}
        <p>Workshops marked for separate reservation require another booking.</p>
        <label
          >Register for
          <select class={button} bind:value={scope} onchange={() => (selected = [])}>
            <option value="whole">Whole programme</option>
            <option value="days">Selected days</option>
            <option value="sessions">Selected sessions</option>
          </select></label
        >
        {#if scope === 'days'}
          {#each [...new Set(info.sessions.map(s => s.start.slice(0, 10)))] as date}
            <label
              ><input type="checkbox" value={date} bind:group={selected}> {date}</label
            >
          {/each}
        {:else if scope === 'sessions'}
          {#each info.sessions as session}
            <label
              ><input type="checkbox" value={session.id} bind:group={selected}>
              {session.start.replace('T', ' ')} · {session.title}</label
            >
          {/each}
        {/if}
      {/if}
      <button
        type="button"
        class={button}
        disabled={busy || (scope !== 'whole' && !selected.length)}
        onclick={() => update(info?.isFull ? 'wait' : 'register')}
      >
        {info.isFull
          ? 'Join waitlist'
          : info.mode === 'reservation'
            ? 'Reserve a seat'
            : 'Register free'}
      </button>
    {/if}
    {#if info.canPromote && info.queued && !info.isFull}
      <button
        type="button"
        class={button}
        disabled={busy}
        onclick={() => update('promote')}
      >
        Offer next seat
      </button>
    {/if}
    {#if message}
      <p role="status">{message}</p>
    {/if}
  </div>
{/if}
