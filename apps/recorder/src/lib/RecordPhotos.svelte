<script lang="ts">
// I18N
import { t } from './i18n'
// API
import { longPress } from './longPress'
import type { PhotoAction } from './RecordActions.svelte'
import PhotoViewer from './PhotoViewer.svelte'
import Thumbnail from './Thumbnail.svelte'
import OptionIcon from './OptionIcon.svelte'
// DOMAIN
import {
  recorderPhotoLimit,
  recorderPhotoTypes,
} from '../../../../src/lib/fieldResearch/recorderPhotos'
// TYPES
import type { PendingPhoto } from './recordDraft'

let {
  photos = $bindable(),
  revisions,
  editable,
  onactions,
  busy,
}: {
  photos: PendingPhoto[]
  revisions: string[]
  onactions: (target: PhotoAction) => void
  editable: boolean
  busy: boolean
} = $props()
let camera = $state<HTMLInputElement>()
let gallery = $state<HTMLInputElement>()
let strip = $state<HTMLDivElement>()
let viewer: PhotoViewer
const cameraIcon = 'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0'
let issue = $state('')
const count = $derived(revisions.length + photos.length)

function capture(input: HTMLInputElement): void {
  issue = ''
  for (const file of input.files ?? []) {
    if (
      !recorderPhotoTypes.includes(file.type) ||
      !file.size ||
      file.size > recorderPhotoLimit
    ) {
      issue = t('unsupported_photo')
      continue
    }
    photos = [...photos, { id: crypto.randomUUID(), file }]
  }
  input.value = ''
}

function photoAction(index: number): PhotoAction {
  const revision = revisions[index]
  if (revision) return { revision, name: t('saved_photo', { number: index + 1 }) }
  const pending = photos[index - revisions.length]
  return {
    name: t('photo_preview', { number: index - revisions.length + 1 }),
    remove: () => {
      photos = photos.filter(item => item.id !== pending.id)
    },
  }
}

function showPhoto(selected: number): void {
  if (!strip) return
  const buttons = strip.querySelectorAll<HTMLButtonElement>(
    'button[aria-haspopup="dialog"]',
  )
  const entries = Array.from(buttons, (button, index) => {
    const target = photoAction(index)
    return {
      button,
      revision: revisions[index],
      name: target.name,
      onactions: (onremoved: () => void) => {
        if (!busy) onactions({ ...target, onremoved })
      },
    }
  })
  void viewer.openGallery(entries, selected)
}

function preview(node: HTMLImageElement, file: File): { destroy(): void } {
  const url = URL.createObjectURL(file)
  node.style.opacity = '0'
  node.onload = () => {
    node.style.opacity = '1'
    node.closest('.animate-pulse')?.classList.remove('animate-pulse')
  }
  node.onerror = () => {
    node.style.opacity = '0'
  }
  node.src = url
  return { destroy: () => URL.revokeObjectURL(url) }
}
</script>

{#if editable || revisions.length}
  <section aria-label={t('photos')} class="grid min-w-0 gap-2">
    {#if revisions.length || photos.length}
      <div
        bind:this={strip}
        class="grid min-w-0 grid-flow-col justify-start gap-1.5 overflow-x-auto"
        style:grid-auto-columns={count > 4
          ? 'min(7rem, 26%)'
          : 'min(7rem, calc((100% - 1.125rem) / 4))'}
      >
        {#each revisions as revision, index (revision)}
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={t('view_photo', {
              name: t('saved_photo', { number: index + 1 }),
            })}
            use:longPress={() => {
              if (!busy) onactions(photoAction(index))
            }}
            onclick={() => showPhoto(index)}
          >
            <Thumbnail
              class="bg-surface aspect-square w-full rounded-lg object-cover"
              {revision}
              alt={t('saved_photo', { number: index + 1 })}
            />
          </button>
        {/each}
        {#each photos as photo, index (photo.id)}
          <div
            class="border-line bg-raised relative aspect-square animate-pulse overflow-hidden rounded-lg border"
          >
            <button
              type="button"
              class="block size-full"
              aria-haspopup="dialog"
              aria-label={t('view_photo', {
                name: t('photo_preview', { number: index + 1 }),
              })}
              use:longPress={() => {
                if (!busy) onactions(photoAction(revisions.length + index))
              }}
              onclick={() => showPhoto(revisions.length + index)}
            >
              <img
                use:preview={photo.file}
                class="bg-surface size-full object-cover"
                alt={t('photo_preview', { number: index + 1 })}
              >
            </button>
            <button
              type="button"
              disabled={busy}
              class="absolute top-0 right-0 grid size-11 place-items-center bg-black/50 text-white"
              aria-label={t('remove_photo', { number: index + 1 })}
              onclick={() => (photos = photos.filter(item => item.id !== photo.id))}
            >
              ×
            </button>
          </div>
        {/each}
      </div>
    {/if}
    {#if editable}
      <input
        hidden
        bind:this={camera}
        type="file"
        accept="image/*"
        capture="environment"
        disabled={busy}
        onchange={event => capture(event.currentTarget)}
      >
      <input
        hidden
        bind:this={gallery}
        type="file"
        accept="image/*"
        multiple
        disabled={busy}
        onchange={event => capture(event.currentTarget)}
      >
      <div class="flex flex-wrap justify-start gap-2">
        <button
          type="button"
          class="bg-accent inline-flex min-h-11 items-center gap-2 rounded-xl border border-transparent px-3 font-medium text-white"
          disabled={busy}
          onclick={() => camera?.click()}
        >
          <OptionIcon path={cameraIcon} /> {t('take_photo')}
        </button>
        <button
          type="button"
          class="border-line bg-panel text-ink inline-flex min-h-11 items-center gap-2 rounded-xl border px-3 font-medium"
          disabled={busy}
          onclick={() => gallery?.click()}
        >
          <OptionIcon
            path="M3 4h18v16H3zm0 13 6-6 4 4 3-3 5 5M17 8a1 1 0 1 1-2 0 1 1 0 0 1 2 0"
          /> {t('upload_photo')}
        </button>
      </div>
    {/if}
    {#if issue}
      <p role="alert" class="text-danger">{issue}</p>
    {/if}
  </section>
{/if}

<PhotoViewer bind:this={viewer} />
