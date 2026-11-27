<script lang="ts">
// API
import {
  getInvitationOptions,
  revokeInvitation,
  sendInvitation,
} from '#lib/api/invitation.remote.js'
// DOMAIN
import { getCapabilityLabel } from '#lib/capabilities.js'
import { InvitationEmail, type InvitationTarget } from '#lib/invitations/model.js'
import type { CapabilityKey } from '#lib/capabilities.types.js'

let { email, target }: { email: string; target: InvitationTarget } = $props()
const normalized = $derived(InvitationEmail.safeParse(email).data)
let options = $derived(
  normalized ? getInvitationOptions({ email: normalized, target }) : null,
)
let editing = $state(false)
let role = $state('')
let capabilities = $state<CapabilityKey[]>([])
let busy = $state(false)
let notice = $state('')
let issue = $state('')

async function submit(withdraw: boolean): Promise<void> {
  const handle = options
  if (!normalized || !handle?.current || busy) return
  issue = ''
  busy = true
  try {
    if (withdraw) {
      if (!handle.current.pending?.canWithdraw) return
      const withdrawn = await revokeInvitation({
        target,
        id: handle.current.pending.id,
      })
      notice = withdrawn
        ? 'Invitation withdrawn.'
        : 'This invitation is no longer pending.'
    } else {
      await sendInvitation({
        target,
        email: normalized,
        role,
        capabilities: role === 'user' ? [] : capabilities,
      })
      notice = `Invitation sent to ${normalized}.`
    }
    editing = false
    await handle.refresh()
  } catch (cause) {
    issue =
      cause instanceof Error
        ? cause.message
        : 'Could not update the invitation. Please try again.'
  } finally {
    busy = false
  }
}
</script>

{#if normalized && options && !options.error}
  {#if !options.ready}
    <div
      role="status"
      aria-label="Checking invitation availability"
      class="bg-muted m-2 h-9 animate-pulse rounded-md"
    ></div>
  {:else if options.current}
    {@const assignment = options.current}
    <div class="bg-panel text-foreground space-y-3 rounded-lg p-3 text-sm">
      {#if assignment.pending}
        <div>Pending invitation for {normalized} · {assignment.pending.role}</div>
        {#if assignment.pending.canWithdraw}
          <button
            type="button"
            class="underline"
            disabled={busy}
            onclick={() => submit(true)}
          >
            Withdraw invitation
          </button>
        {/if}
      {:else if editing}
        <div class="font-medium">Invite {normalized} to {assignment.name}</div>
        {#if assignment.roles.length > 1}
          <label class="flex items-center gap-2"
            >Role
            <select
              class="border-border bg-panel rounded-md border p-1"
              bind:value={role}
              disabled={busy}
            >
              {#each assignment.roles as value (value)}
                <option {value}>{value}</option>
              {/each}
            </select>
          </label>
        {/if}
        {#if role !== 'user'}
          {#each assignment.capabilities as capability (capability)}
            <label class="flex gap-2"
              ><input
                type="checkbox"
                value={capability}
                bind:group={capabilities}
                disabled={busy}
              >{getCapabilityLabel(capability, 'en')}</label
            >
          {/each}
        {/if}
        <div class="flex items-center gap-4">
          <button
            type="button"
            disabled={busy}
            class="bg-primary text-primary-foreground rounded-md px-3 py-2"
            onclick={() => submit(false)}
          >
            Send invitation
          </button>
          <button
            type="button"
            disabled={busy}
            onclick={() => {
              editing = false
            }}
          >
            Cancel
          </button>
        </div>
      {:else}
        <button
          type="button"
          class="text-primary font-medium"
          onclick={() => {
            role = assignment.roles.includes('member') ? 'member' : assignment.roles[0]
            capabilities = []
            notice = ''
            editing = true
          }}
        >
          Invite to join Hype
        </button>
      {/if}
      {#if notice}
        <p role="status">{notice}</p>
      {/if}
      {#if issue}
        <p role="alert">{issue}</p>
      {/if}
    </div>
  {/if}
{/if}
