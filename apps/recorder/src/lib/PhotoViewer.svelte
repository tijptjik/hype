<script module lang="ts">
export type ViewerPhoto = {
  button: HTMLButtonElement
  name: string
  revision?: string
  feature?: { id: string; title: string }
  useThumbnail?: boolean
  onactions?: (onremoved: () => void) => void
  onrecord?: () => void
}
</script>
<script lang="ts">
import { onDestroy, tick, untrack } from 'svelte'
import { pushState } from '$app/navigation'
import { page } from '$app/state'
import { longPress } from './longPress'
import { readPhotoOriginal } from './thumbnailCache'
import { recorderOrigin } from './hype'
import { t } from './i18n'

let dialog: HTMLDialogElement
let stage: HTMLElement
let source: HTMLImageElement | null = null
class Slide {
  url = $state('')
  aspect = $state(1)
  failed = $state(false)
  original = ''
  controller = new AbortController()
  readonly index: number
  readonly photo: ViewerPhoto
  constructor(index: number, photo: ViewerPhoto) {
    this.index = index
    this.photo = photo
    const thumb = thumbnail(photo)
    if (thumb) {
      this.url = thumb.currentSrc || thumb.src
      if (thumb.naturalHeight) this.aspect = thumb.naturalWidth / thumb.naturalHeight
    }
  }
  dispose(): void {
    this.controller.abort()
    if (this.original) URL.revokeObjectURL(this.original)
  }
}

function thumbnail(photo: ViewerPhoto): HTMLImageElement | null {
  return photo.useThumbnail === false ? null : photo.button.querySelector('img')
}

let slides = $state.raw<Slide[]>([])
let gallery: ViewerPhoto[] = []
let index = $state(0)
let current = $derived(slides.find(slide => slide.index === index))
let feature = $derived(current?.photo.feature)
let editRecord = $derived(current?.photo.onrecord)
let settling = $state(false)
let dragOrigin = 0
let visit = ''
let swipeStart: Point | null = null
let swipeOffset = $state(0)
let changing = Promise.resolve()
let opening = false
let dismissing = false
let afterDismiss: (() => void) | undefined
const transitionName = 'recorder-photo'
let width = $state(0)
let height = $state(0)
let aspect = $derived(current?.aspect ?? 1)
const fittedWidth = $derived(Math.min(width, height * aspect))
const fittedHeight = $derived(fittedWidth / aspect)
let scale = $state(1)
let x = $state(0)
let y = $state(0)
type Point = { x: number; y: number }
const fingers = new Map<number, Point>()
type Tap = Point & { time: number }
let tapStart: Tap | null = null
let previousTap: Tap | null = null

function reset(): void {
  x = 0
  y = 0
  scale = 1
  fingers.clear()
  tapStart = previousTap = null
  swipeStart = null
  swipeOffset = 0
}
function release(): void {
  for (const slide of slides) slide.dispose()
  slides = []
  if (source) source.style.viewTransitionName = ''
  source = null
}
onDestroy(release)

async function transition(change: () => void): Promise<void> {
  const update = async () => {
    change()
    await tick()
  }
  if (
    !document.startViewTransition ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    return update()
  await document.startViewTransition(update).finished
}

async function loadOriginal(slide: Slide, revision: string): Promise<void> {
  const signal = slide.controller.signal
  let objectUrl = ''
  try {
    const loaded = await readPhotoOriginal(
      recorderOrigin + '/api/images/revisions/' + encodeURIComponent(revision),
      signal,
      async blob => {
        const image = new Image()
        objectUrl = URL.createObjectURL(blob)
        image.src = objectUrl
        try {
          await image.decode()
        } catch (cause) {
          // Release a corrupt cached copy before the cache retries from the server.
          URL.revokeObjectURL(objectUrl)
          objectUrl = ''
          throw cause
        }
        return objectUrl
      },
    )
    if (!loaded) throw new Error('Image unavailable')
    signal.throwIfAborted()
    slide.original = objectUrl
    slide.url = objectUrl
  } catch {
    if (objectUrl) URL.revokeObjectURL(objectUrl)
    if (!signal.aborted) slide.failed = true
  }
}

/** Expand a pending photo or request its saved original through Recorder's authenticated transport.
 * @param button Thumbnail trigger. @param name Accessible image name.
 * @param revision Saved image revision. @param onrecord Optional navigation to the owning record.
 * @returns Once the viewer has its own history entry.
 */
export async function open(
  button: HTMLButtonElement,
  name: string,
  revision?: string,
  onrecord?: () => void,
): Promise<void> {
  return openGallery([{ button, name, revision, onrecord }], 0)
}

/** Open an ordered group of thumbnails with one Back entry for the whole gallery.
 * @param photos Photos in display order, including each photo's record action.
 * @param selected Index of the tapped thumbnail.
 * @returns Once the viewer has its own history entry.
 */
export async function openGallery(
  photos: ViewerPhoto[],
  selected: number,
): Promise<void> {
  if (opening || slides.length || dismissing || !photos[selected]) return
  opening = true
  gallery = photos
  index = selected
  visit = crypto.randomUUID()
  try {
    await pushState('', { ...page.state, photoViewer: visit })
  } finally {
    opening = false
  }
}

// Keep the map mounted under the dialog. Back, Forward and the dialog controls all
// use the same history entry; serialize transitions when navigation happens mid-animation.
$effect(() => {
  const id = page.state.photoViewer
  untrack(() => {
    changing = changing.then(async () => {
      if (
        id === visit &&
        id === page.state.photoViewer &&
        gallery[index]?.button.isConnected
      ) {
        if (!slides.length) await show()
      } else if (slides.length) {
        await hide()
        const next = afterDismiss
        afterDismiss = undefined
        dismissing = false
        if (dialog?.isConnected) next?.()
      }
    })
  })
})

// Retain the overlapping slides and their decoded originals as the window advances.
function prepareSlides(): void {
  const next: Slide[] = []
  for (const i of [index, index - 1, index + 1]) {
    if (!gallery[i]) continue
    let slide = slides.find(item => item.index === i)
    if (!slide) {
      slide = new Slide(i, gallery[i])
      if (slide.photo.revision) void loadOriginal(slide, slide.photo.revision)
    }
    next.push(slide)
  }
  for (const slide of slides) if (!next.includes(slide)) slide.dispose()
  slides = next.sort((a, b) => a.index - b.index)
  source = thumbnail(gallery[index])
}

async function show(): Promise<void> {
  reset()
  settling = false
  prepareSlides()
  if (source) source.style.viewTransitionName = transitionName
  await transition(() => {
    if (!dialog?.isConnected || !slides.length) return
    if (source) source.style.viewTransitionName = ''
    dialog.showModal()
    width = stage.clientWidth
    height = stage.clientHeight
  })
}

function close(then?: () => void): void {
  if (dismissing || visit !== page.state.photoViewer) return
  dismissing = true
  afterDismiss = then
  history.back()
}

async function hide(): Promise<void> {
  try {
    await transition(() => {
      dialog?.close()
      if (source) source.style.viewTransitionName = transitionName
    })
  } finally {
    release()
  }
}

function clamp(value: number, limit: number): number {
  return Math.max(-limit, Math.min(limit, value))
}
function transform(factor: number, from: Point, to: Point): void {
  const next = Math.min(8, Math.max(1, scale * factor))
  const ratio = next / scale
  x = clamp(to.x - (from.x - x) * ratio, Math.max(0, (fittedWidth * next - width) / 2))
  y = clamp(
    to.y - (from.y - y) * ratio,
    Math.max(0, (fittedHeight * next - height) / 2),
  )
  scale = next
}
function point(event: PointerEvent): Point {
  const rect = stage.getBoundingClientRect()
  return {
    x: event.clientX - rect.left - width / 2,
    y: event.clientY - rect.top - height / 2,
  }
}
function down(event: PointerEvent): void {
  if (event.button !== 0 || fingers.size >= 2) return
  stage.setPointerCapture(event.pointerId)
  const start = point(event)
  tapStart = !fingers.size && scale > 1 ? { ...start, time: event.timeStamp } : null
  if (!tapStart) previousTap = null
  swipeStart = !fingers.size && gallery.length > 1 && scale === 1 ? start : null
  // Pick up a settling slide exactly where the finger lands.
  dragOrigin =
    swipeStart && settling
      ? (stage.querySelector('[data-current]')?.getBoundingClientRect().left ?? 0) -
        stage.getBoundingClientRect().left
      : 0
  settling = false
  swipeOffset = dragOrigin
  fingers.set(event.pointerId, start)
}
function move(event: PointerEvent): void {
  const before = fingers.get(event.pointerId)
  if (!before) return
  const next = point(event)
  if (tapStart && Math.hypot(next.x - tapStart.x, next.y - tapStart.y) > 10)
    tapStart = previousTap = null
  fingers.delete(event.pointerId)
  const other = fingers.values().next().value
  fingers.set(event.pointerId, next)
  if (swipeStart) {
    const dx = dragOrigin + next.x - swipeStart.x
    swipeOffset =
      Math.abs(dx) > Math.abs(next.y - swipeStart.y) && gallery[index - Math.sign(dx)]
        ? clamp(dx, width)
        : 0
    return
  }
  if (!other) {
    transform(1, before, next)
    return
  }
  const distance = (p: Point) => Math.hypot(p.x - other.x, p.y - other.y)
  const midpoint = (p: Point) => ({ x: (other.x + p.x) / 2, y: (other.y + p.y) / 2 })
  transform(
    distance(next) / Math.max(1, distance(before)),
    midpoint(before),
    midpoint(next),
  )
}
function stepPhoto(delta: number): void {
  const target = index + delta
  if (
    dismissing ||
    !dialog.open ||
    visit !== page.state.photoViewer ||
    !gallery[target]
  )
    return
  settling = true
  index = target
  reset()
  prepareSlides()
}

function endPointer(event: PointerEvent): void {
  if (!fingers.delete(event.pointerId)) return
  const end = point(event)
  // Only a pair of short, nearby single-pointer taps can reset a zoomed photo.
  if (
    event.type === 'pointerup' &&
    tapStart &&
    event.timeStamp - tapStart.time < 350 &&
    Math.hypot(end.x - tapStart.x, end.y - tapStart.y) <= 10
  ) {
    if (
      previousTap &&
      event.timeStamp - previousTap.time < 350 &&
      Math.hypot(end.x - previousTap.x, end.y - previousTap.y) < 22
    )
      reset()
    else previousTap = { ...end, time: event.timeStamp }
  } else previousTap = null
  tapStart = null
  const start = swipeStart
  settling = !!start
  swipeStart = null
  swipeOffset = 0
  if (!start || event.type !== 'pointerup') return
  const dx = end.x - start.x
  if (
    Math.abs(dx) >= Math.min(64, width * 0.18) &&
    Math.abs(dx) > Math.abs(end.y - start.y) * 1.4
  )
    stepPhoto(dx < 0 ? 1 : -1)
}
</script>
<dialog
  data-photo-viewer
  bind:this={dialog}
  aria-label={t('photo_viewer')}
  onkeydown={event => {
    if (
      gallery.length > 1 &&
      (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
    ) {
      event.preventDefault()
      stepPhoto(event.key === 'ArrowLeft' ? -1 : 1)
    }
  }}
  oncancel={event => {
    event.preventDefault()
    void close()
  }}
  class="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-black text-white backdrop:bg-black"
>
  <section
    use:longPress={current?.photo.onactions
      ? () => {
          if (fingers.size < 2) current?.photo.onactions?.(() => close())
        }
      : undefined}
    bind:this={stage}
    bind:clientWidth={width}
    bind:clientHeight={height}
    aria-label={current?.photo.name}
    class="relative size-full touch-none overflow-hidden overscroll-none select-none"
    onpointerdown={down}
    onpointermove={move}
    onlostpointercapture={endPointer}
    onpointerup={endPointer}
    onpointercancel={endPointer}
  >
    {#each slides as slide (slide.index)}
      {@const active = slide.index === index}
      <div
        data-current={active ? '' : undefined}
        aria-hidden={!active}
        class="absolute inset-0 grid place-items-center overflow-hidden"
        class:snap={settling}
        style:transform={`translate3d(${(slide.index - index) * width + swipeOffset}px, 0, 0)`}
      >
        {#if slide.url}
          <img
            src={slide.url}
            alt={slide.photo.name}
            draggable="false"
            class="pointer-events-none object-contain"
            style:view-transition-name={active ? transitionName : undefined}
            style:width={Math.min(width, height * slide.aspect) + 'px'}
            style:height={Math.min(height, width / slide.aspect) + 'px'}
            style:transform={active
              ? `translate(${x}px, ${y}px) scale(${scale})`
              : undefined}
            onload={event => {
              const image = event.currentTarget
              if (image instanceof HTMLImageElement && image.naturalHeight)
                slide.aspect = image.naturalWidth / image.naturalHeight
            }}
          >
        {:else if !slide.failed}
          <div
            aria-hidden="true"
            class="h-2/3 w-full animate-pulse bg-neutral-950 motion-reduce:animate-none"
          ></div>
        {/if}
      </div>
    {/each}
  </section>
  <button
    type="button"
    class="absolute top-[max(0.75rem,env(safe-area-inset-top))] right-3 grid size-11 place-items-center rounded-full bg-black/70 text-2xl"
    aria-label={t('close_photo')}
    onclick={() => close()}
  >
    ×
  </button>
  <div
    class="absolute inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-wrap items-center justify-center gap-2"
  >
    {#if feature}
      {#key feature.id}
        <div class="pointer-events-none flex w-full justify-center px-5">
          <span
            data-feature-caption
            class="max-w-lg rounded-2xl bg-black/75 px-4 py-2 text-center text-base leading-snug font-semibold text-balance text-white backdrop-blur"
          >
            {feature.title}
          </span>
        </div>
      {/key}
    {/if}
    {#if current?.failed}
      <span role="status" class="w-full bg-black/70 text-center text-sm"
        >{t('original_photo_unavailable')}</span
      >
    {/if}
    {#if editRecord}
      <button
        type="button"
        class="min-h-11 rounded-full bg-black/70 px-4"
        onclick={() => close(editRecord)}
      >
        {t('open_record')}
      </button>
    {/if}
  </div>
</dialog>

<style>
@media (prefers-reduced-motion: no-preference) {
  .snap {
    transition: transform 210ms cubic-bezier(0.2, 0.75, 0.2, 1);
  }
}
[data-feature-caption] {
  animation: feature-caption 2.8s both;
}
@keyframes feature-caption {
  0%,
  100% {
    opacity: 0;
  }
  12%,
  78% {
    opacity: 1;
  }
}
@media (prefers-reduced-motion: reduce) {
  [data-feature-caption] {
    animation-timing-function: steps(1, end);
  }
}
</style>
