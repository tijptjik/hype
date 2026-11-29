<script lang="ts">
// PRESENTATION
import { researchStackLayout } from './recordStackLayout'
import Thumbnail from './Thumbnail.svelte'
import { longPress } from './longPress'
import type { PhotoAction } from './RecordActions.svelte'
import type { ViewerPhoto } from './PhotoViewer.svelte'
import type { RecorderRecord } from '../../../../src/lib/fieldResearch/recorder'
let {
  mapSize,
  expanded,
  ontoggle,
  records,
  assessmentDecisions,
  projectImageRevision,
  recordAddress,
  onedit,
  onphoto,
  onactions,
}: {
  mapSize: { width: number; height: number }
  expanded: boolean
  ontoggle: (tray: HTMLElement) => void
  records: RecorderRecord[]
  assessmentDecisions: Record<string, boolean | null>
  projectImageRevision?: string | null
  recordAddress: (row: RecorderRecord) => string
  onedit: (id: string) => void
  onactions: (row: RecorderRecord, photo: PhotoAction) => void
  onphoto: (photos: ViewerPhoto[], index: number) => void
} = $props()
const buttons: HTMLButtonElement[] = []
function openPhoto(button: HTMLButtonElement): void {
  const photos = records.flatMap((row, index) =>
    row.thumbnailRevision
      ? [
          {
            button: buttons[index],
            name: row.title || recordAddress(row),
            revision: row.thumbnailRevision,
            feature: {
              id: row.featureId ?? row.id,
              title: row.title || recordAddress(row),
            },
            onrecord: () => onedit(row.id),
            onactions: (onremoved: () => void) =>
              onactions(row, {
                revision: row.thumbnailRevision!,
                name: row.title || recordAddress(row),
                onremoved,
              }),
          },
        ]
      : [],
  )
  onphoto(
    photos,
    photos.findIndex(photo => photo.button === button),
  )
}
let tray: HTMLFieldSetElement
function toggle(): void {
  ontoggle(tray)
}
$effect(() => {
  if (!expanded && tray) tray.scrollTop = 0
})
let layout = $derived(researchStackLayout(records.length, mapSize.width - 24))
// Leave room for the count button and a margin at each map edge.
const visibleHeight = $derived(
  Math.min(layout.height, Math.max(layout.cardHeight, mapSize.height - 64)),
)
</script>
<div class="relative">
  <fieldset
    bind:this={tray}
    aria-label={`${records.length} records at this location`}
    class={[
      'absolute bottom-9 left-1/2 -translate-x-1/2',
      expanded
        ? 'touch-pan-y overflow-x-hidden overflow-y-auto overscroll-contain'
        : 'pointer-events-none overflow-visible',
    ]}
    style:width={`${layout.width}px`}
    style:height={`${visibleHeight}px`}
    ontouchstart={event => {
      if (expanded && layout.height > visibleHeight) event.stopPropagation()
    }}
    onwheel={event => {
      if (expanded && layout.height > visibleHeight) event.stopPropagation()
    }}
  >
    {#each records as row, index (row.id)}
      {@const offset = Math.min(index, 3) * 3}
      <button
        bind:this={buttons[index]}
        type="button"
        aria-label={row.title || recordAddress(row)}
        inert={!expanded && index >= 4}
        class={[
          'bg-panel text-ink absolute top-0 left-0 overflow-hidden rounded-lg border-2 shadow-md transition-[transform,opacity] duration-300 ease-out motion-reduce:transition-none',
          assessmentDecisions[row.id] === true
            ? 'border-green-600'
            : assessmentDecisions[row.id] === false
              ? 'border-red-600'
              : 'border-line',
          expanded || index < 4
            ? 'pointer-events-auto'
            : 'pointer-events-none opacity-0',
        ]}
        style:width={`${layout.cardWidth}px`}
        style:height={`${layout.cardHeight}px`}
        style:transform={expanded
          ? `translate(${layout.positions[index].x}px, ${layout.positions[index].y}px)`
          : `translate(${(layout.width - layout.cardWidth) / 2 + offset}px, ${visibleHeight - layout.cardHeight - offset}px)`}
        style:z-index={records.length - index}
        use:longPress={row.thumbnailRevision
          ? () =>
              onactions(row, {
                revision: row.thumbnailRevision!,
                name: row.title || recordAddress(row),
              })
          : undefined}
        onclick={event => {
          if (!expanded && records.length > 1) toggle()
          else if (row.thumbnailRevision) openPhoto(event.currentTarget)
          else onedit(row.id)
        }}
      >
        <Thumbnail
          revision={row.thumbnailRevision ?? projectImageRevision}
          project={!row.thumbnailRevision}
          class="h-full w-full"
        />
      </button>
    {/each}
  </fieldset>
  <button
    type="button"
    class="border-line bg-panel text-ink grid size-10 place-items-center rounded-full border-2 font-semibold shadow-md"
    aria-label={`${records.length} records at this location`}
    aria-expanded={expanded}
    onclick={toggle}
  >
    {records.length}
  </button>
</div>
