<script lang="ts">
// ICONS
import ExternalLink from 'virtual:icons/lucide/external-link'
import Languages from 'virtual:icons/lucide/languages'
import Upload from 'virtual:icons/lucide/upload'
// COMPONENTS
import { Button } from '#lib/bits/core/index.js'
import { TextInput } from '#lib/bits/custom/form/index.js'
import BrandOptions from './BrandOptions.svelte'
import CatalogueArtworkEditor from './CatalogueArtworkEditor.svelte'
import IdentityCataloguePicker from './IdentityCataloguePicker.svelte'
import WikidataBrandPicker from './WikidataBrandPicker.svelte'
import { prepareBrandLogo, pastedLogo } from './brandLogo.js'
import type { WikidataBrand } from '#lib/api/services/wikidataBrands.js'
import type { IdentityCatalogueContent } from '#lib/locations/identityCatalogue.js'
import LogoDevPicker from '#lib/bits/patterns/forms/identityCatalogue/LogoDevPicker.svelte'
import { selectedCatalogueLogo } from '#lib/locations/identityCatalogue.js'
// I18N
import { getLocaleKey, m } from '#lib/i18n.js'
// BITS
import SearchSelect from '#lib/bits/core/searchSelect/SearchSelect.svelte'
// API
import {
  publishIdentityCatalogue,
  findIdentityCatalogue,
  getIdentityCatalogue,
} from '#lib/api/identityCatalogue.remote.js'
import { getAdminCtx } from '#lib/context/admin.svelte.js'
import { shortLocaleLabel } from '#lib/bits/custom/localeControls/localeControls.js'
import { canonicalContentTag } from '#lib/i18n/contentRecords.js'
import { IdentityCatalogueContentSchema } from '#lib/locations/identityCatalogue.js'
// DOMAIN
import { catalogueDisplayName } from '#lib/locations/cataloguePresentation.js'
// TYPES
import type { IdentityCatalogueRecord } from '#lib/locations/identityCatalogue.js'
let {
  kind,
  value,
  onChange,
  onRefresh,
  refreshPending = false,
  disabled = false,
  inlineLabel,
  organisationId,
  excludeDescendantsOf,
}: {
  kind: 'brand' | 'group'
  value: string | null
  refreshPending?: boolean
  onRefresh?: () => void
  onChange: (id: string | null) => void
  disabled?: boolean
  inlineLabel?: string
  organisationId?: string | null
  excludeDescendantsOf?: string
} = $props()
const admin = getAdminCtx()
const modalId = $props.id()
let modal = $state<HTMLDialogElement>()
let noResults = $state(false)
let submitting = $state(false)
let createFailed = $state(false)
const locales = ['en', 'zh-Hant', 'zh-Hans']
let content = $state<IdentityCatalogueContent>({ i18n: {}, logo: null })
let multilingual = $state(false)
let wikidataId = $state<string>()
let fileInput = $state<HTMLInputElement>()
let uploading = $state(false)
let variantBusy = $state(false)
let uploadError = $state('')
let open = $state(false)
const busy = $derived(submitting || uploading || variantBusy)
const primary = $derived(canonicalContentTag(getLocaleKey()))
const shown = $derived(multilingual ? locales : [primary])
const brandName = $derived(
  content.i18n[primary]?.name.trim() ||
    Object.values(content.i18n).find(row => row.name.trim())?.name ||
    '',
)
const parsed = $derived(IdentityCatalogueContentSchema.safeParse(content))
/** Prepare an image for the new brand without publishing the Location. */
async function upload(
  file?: File,
  source?: NonNullable<WikidataBrand['logo']>,
): Promise<void> {
  if (busy || !open || !canCreate || (!file && !source)) return
  uploading = true
  uploadError = ''
  try {
    const logo = await prepareBrandLogo(file, source, organisationId ?? undefined)
    content = { ...content, ...logo, artwork: { ...content.artwork, ...logo.artwork } }
  } catch (error) {
    uploadError =
      error instanceof Error ? error.message : m.location_brand_unavailable()
  } finally {
    uploading = false
  }
}
const canCreate = $derived(
  kind === 'brand' &&
    !disabled &&
    (admin.view.isSuperAdmin() || Boolean(organisationId)),
)
function startBrand(name: string): void {
  if (!canCreate || !noResults || name !== search.trim()) return
  const locale = canonicalContentTag(getLocaleKey())
  content = {
    logo: null,
    i18n: Object.fromEntries(
      locales.map(tag => [tag, { name: tag === locale ? name : '' }]),
    ),
  }
  createFailed = false
  multilingual = false
  wikidataId = undefined
  uploadError = ''
  open = true
  modal?.showModal()
}
/** Publish an independent revision only after explicit confirmation. The outlet remains a draft. */
async function createBrand(): Promise<void> {
  if (!canCreate || !parsed.success || busy) return
  submitting = true
  createFailed = false
  try {
    const record = await publishIdentityCatalogue({
      id: crypto.randomUUID(),
      kind: 'brand',
      expectedVersion: 0,
      wikidataId,
      organisationId: organisationId ?? undefined,
      content: parsed.data,
    })
    results = [record]
    noResults = false
    onChange(record.id)
    modal?.close()
  } catch {
    createFailed = true
  } finally {
    submitting = false
  }
}
let search = $state(''),
  results = $state<IdentityCatalogueRecord[]>([]),
  failed = $state(false)
let selected = $state<IdentityCatalogueRecord | null>(null)
const label = $derived(
  inlineLabel ??
    (kind === 'brand' ? m.location_catalogue_brand() : m.location_catalogue_group()),
)
const items = $derived(
  (selected && !results.some(row => row.id === selected?.id)
    ? [selected, ...results]
    : results
  ).map(record => ({
    value: record.id,
    label: catalogueDisplayName(record),
    keywords: record.code ?? record.id,
  })),
)
$effect(() => {
  const query = search,
    type = kind,
    excludedGroup = excludeDescendantsOf
  let cancelled = false
  failed = false
  noResults = false
  results = []
  const timer = setTimeout(() => {
    void findIdentityCatalogue({
      kind: type,
      search: query.slice(0, 200),
      isArchived: false,
      excludeDescendantsOf: excludedGroup,
    })
      .then(rows => {
        if (!cancelled) {
          results = rows
          noResults = !!query.trim() && !rows.length
        }
      })
      .catch(() => {
        if (!cancelled) failed = true
      })
  }, 150)
  return () => {
    cancelled = true
    clearTimeout(timer)
  }
})
$effect(() => {
  const id = value
  let cancelled = false
  selected = null
  if (id)
    void getIdentityCatalogue({ id })
      .then(row => {
        if (!cancelled) selected = row
      })
      .catch(() => {
        if (!cancelled) failed = true
      })
  return () => {
    cancelled = true
  }
})
</script>
<svelte:window
  onpaste={event => {
    if (!open || busy || !modal?.open) return
    const file = pastedLogo(event)
    if (file) void upload(file)
  }}
/>
<section class="grid min-w-0 gap-2 text-sm" aria-label={label}>
  <span class="flex min-h-7 items-center gap-1 font-medium"
    >{label}
    {#if kind === 'brand'}
      <a
        aria-label={m.location_catalogue_manage()}
        title={m.location_catalogue_manage()}
        class="text-muted-foreground hover:text-primary rounded p-1"
        target="_blank"
        rel="noopener noreferrer"
        href={`/admin/catalogue${organisationId ? `?organisation=${encodeURIComponent(organisationId)}` : ''}`}
        ><ExternalLink class="size-4" /></a
      >
    {/if}</span
  >
  <SearchSelect
    {label}
    {items}
    value={value ?? ''}
    {disabled}
    inlinePopup={kind === 'group'}
    clearOnOpen
    onCreate={canCreate && noResults ? startBrand : undefined}
    createLabel={m.location_brand_new()}
    onSearch={query => (search = query)}
    onSelect={id => {
      if (id && id !== value) onChange(id)
    }}
  />
  {#if !disabled}
    <div class="flex flex-wrap gap-3 text-xs">
      {#if value && kind === 'brand'}
        <button
          disabled={refreshPending}
          type="button"
          class="underline"
          onclick={() => (onRefresh ? onRefresh() : onChange(value))}
        >
          {refreshPending ? m.location_brand_pending() : m.location_brand_latest()}
        </button>
        {#if !inlineLabel}
          <button type="button" onclick={() => onChange(null)}>
            {m.filters__clear()}
          </button>
        {/if}
      {/if}
      {#if kind === 'group' && value}
        <button type="button" onclick={() => onChange(null)}>
          {m.filters__clear()}
        </button>
      {/if}
    </div>
  {/if}
  {#if failed}
    <p role="alert" class="text-sm">{m.location_brand_unavailable()}</p>
  {/if}
</section>

{#if kind === 'brand'}
  <dialog
    bind:this={modal}
    onclose={() => (open = false)}
    aria-labelledby={modalId}
    oncancel={event => {
      if (busy) event.preventDefault()
    }}
    class="bits-theme bg-panel text-foreground border-border fixed inset-0 m-auto max-h-[90dvh] w-[min(56rem,94vw)] overflow-y-auto rounded-xl border shadow-xl backdrop:bg-black/60"
  >
    <h2 id={modalId} class="border-border border-b p-5 text-lg font-semibold">
      {m.location_brand_new()}
    </h2>
    {#if open && canCreate}
      <div class="grid min-w-0 md:grid-cols-[minmax(0,1fr)_20rem]">
        <section class="grid min-w-0 content-start gap-4 p-5">
          <div class="flex justify-end">
            <button
              type="button"
              class="text-muted-foreground hover:text-primary flex items-center gap-2 rounded-md px-2 py-1 text-sm"
              aria-pressed={multilingual}
              disabled={busy}
              onclick={() => (multilingual = !multilingual)}
            >
              <Languages class="size-4" />{m.locale_controls_multilingual()}
            </button>
          </div>
          {#each shown as locale (locale)}
            <TextInput
              id={modalId + '-' + locale}
              label={multilingual
                ? m.field_name() + ' · ' + shortLocaleLabel(locale)
                : m.field_name()}
              value={content.i18n[locale]?.name ?? ''}
              onValueChange={name => (content.i18n[locale] = { name })}
              inputAttrs={{
                maxlength: 300,
                onkeydown: (event: KeyboardEvent) => {
                  if (event.key === 'Enter') event.preventDefault()
                },
              }}
              isEditing
              disabled={busy}
              variant="resource"
            />
          {/each}
          <input
            type="file"
            hidden
            accept="image/png,image/jpeg,image/webp"
            bind:this={fileInput}
            onchange={event => {
              void upload(event.currentTarget.files?.[0])
              event.currentTarget.value = ''
            }}
          >
          <div>
            <Button
              text="Upload logo"
              iconComponent={Upload}
              style="soft"
              size="sm"
              disabled={busy}
              onClick={() => fileInput?.click()}
            />
            <p class="text-muted-foreground mt-1 text-xs">
              Or paste an image · 512 × 512 minimum
            </p>
          </div>
          {#if uploadError}
            <p role="alert">{uploadError}</p>
          {/if}
          <LogoDevPicker
            name={brandName}
            {organisationId}
            disabled={busy}
            onSelect={(path, domain) => {
              const picked = selectedCatalogueLogo(path, domain)
              content = {
                ...content,
                logo: path,
                logoAttribution: undefined,
                artwork: { ...content.artwork, ...picked.artwork },
              }
            }}
          />
          <WikidataBrandPicker
            bind:value={wikidataId}
            name={brandName}
            disabled={busy}
            onUseLogo={logo => upload(undefined, logo)}
          />
        </section>
        <aside
          class="border-border bg-muted/10 grid min-w-0 content-start gap-5 border-t p-5 md:border-t-0 md:border-l"
        >
          <IdentityCataloguePicker
            kind="group"
            value={content.groupId ?? null}
            disabled={busy}
            onChange={id => (content.groupId = id)}
          />
          <BrandOptions bind:content locales={shown} isEditing {busy} inlinePopup />
        </aside>
      </div>
      <CatalogueArtworkEditor
        bind:content
        bind:pending={variantBusy}
        organisationId={organisationId ?? undefined}
        editable={!submitting && !uploading}
      />
    {/if}
    {#if createFailed}
      <p role="alert">{m.location_brand_unavailable()}</p>
    {/if}
    <div
      class="bg-panel border-border sticky bottom-0 flex justify-end gap-3 border-t p-4"
    >
      <button type="button" disabled={busy} onclick={() => modal?.close()}>
        {m.cancel()}
      </button>
      <button
        type="button"
        class="bg-primary text-primary-foreground rounded-md px-3 py-2 disabled:opacity-50"
        disabled={busy || !canCreate || !parsed.success}
        onclick={createBrand}
      >
        {m.location_brand_create()}
      </button>
    </div>
  </dialog>
{/if}
