<script lang="ts">
// ICONS
import ImageIcon from 'virtual:icons/lucide/image'
import Trash from 'virtual:icons/lucide/trash-2'
import Link from 'virtual:icons/lucide/link'
import Upload from 'virtual:icons/lucide/upload'
// BITS
import { Button } from '#lib/bits/core/index.js'
// API
import { uploadArtworkFile } from './brandLogo.js'
import { CATALOGUE_ARTWORK_ROLES } from '#lib/locations/catalogueArtwork.js'
// TYPES
import type { IdentityCatalogueContent } from '#lib/locations/identityCatalogue.js'
let {
  content = $bindable(),
  editable,
  pending = $bindable(false),
  organisationId,
}: {
  content: IdentityCatalogueContent
  editable: boolean
  pending?: boolean
  organisationId?: string
} = $props()
let slot = $state('logo'),
  background = $state('#ffffff'),
  sourceUrl = $state(''),
  custom = $state(false),
  failure = $state('')
let fileInput = $state<HTMLInputElement>()
let code = $state('')
const role = $derived(custom ? code : slot)
$effect(() => {
  if (!custom && content.artwork?.[slot]) {
    const next = CATALOGUE_ARTWORK_ROLES.find(item => !content.artwork?.[item.slot])
    if (next) slot = next.slot
    else custom = true
  }
})
/** Convert a selected source image to the existing bounded PNG upload contract. @param file Selected file, or omit to import a direct image URL. @returns Upload completion. */
async function upload(file?: File): Promise<void> {
  if (pending || !editable) return
  const slot = role
  const draft = content
  pending = true
  failure = ''
  try {
    if (!/^(?:logo|marker)(?:-[a-z0-9]+(?:-[a-z0-9]+)*)?$/.test(slot))
      throw new Error('Use logo, logo-full, logo-mark, marker, or a theme variant.')
    if (content.artwork?.[slot])
      throw new Error(
        'Remove the existing variant before replacing it; its saved revision remains in history.',
      )
    if (
      sourceUrl &&
      (!URL.canParse(sourceUrl) ||
        !/^https?:\/\//i.test(sourceUrl) ||
        sourceUrl.length > 2000)
    )
      throw new Error('Enter a complete source URL.')
    if (!file) {
      const response = await fetch(sourceUrl, {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(15000),
      })
      if (!response.ok) throw new Error('Image unavailable. Upload a file instead.')
      file = new File([await response.blob()], 'variant')
    }
    const { logo, sourceWidth, sourceHeight } = await uploadArtworkFile(
      file,
      background,
      organisationId,
    )
    if (content !== draft) return
    content = {
      ...content,
      ...(slot === 'logo' ? { logo, logoAttribution: undefined } : {}),
      artwork: {
        ...content.artwork,
        [slot]: {
          src: logo,
          background,
          status: 'approved',
          format: 'png',
          ...(slot === 'logo-full' || slot.startsWith('logo-full-')
            ? { composition: 'full-logo' as const }
            : slot === 'logo-mark' || slot.startsWith('logo-mark-')
              ? { composition: 'brand-mark' as const }
              : {}),
          sourceWidth,
          sourceHeight,
          ...(sourceUrl ? { sourceUrl } : {}),
        },
      },
    }
    sourceUrl = ''
    code = ''
  } catch (error) {
    failure = error instanceof Error ? error.message : 'Could not upload artwork'
  } finally {
    pending = false
    if (fileInput) fileInput.value = ''
  }
}
</script>
<section class="border-border border-b p-5" aria-label="Logo library">
  <h3 class="flex items-center gap-2 font-semibold">
    <ImageIcon class="size-5" />Logo library
  </h3>
  <div class="mt-4 grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3">
    {#each Object.entries(content.artwork ?? {}) as [key, asset] (key)}
      <article class="border-border rounded-lg border p-3" data-artwork-slot={key}>
        <img
          src={asset.src}
          alt={CATALOGUE_ARTWORK_ROLES.find(role => role.slot === key)?.label ??
            key.replaceAll('-', ' ')}
          class="mx-auto size-24 rounded-lg object-contain"
          style:background={asset.background}
        >
        <div class="mt-2 flex flex-wrap items-baseline gap-2">
          <p class="text-sm font-medium break-words">
            {CATALOGUE_ARTWORK_ROLES.find(role => role.slot === key)?.label ??
              key.replaceAll('-', ' ')}
          </p>
          {#if asset.format}
            <span class="text-muted-foreground text-[10px] uppercase"
              >{asset.format}</span
            >
          {/if}
        </div>
        {#if asset.sourceUrl}
          <a
            href={asset.sourceUrl}
            target="_blank"
            rel="noreferrer"
            class="text-primary text-xs underline"
            aria-label={`Open source for ${key}`}
            title="Open artwork source"
            ><Link class="size-4" /><span class="sr-only"
              >Open source for {key}</span
            ></a
          >
        {/if}
        {#if editable}
          <label class="mt-2 grid gap-1 text-xs">
            Artwork type
            <select
              class="border-border bg-surface rounded border p-1"
              disabled={pending}
              aria-label={`Artwork type for ${key}`}
              value={asset.composition ?? ''}
              onchange={event => {
                const composition = event.currentTarget.value
                const updated = { ...asset }
                if (composition === 'brand-mark' || composition === 'full-logo')
                  updated.composition = composition
                else delete updated.composition
                content = {
                  ...content,
                  artwork: { ...content.artwork, [key]: updated },
                }
              }}
            >
              <option value="">Unclassified</option>
              <option value="full-logo">Full logo</option>
              <option value="brand-mark">Brand mark</option>
            </select>
          </label>
        {:else if asset.composition}
          <p class="mt-1 text-xs">
            {asset.composition === 'brand-mark' ? 'Brand mark' : 'Full logo'}
          </p>
        {/if}
        {#if editable}
          <div class="mt-2 flex flex-wrap gap-2 text-xs">
            <button
              type="button"
              disabled={pending}
              aria-label={`Remove ${key}`}
              title={`Remove ${key}`}
              class="text-destructive rounded p-2"
              onclick={() => {
                const artwork = { ...content.artwork }
                delete artwork[key]
                content = {
                  ...content,
                  ...(key === 'logo' && content.logo === asset.src
                    ? { logo: null, logoAttribution: undefined }
                    : {}),
                  artwork,
                }
              }}
            >
              <Trash class="size-4" />
            </button>
          </div>
        {/if}
      </article>
    {/each}
  </div>
  {#if editable}
    <div class="mt-4 grid gap-3 sm:grid-cols-2">
      <label class="grid gap-1 text-xs"
        >Add variant
        <select
          aria-label="Add variant"
          class="border-border bg-surface h-10 rounded-md border px-2"
          disabled={pending}
          value={custom ? 'custom' : slot}
          onchange={event => {
            const value = event.currentTarget.value
            custom = value === 'custom'
            if (!custom) slot = value
          }}
        >
          {#each CATALOGUE_ARTWORK_ROLES as item (item.slot)}
            <option value={item.slot} disabled={!!content.artwork?.[item.slot]}>
              {item.label}
            </option>
          {/each}
          <option value="custom">Custom variant</option>
        </select></label
      >
      {#if custom}
        <label class="grid gap-1 text-xs"
          >Custom code<input
            class="border-border bg-surface h-10 rounded-md border px-2"
            maxlength="100"
            bind:value={code}
            disabled={pending}
            placeholder="logo-dark"
          ></label
        >
      {/if}
      <label class="grid gap-1 text-xs"
        >Solid background<input
          type="color"
          bind:value={background}
          disabled={pending}
        ></label
      >
      <label class="grid gap-1 text-xs"
        >Source URL<input
          type="url"
          class="border-border bg-surface rounded border p-2"
          bind:value={sourceUrl}
          disabled={pending}
        ></label
      >
      <div class="flex flex-wrap items-end gap-2">
        <input
          type="file"
          hidden
          bind:this={fileInput}
          accept="image/png,image/jpeg,image/webp"
          disabled={pending}
          onchange={event => {
            const file = event.currentTarget.files?.[0]
            if (file) void upload(file)
          }}
        >
        <Button
          text="Upload artwork"
          iconComponent={Upload}
          size="sm"
          style="soft"
          disabled={pending || !role}
          onClick={() => fileInput?.click()}
        />
        <Button
          text="Import image URL"
          iconComponent={Link}
          size="sm"
          style="ghost"
          disabled={pending || !sourceUrl || !role}
          onClick={() => void upload()}
        />
      </div>
      <p class="text-muted-foreground text-xs sm:col-span-2">
        Upload a file with an optional source credit, or import a direct image URL.
        Minimum 512 × 512, up to 8 MB.
      </p>
    </div>
  {/if}
  {#if failure}
    <p role="alert" class="text-error mt-2 text-sm">{failure}</p>
  {/if}
</section>
