<script module lang="ts">
export type PhotoAction = {
  name: string
  revision?: string
  remove?: () => void
  onremoved?: () => void
}
</script>
<script lang="ts">
// COMPONENTS
import { t } from './i18n'
// API
import { recorderEditor } from './api/recorderEditor.remote'
// TYPES
import type {
  RecorderRecord,
  RecorderActionRevision,
} from '../../../../src/lib/fieldResearch/recorder'

let {
  recordAddress,
  onmanage,
  onduplicate,
  ondeletephoto,
  saving,
  pendingPhotos,
}: {
  recordAddress: (row: RecorderRecord) => string
  onmanage: (
    row: RecorderRecord,
    action: 'archive' | 'restore' | 'delete',
    revision: RecorderActionRevision,
  ) => Promise<void>
  onduplicate?: (row: RecorderRecord) => void
  ondeletephoto: (
    row: RecorderRecord,
    photo: string,
    revision: RecorderActionRevision,
  ) => Promise<boolean>
  saving: boolean
  pendingPhotos: ReadonlySet<string>
} = $props()
let actionDialog: HTMLDialogElement
let actionRecord = $state.raw<RecorderRecord>()
let actionRevision = $state.raw<RecorderActionRevision | null>()
let actionLoading = $state(false)
let actionFailure = $state('')
let photo = $state.raw<PhotoAction>()
let generation = 0
let backdropPointer: number | null = null

function onActionBackdrop(event: PointerEvent): boolean {
  if (event.target !== actionDialog) return false
  const rect = actionDialog.getBoundingClientRect()
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  )
}

/** Open actions against the record or photo the contributor actually pressed.
 * @param row Capture shown on the pressed surface. @param target Specific gallery or pending photo.
 * @param revision Editor permissions and version when opened from a record.
 * @returns After resolving permissions on older Recorder servers.
 */
export async function open(
  row: RecorderRecord,
  target?: PhotoAction,
  revision = row.actionRevision,
): Promise<void> {
  if (actionDialog.open || (!row.featureId && !target?.remove)) return
  const token = ++generation
  photo = target
  actionRecord = row
  actionRevision = revision
  actionLoading = !target?.remove && revision === undefined
  actionFailure = ''
  actionDialog.showModal()
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
    actionDialog.animate(
      [{ transform: 'translateY(100%)' }, { transform: 'translateY(0)' }],
      { duration: 180, easing: 'ease-out' },
    )
  // Older servers omit action metadata from the index.
  if (!actionLoading) return
  try {
    const query = recorderEditor(row.id)
    await query.refresh()
    const detail = await query
    if (token === generation && (detail.manageable || detail.editable))
      actionRevision = detail
  } catch {
    if (token === generation) actionFailure = t('load_failed_records')
  } finally {
    if (token === generation) actionLoading = false
  }
}

async function deletePhoto(): Promise<void> {
  const target = photo
  if (!target || !actionRecord || !window.confirm(t('delete_photo_prompt'))) return
  actionDialog.close()
  if (target.remove) target.remove()
  else if (
    !actionRevision ||
    !target.revision ||
    !(await ondeletephoto(actionRecord, target.revision, actionRevision))
  )
    return
  target.onremoved?.()
}
async function manage(action: 'archive' | 'restore' | 'delete'): Promise<void> {
  if (!actionRecord || !actionRevision || actionLoading) return
  if (action === 'delete' && !window.confirm(t('delete_record_prompt'))) return
  actionDialog.close()
  await onmanage(actionRecord, action, actionRevision)
}
</script>
<dialog
  bind:this={actionDialog}
  onpointerdown={event => {
    // The press that opened the menu began on a record. Only a fresh backdrop tap dismisses it.
    backdropPointer = onActionBackdrop(event) ? event.pointerId : null
  }}
  onpointerup={event => {
    if (backdropPointer === event.pointerId && onActionBackdrop(event))
      actionDialog.close()
    backdropPointer = null
  }}
  onpointercancel={() => (backdropPointer = null)}
  onclose={() => (backdropPointer = null)}
  aria-labelledby="action-title"
  class="border-line bg-panel text-ink fixed inset-x-0 top-auto bottom-0 m-0 mx-auto w-full max-w-lg rounded-t-2xl border p-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop:bg-black/60"
>
  <div class="flex items-start justify-between gap-3">
    <h2 id="action-title" class="py-2 text-lg font-semibold">
      {photo?.name ?? (actionRecord ? recordAddress(actionRecord) : '')}
    </h2>
    <button
      type="button"
      class="grid size-11 shrink-0 place-items-center text-xl"
      aria-label={t('close')}
      onclick={() => actionDialog.close()}
    >
      ×
    </button>
  </div>
  {#if actionLoading}
    <div
      role="status"
      aria-label={t('loading_record')}
      class="bg-surface h-32 animate-pulse rounded-xl"
    ></div>
  {:else if photo && (photo.remove || (actionRevision && !actionRecord?.archived))}
    <button
      type="button"
      class="text-danger flex min-h-12 w-full items-center gap-3 disabled:opacity-40"
      disabled={saving || (!!actionRecord && pendingPhotos.has(actionRecord.id))}
      onclick={deletePhoto}
    >
      <svg
        aria-hidden="true"
        class="size-5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.7"
      >
        <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" />
      </svg>{t('delete_record')}
    </button>
  {:else if !photo && actionRecord && actionRevision}
    {@const selectedRecord = actionRecord}
    {#if onduplicate && !actionRecord?.archived}
      <button
        type="button"
        class="flex min-h-12 w-full items-center gap-3 disabled:opacity-40"
        disabled={saving || pendingPhotos.has(selectedRecord.id)}
        onclick={() => {
          actionDialog.close()
          onduplicate?.(selectedRecord)
        }}
      >
        <svg
          aria-hidden="true"
          class="size-5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
        >
          <path d="M8 8h12v12H8zM4 16V4h12" />
        </svg>{t('duplicate_record')}
      </button>
    {/if}
    <button
      type="button"
      class="flex min-h-12 w-full items-center gap-3 disabled:opacity-40"
      disabled={saving || pendingPhotos.has(selectedRecord.id)}
      onclick={() => manage(actionRecord?.archived ? 'restore' : 'archive')}
    >
      <svg
        aria-hidden="true"
        class="size-5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.7"
      >
        <path d="M3 3h18v5H3zM5 8v13h14V8M9 12h6" />
      </svg>{t(actionRecord?.archived ? 'restore_record' : 'archive_record')}
    </button>
    <button
      type="button"
      class="text-danger flex min-h-12 w-full items-center gap-3 disabled:opacity-40"
      disabled={saving || pendingPhotos.has(selectedRecord.id)}
      onclick={() => manage('delete')}
    >
      <svg
        aria-hidden="true"
        class="size-5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.7"
      >
        <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" />
      </svg>{t('delete_record')}
    </button>
    {#if pendingPhotos.has(selectedRecord.id)}
      <p class="text-muted text-sm">{t('finish_source_photos')}</p>
    {/if}
  {:else if actionRecord && !actionFailure}
    <p class="text-muted">
      {t('this_record_is_read_only_published_or_linked_features_are_edited_in_hype')}
    </p>
  {/if}
  {#if actionFailure}
    <p role="alert">{actionFailure}</p>
  {/if}
</dialog>
