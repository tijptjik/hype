<script lang="ts">
// ICONS
import UploadIcon from 'virtual:icons/lucide/image-plus'
import HideIcon from 'virtual:icons/lucide/eye-off'
// BITS
import ProviderOriginalDot from '../forms/localLocationAddress/ProviderOriginalDot.svelte'
import LocaleRow from '#lib/bits/custom/localeControls/LocaleRow.svelte'
import AppearanceText from './AppearanceText.svelte'
import AppearanceLabel from './AppearanceLabel.svelte'
import AppearanceSocials from './AppearanceSocials.svelte'
import { fieldLabelStyles } from '#lib/bits/custom/form/fieldTypography.styles.js'
// I18N
import { shortLocaleLabel } from '#lib/bits/custom/localeControls/localeControls.js'
// DOMAIN
import { appearanceRows } from '#lib/people/appearanceRows.js'
import type { Appearance, Profile } from '#lib/people/model.js'
let {
  person,
  patch = $bindable(),
  images,
  selectedLocales,
  locales,
  editing,
  shared = false,
  processing = $bindable(false),
  open,
  reveal,
}: {
  person: Profile
  patch: Appearance
  images: { id: string; title: string }[]
  selectedLocales: string[]
  locales: string[]
  editing: boolean
  shared?: boolean
  processing?: boolean
  open: boolean
  reveal: () => void
} = $props()

const primary = $derived(shared ? selectedLocales[0] : locales[0])
const rows = $derived(
  appearanceRows(person, patch, shared ? selectedLocales : locales, primary),
)
const labels = { name: 'Title and name', bio: 'Biography' }
let root: HTMLDivElement
const actionClass =
  'text-muted-foreground hover:bg-muted hover:text-primary focus-visible:outline-primary active:bg-muted inline-flex size-9 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 pointer-coarse:size-11'
let picker: HTMLInputElement
let problem = $state('')
let sequence = 0
const portrait = $derived(
  patch.portrait === undefined ? person.portrait : patch.portrait,
)
const preview = $derived(
  patch.upload ||
    (portrait && images.some(i => i.id === portrait)
      ? '/api/images/revisions/' +
        portrait +
        (shared ? '?t=c_fill,h_512,w_512' : '?t=c_fill,h_256,w_256')
      : ''),
)
function clearPortrait(hide = false): void {
  sequence++
  processing = false
  delete patch.upload
  if (hide) patch.portrait = null
  else delete patch.portrait
  problem = ''
}
async function select(file?: File): Promise<void> {
  if (!file) return
  processing = true
  const token = ++sequence
  const owner = patch
  problem = ''
  try {
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 12000000
    )
      throw Error()
    const bitmap = await createImageBitmap(file)
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 768 / Math.max(bitmap.width, bitmap.height))
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = canvas.getContext('2d', { alpha: false })!
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const url = canvas.toDataURL('image/webp', 0.85)
    if (!url.startsWith('data:image/webp;') || url.length > 550000) throw Error()
    if (token === sequence && owner === patch) {
      delete patch.portrait
      patch.upload = url
    }
  } catch {
    if (token === sequence)
      problem = 'Choose a smaller JPEG, PNG or WebP image (up to 12 MB).'
  } finally {
    if (token === sequence) processing = false
  }
}
function paste(event: ClipboardEvent): void {
  const file = event.clipboardData?.files[0]
  if (!file?.type.startsWith('image/') || event.clipboardData?.getData('text/plain'))
    return
  event.preventDefault()
  event.stopPropagation()
  void select(file)
}
</script>
<svelte:window
  onpaste={e => {
    if (
      !editing ||
      !open ||
      e.defaultPrevented ||
      (!shared && !root?.closest('fieldset')?.contains(e.target as Node))
    )
      return
    paste(e)
  }}
/>
<div bind:this={root} class="grid min-w-0 gap-3">
  {#if editing}
    {#snippet textFields(only?: 'name' | 'description')}
      <AppearanceText
        {only}
        {shared}
        {selectedLocales}
        {reveal}
        {person}
        {locales}
        bind:patch
      />
    {/snippet}
    <!-- Match the Profile editor's one-third and two-thirds columns and inset gutters. -->
    <div
      class="grid min-w-0 gap-y-4 md:-mx-6 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]"
    >
      <!-- Each column flows independently so a long biography cannot displace the name. -->
      <div class="grid min-w-0 content-start gap-4 md:px-6">
        <div class="group/value min-w-0">
          <div class="mb-2 flex min-h-7 items-center">
            <span class={fieldLabelStyles}>Portrait</span>
          </div>
          <div class="flex flex-wrap items-center gap-1">
            <button
              type="button"
              class="group/portrait focus-visible:outline-primary inline-flex items-center gap-2 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2"
              aria-label="Choose or paste a portrait"
              data-tooltip="Choose or paste a portrait"
              onclick={() => picker.click()}
            >
              {#if preview}
                <img
                  src={preview}
                  alt=""
                  class={[shared ? 'size-40' : 'size-16', 'rounded-full object-cover']}
                >
              {/if}
              <span
                class={[
                  actionClass,
                  'group-hover/portrait:bg-muted group-hover/portrait:text-primary',
                ]}
              >
                <UploadIcon aria-hidden="true" class="size-[18px]" />
              </span>
            </button>
            <input
              hidden
              type="file"
              accept="image/png,image/jpeg,image/webp"
              bind:this={picker}
              onchange={e => {
                void select(e.currentTarget.files?.[0])
                picker.value = ''
              }}
            >
            {#if preview}
              <button
                class={actionClass}
                aria-label="Hide portrait"
                data-tooltip="Hide portrait"
                type="button"
                onclick={() => clearPortrait(true)}
              >
                <HideIcon aria-hidden="true" class="size-[18px]" />
              </button>
            {/if}
            {#if !shared && (patch.upload || patch.portrait !== undefined)}
              <AppearanceLabel
                label="Portrait"
                portrait={person.portrait && images.some(i => i.id === person.portrait)
                  ? '/api/images/revisions/' + person.portrait + '?t=c_fill,h_256,w_256'
                  : undefined}
                original={person.portrait ? 'Profile portrait unavailable' : ''}
                reset={() => clearPortrait()}
              />
            {/if}
          </div>
          {#if problem}
            <small role="alert">{problem}</small>
          {/if}
        </div>
        {#if shared}
          {@render textFields('name')}
        {/if}
      </div>
      <div
        class="border-border/50 grid min-w-0 content-start gap-4 md:border-l md:px-6"
      >
        {#if shared}
          {@render textFields('description')}
        {/if}
        <div
          class="min-w-0 [&>div>div:first-child]:mb-1 [&>div>div:first-child]:min-h-7"
        >
          <AppearanceSocials {shared} {person} bind:patch {editing} />
        </div>
      </div>
    </div>
    {#if !shared}
      {@render textFields()}
    {/if}
  {:else}
    {#if patch.portrait !== undefined}
      <div class="flex items-center gap-1">
        <span class={fieldLabelStyles}>Portrait</span>
        <span>{patch.portrait ? 'Changed' : 'Hidden'}</span>
        <ProviderOriginalDot
          shared
          profile
          field="Portrait"
          portrait={person.portrait && images.some(i => i.id === person.portrait)
            ? '/api/images/revisions/' + person.portrait + '?t=c_fill,h_256,w_256'
            : undefined}
          original={person.portrait ? 'Profile portrait unavailable' : ''}
        />
      </div>
    {/if}
    <div class="min-w-0">
      {#each rows as row, index (row.field + ':' + row.locale)}
        <LocaleRow
          visible={locales.includes(row.locale)}
          spaced={rows
            .slice(0, index)
            .some(previous => locales.includes(previous.locale))}
        >
          {@const language = shortLocaleLabel(row.locale)}
          {@const label = labels[row.field] + (row.secondary ? ' · ' + language : '')}
          <!-- Keep feature locale gutters aligned with Synopsis. Shared profiles use the portrait gap. -->
          <div
            class={[
              'flex min-w-0 items-baseline text-sm leading-6',
              !shared && 'pl-[15px]',
            ]}
          >
            {#if row.secondary}
              <span
                data-field-locale
                class="text-muted-foreground w-12 shrink-0 pr-2 text-center font-mono text-xs leading-[22px]"
                >{language}</span
              >
            {/if}
            <div
              class={[
                'min-w-0 flex-1 py-1 break-words',
                !shared && 'border border-transparent px-2',
              ]}
              data-appearance-value={row.locale}
              data-appearance-field={row.field}
              lang={row.locale}
            >
              <p class={['whitespace-pre-wrap', row.field === 'name' && 'font-medium']}>
                {row.value || labels[row.field] + ' hidden'}{#if row.changed}
                  <ProviderOriginalDot
                    shared
                    profile
                    field={label}
                    original={row.original}
                  />
                {/if}
              </p>
            </div>
          </div>
        </LocaleRow>
      {/each}
    </div>
    <AppearanceSocials {shared} {person} bind:patch {editing} />
  {/if}
</div>
