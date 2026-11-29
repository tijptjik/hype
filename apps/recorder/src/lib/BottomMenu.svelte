<script lang="ts">
// I18N
import { t } from './i18n'
// COMPONENTS
import OptionIcon from './OptionIcon.svelte'
import { selectorIcons } from './selectorIcons'
import Choice from './Choice.svelte'
// PREFERENCES
import {
  preferences,
  setPreferences,
  type RecorderLanguage,
  type RecorderTheme,
} from './preferences.svelte'
let {
  account = null,
  onSignOut,
}: {
  account?: { name: string | null; image?: string | null; email?: string | null } | null
  onSignOut?: () => Promise<void>
} = $props()
let open = $state(false)
let avatarFailed = $state(false)
$effect(() => {
  account?.image
  avatarFailed = false
})
let signingOut = $state(false)
let failure = $state('')
let dialog: HTMLDialogElement
$effect(() => {
  if (open && !dialog.open) dialog.showModal()
  else if (!open && dialog.open) dialog.close()
})
async function signOut(): Promise<void> {
  if (!onSignOut || signingOut) return
  signingOut = true
  failure = ''
  try {
    await onSignOut()
    open = false
  } catch {
    failure = t('could_not_sign_out_check_your_connection_and_try_again')
  } finally {
    signingOut = false
  }
}
</script>

<nav aria-label={t('main_menu')} class="shrink-0">
  <button
    type="button"
    aria-label={t('user')}
    onclick={() => (open = true)}
    aria-haspopup="dialog"
    class="text-muted grid size-12 place-items-center rounded-xl"
  >
    {#if account?.image && !avatarFailed}
      <img
        src={account.image}
        alt=""
        onerror={() => (avatarFailed = true)}
        class="size-10 rounded-full object-cover"
      >
    {:else}
      <svg
        aria-hidden="true"
        width="26"
        height="26"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.7"
      >
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
      </svg>
    {/if}
  </button>
</nav>

<dialog
  bind:this={dialog}
  closedby="any"
  onclose={() => (open = false)}
  class="border-line bg-panel text-ink m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-2xl border p-6 backdrop:bg-black/60"
  aria-labelledby="account-title"
>
  <div class="flex items-center justify-between gap-3">
    <h2 id="account-title" class="text-xl font-semibold">{t('account')}</h2>
    <button
      type="button"
      onclick={() => (open = false)}
      class="border-line bg-surface text-ink grid size-12 shrink-0 place-items-center rounded-xl border"
      aria-label={t('close_account')}
    >
      <svg
        aria-hidden="true"
        class="size-5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
      >
        <path d="m6 6 12 12M18 6 6 18" />
      </svg>
    </button>
  </div>
  <div class="my-3 flex items-center gap-4">
    {#if account?.image && !avatarFailed}
      <img
        src={account.image}
        alt=""
        onerror={() => (avatarFailed = true)}
        class="size-16 shrink-0 rounded-full object-cover"
      >
    {/if}
    <div class="min-w-0">
      <p class="text-lg break-words">
        {account?.name || account?.email || t('hype_contributor')}
      </p>
      {#if account?.email && account.email !== account.name}
        <p class="text-muted break-words">{account.email}</p>
      {/if}
    </div>
  </div>
  <div class="border-line mt-6 grid gap-5 border-t pt-5">
    <div class="grid gap-2">
      <span aria-hidden="true" class="text-muted flex items-center gap-2 text-sm"
        ><OptionIcon path={selectorIcons.appearance} />{t('appearance')}</span
      >
      <Choice
        iconsOnly
        label={t('appearance')}
        value={preferences.theme}
        options={[
          {
            value: 'breadline-light',
            label: t('light_milque'),
            path: selectorIcons.sun,
          },
          { value: 'hype-dark', label: t('dark_nebula'), path: selectorIcons.moon },
        ]}
        onchange={value => setPreferences(value as RecorderTheme)}
      />
    </div>
    <label class="text-muted grid gap-2 text-sm"
      ><span class="flex items-center gap-2"
        ><OptionIcon path={selectorIcons.translate} />{t('language')}</span
      >
      <select
        data-recorder-select
        aria-label={t('language')}
        value={preferences.language}
        onchange={event =>
          setPreferences(
            preferences.theme,
            event.currentTarget.value as RecorderLanguage,
          )}
        class="border-line bg-surface text-ink min-h-12 rounded-xl border px-3 pr-11"
      >
        <option value="en">{t('english')}</option>
        <option value="zh-Hant" lang="zh-Hant">繁體中文</option>
        <option value="zh-Hans" lang="zh-Hans">简体中文</option>
      </select>
    </label>
  </div>
  <button
    type="button"
    disabled={signingOut || !onSignOut}
    onclick={signOut}
    class="bg-accent text-on-accent mt-5 min-h-12 w-full rounded-xl px-4 font-semibold disabled:opacity-50"
  >
    {t('sign_out')}
  </button>
  {#if failure}
    <p role="alert" class="text-danger mt-3">{failure}</p>
  {/if}
</dialog>
