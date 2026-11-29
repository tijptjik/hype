<script lang="ts">
// SVELTE
import { page } from '$app/state'
import { onDestroy, onMount } from 'svelte'
// TAURI
import { isTauri } from '@tauri-apps/api/core'
// I18N
import { t, errorMessage } from '#lib/i18n/index.js'
// API
import { exchangeSignIn, disconnect, connectionHint } from '#lib/hype.js'
import {
  clearSignIn,
  openSignIn,
  savedSignIn,
  signInDecision,
  startSignIn,
  type SignInAttempt,
} from '#lib/signIn.js'
import { setThumbnailAccount } from '#lib/thumbnailCache.js'
import { openRecordCache, type RecordCache } from '#lib/recordCache.js'
import { setAssetAccount } from '#lib/assetCache.js'
import { recorderAccount } from '#lib/api/recorderAccount.remote.js'
import { PhotoQueue } from '#lib/photoQueue.svelte.js'
import SessionWorkspace from '#lib/SessionWorkspace.svelte'
// COMPONENTS
import CommunityIcon from '../../../../src/lib/bits/custom/icon/CommunityIcon.svelte'
import RecorderSignInFrame from '../../../../src/lib/bits/patterns/recorder/RecorderSignInFrame.svelte'
import OptionIcon from '../lib/OptionIcon.svelte'
import RecorderWordmark from '../lib/RecorderWordmark.svelte'
import {
  actionShape,
  primaryAction,
} from '../../../../src/lib/bits/patterns/recorder/RecorderSignInFrame.styles'
// STYLES
import '../app.css'

let attempt = $state<SignInAttempt>()
let busy = $state(false)
let signedIn = $state(false)
let checkingSession = $state(true)
let retryAccount = $state(false)
let account = $state<Awaited<ReturnType<typeof recorderAccount>>>(null)
let uploads = $state.raw<PhotoQueue>()
let recordCache = $state.raw<RecordCache>()
let message = $state('')
let redeeming = false
// The native navigation dispatcher receives system gestures before WebView pointer events.
$effect(() => {
  window.RecorderPhotoViewer?.postMessage(
    signedIn && page.state.photoViewer ? 'open' : 'closed',
  )
})
let mounted = false
onDestroy(() => {
  mounted = false
  if (typeof window !== 'undefined') window.RecorderPhotoViewer?.postMessage('closed')
  uploads?.close()
})
onMount(() => {
  mounted = true
  if (isTauri()) void initialize()
  else checkingSession = false
  return () => {
    if (window.RecorderSignIn) window.RecorderSignIn.onmessage = null
  }
})

/** Restore the account first, then accept warm or cold Android callbacks. */
async function initialize(): Promise<void> {
  await restoreSession()
  if (!mounted) return
  if (signedIn) clearSignIn()
  else attempt = savedSignIn()
  const bridge = window.RecorderSignIn
  if (bridge) {
    bridge.onmessage = event => {
      void completeSignIn(event.data)
    }
    bridge.postMessage('ready')
  }
}

$effect(() => {
  if (!attempt || busy) return
  const timer = setTimeout(
    () => {
      cancelSignIn()
      message = t('sign_in_expired_try_again')
    },
    Math.max(0, attempt.expires - Date.now()),
  )
  return () => clearTimeout(timer)
})

/** Select the same verified owner for records, originals, thumbnails and map assets.
 * @param id Verified account, or null when signing out.
 * @returns Once the device caches are ready.
 */
async function setCacheAccount(id: string | null): Promise<void> {
  const [records] = await Promise.all([
    openRecordCache(id),
    setAssetAccount(id),
    setThumbnailAccount(id),
  ])
  recordCache = records
}

/** Loads the device's saved session, including one just issued by browser approval.
 * @param justConnected Whether a successful exchange should have saved a session.
 * @returns After updating the account or presenting a retry.
 */
async function restoreSession(justConnected = false): Promise<void> {
  busy = true
  message = ''
  try {
    const identity = recorderAccount()
    await identity.refresh()
    account = await identity
    await setCacheAccount(account?.id ?? null)
    uploads?.close()
    uploads = account ? new PhotoQueue(account.id) : undefined
    await uploads?.restore()
    signedIn = Boolean(account)
    retryAccount = false
    if (justConnected && !account) message = t('could_not_verify_the_connected_account')
  } catch {
    retryAccount = true
    message = connectionHint
  } finally {
    busy = false
    checkingSession = false
  }
}

async function signIn(): Promise<void> {
  if (!isTauri()) {
    message = t('open_hype_recorder_on_your_device_to_sign_in')
    return
  }
  if (!window.RecorderSignIn) {
    message = t('update_webview_for_sign_in')
    return
  }
  busy = true
  message = ''
  try {
    attempt ??= startSignIn()
    await openSignIn(attempt)
  } catch {
    message = t('could_not_open_approval')
  } finally {
    busy = false
  }
}
function cancelSignIn(): void {
  attempt = undefined
  clearSignIn()
  message = ''
}
async function completeSignIn(value: string): Promise<void> {
  if (!attempt || signedIn || redeeming) return
  const decision = signInDecision(value, attempt)
  if (!decision) return
  if (decision === 'cancel') {
    cancelSignIn()
    return
  }
  redeeming = true
  busy = true
  try {
    await exchangeSignIn(decision.code, attempt.verifier, attempt.state)
    cancelSignIn()
    await restoreSession(true)
  } catch (cause) {
    cancelSignIn()
    // A lost exchange response can still have installed the native session cookie.
    await restoreSession()
    if (!signedIn && !retryAccount)
      message = errorMessage(cause, 'could_not_connect_to_hype')
  } finally {
    redeeming = false
    busy = false
  }
}
async function signOut(): Promise<void> {
  await disconnect()
  uploads?.close()
  uploads = undefined
  await setCacheAccount(null)
  account = null
  signedIn = false
  message = ''
}
</script>

<svelte:head><title>{t('hype_recorder')}</title></svelte:head>
<svelte:window ononline={() => uploads?.retry()} />
{#if checkingSession}
  <main
    class="mx-auto grid min-h-svh max-w-lg content-start gap-4 p-4 pt-[max(1rem,env(safe-area-inset-top))]"
    aria-busy="true"
    aria-label={t('connecting')}
  >
    <div class="bg-raised h-12 w-2/3 animate-pulse rounded-xl"></div>
    {#each [0, 1, 2] as item (item)}
      <div class="bg-raised h-24 animate-pulse rounded-xl"></div>
    {/each}
  </main>
{:else if signedIn && uploads && recordCache}
  <div
    style:--queue-space={uploads.jobs.length || uploads.storageError
      ? 'calc(3.5rem + env(safe-area-inset-bottom))'
      : '0px'}
    style:--menu-space="0px"
    style:padding-bottom="calc(var(--queue-space) + var(--menu-space))"
  >
    <main
      class={[
        'mx-auto flex w-full flex-col gap-3 px-4',
        !['globalMap', 'sessionMap'].includes(page.state.recorder?.view ?? '') &&
          'max-w-lg',
        !page.state.recorder && 'pt-[max(0.6rem,env(safe-area-inset-top))]',
        ['map', 'recordMap', 'globalMap', 'sessionMap'].includes(
          page.state.recorder?.view ?? '',
        )
          ? 'h-[calc(100dvh-var(--queue-space)-var(--menu-space))] overflow-hidden'
          : 'min-h-svh',
      ]}
    >
      <SessionWorkspace
        {recordCache}
        {uploads}
        {message}
        {account}
        onSignOut={signOut}
      />
    </main>
    {#if uploads.jobs.length || uploads.storageError}
      <aside
        aria-label={t('photo_uploads')}
        class="bg-panel border-line fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-lg items-center gap-3 border-t px-4 pb-[env(safe-area-inset-bottom)]"
        style:height="var(--queue-space)"
      >
        <span
          class="bg-accent/15 text-accent grid size-8 shrink-0 place-items-center rounded-lg"
        >
          <OptionIcon
            path="M12 15V3m-4 4 4-4 4 4M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"
          />
        </span>
        <div class="min-w-0 flex-1 text-sm font-medium tabular-nums" role="status">
          {uploads.storageError
            ? t('photo_storage_unavailable')
            : uploads.failed.length
              ? t('photo_upload_paused', { count: uploads.failed.length })
              : t('photo_upload_progress', {
                  done: uploads.completed,
                  total: uploads.completed + uploads.jobs.length,
                })}
        </div>
        {#if uploads.jobs.length && !uploads.storageError}
          <progress
            aria-label={t('photo_uploads')}
            class="bg-raised [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-raised [&::-webkit-progress-value]:bg-accent h-1.5 w-[clamp(2rem,15vw,5rem)] shrink-0 appearance-none overflow-hidden rounded-full [&::-webkit-progress-value]:rounded-full motion-safe:[&::-webkit-progress-value]:transition-[width]"
            max={uploads.completed + uploads.jobs.length}
            value={uploads.completed}
          ></progress>
        {/if}
        {#if uploads.failed.length || uploads.storageError}
          <button
            type="button"
            class="text-accent min-h-11 px-2"
            onclick={() =>
              uploads?.storageError ? uploads.restore() : uploads?.retry()}
          >
            {t('retry')}
          </button>
        {/if}
      </aside>
    {/if}
  </div>
{:else}
  <RecorderSignInFrame flyby title={t('recorder')} {message}>
    {#snippet titleArtwork()}
      <RecorderWordmark class="w-full" />
    {/snippet}
    {#if busy}
      <div
        class={[actionShape, 'h-14 animate-pulse bg-[#ff78af]/50']}
        role="status"
        aria-label={t('connecting')}
        aria-busy="true"
      ></div>
    {:else}
      <button
        type="button"
        class={primaryAction}
        style:color="#211326"
        onclick={() =>
          attempt ? cancelSignIn() : retryAccount ? restoreSession() : signIn()}
      >
        {#if attempt || retryAccount}
          {attempt ? t('cancel_sign_in') : t('try_again')}
        {:else}
          <span class="text-start" style:color="inherit">{t('sign_in_with')}</span>
          <span
            style:color="inherit"
            class="ml-auto flex items-center gap-2 border-l border-current/35 pl-4 text-xl leading-none font-black tracking-[0.035em]"
          >
            <CommunityIcon class="size-6 shrink-0" />HYPE
          </span>
        {/if}
      </button>
    {/if}
  </RecorderSignInFrame>
{/if}
