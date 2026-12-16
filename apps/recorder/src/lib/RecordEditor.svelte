<script lang="ts">
// SVELTE
import type { Snippet } from 'svelte'
import { onDestroy, untrack } from 'svelte'
import { prefersReducedMotion } from 'svelte/motion'
import { fly } from 'svelte/transition'
import { beforeNavigate } from '$app/navigation'
// I18N
import { t, errorMessage } from './i18n'
// COMPONENTS
import Choice from './Choice.svelte'
import { optionLabel } from './optionLabel'
import OptionIcon from './OptionIcon.svelte'
import { propertyOptionIcon } from '../../../../src/lib/properties/optionIcons'
import { longPress } from './longPress'
import type { PhotoAction } from './RecordActions.svelte'
import RecordPhotos from './RecordPhotos.svelte'
import RecordField from './RecordField.svelte'
import { rangeText } from '../../../../src/lib/properties/range'
// API
import { accessLost, type RecordCache } from './recordCache'
import { recorderEditor, saveRecorder } from './api/recorderEditor.remote'
import type { PhotoQueue } from './photoQueue.svelte'
// TYPES
import type {
  RecorderRecord,
  RecorderActionRevision,
} from '../../../../src/lib/fieldResearch/recorder'
import type { PendingPhoto, RecordDraft } from './recordDraft'
import type {
  RecorderEditor,
  RecorderStatus,
} from '../../../../src/lib/fieldResearch/recorderEditor'
let {
  id,
  sessionId,
  recordCache,
  draft,
  onsaved,
  identity,
  summaryRecord,
  onactions,
  actionBusy,
  removedPhoto,
  onleave,
  ondirty,
  uploads,
  archived = false,
}: {
  id: string
  sessionId: string
  recordCache: RecordCache
  uploads: PhotoQueue
  archived?: boolean
  onactions: (photo?: PhotoAction, revision?: RecorderActionRevision | null) => void
  actionBusy: boolean
  removedPhoto?: RecorderEditor
  summaryRecord?: RecorderRecord
  identity: Snippet<[string]>
  onsaved: (id: string) => void
  draft?: RecordDraft
  onleave?: (id: string, draft: RecordDraft | null) => void
  ondirty?: (dirty: boolean) => void
} = $props()
let record = $state<RecorderEditor | null>(null)
let loading = $state(true)
let busy = $state(false)
let failure = $state('')
let saved = $state('')
let detailsOpen = $state(false)
const words = new Intl.Segmenter(undefined, { granularity: 'word' })
let wordCount = $derived.by(() => {
  let count = 0
  for (const part of words.segment(record?.description ?? ''))
    if (part.isWordLike) count++
  return count
})
let statusOpen = $state(false)
let fieldsOpen = $state(true)
let photos = $state<PendingPhoto[]>([])

let request = 0
let accessDenied = false
function snapshot(record: RecorderEditor): string {
  return JSON.stringify({
    title: record.title,
    annotation: record.annotation ?? '',
    description: record.description ?? '',
    status: record.status,
    values: record.values,
  })
}
let savedText = $derived(
  saved
    ? (JSON.parse(saved) as Pick<
        RecorderEditor,
        'title' | 'description' | 'annotation'
      >)
    : null,
)
let fieldsDirty = $derived(record !== null && snapshot(record) !== saved)
let dirty = $derived(fieldsDirty || photos.length > 0)
let selectedType = $derived(
  record?.types.find(type => type.id === record?.status.featureType),
)
/** Use the Object or Place symbol for the type's underlying kind.
 * @param type Configured feature type. @returns Recorder outline on the 24-pixel icon grid.
 */
function typeIcon(type?: { kind?: string }): string {
  if (type?.kind === 'place')
    return 'M12 21s7-7 7-12a7 7 0 1 0-14 0c0 5 7 12 7 12Zm0-15a3 3 0 1 1 0 6 3 3 0 0 1 0-6'
  return 'm12 3 9 5v8l-9 5-9-5V8l9-5Zm0 9v9M3 8l9 4 9-4'
}
const booleanFields: {
  key: Exclude<keyof RecorderStatus, 'featureType'>
  label: string
  yes: string
  no: string
  icon: string
}[] = [
  {
    key: 'isVisitable',
    label: t('visitable'),
    yes: t('visitable'),
    no: t('not_visitable'),
    icon: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  },
  {
    key: 'isIntangible',
    label: t('tangibility'),
    yes: t('intangible'),
    no: t('tangible'),
    icon: 'M3 14h3l4-3h5a2 2 0 0 1 0 4h-4m5 0 4-3a2 2 0 0 1 2 3l-7 5H9l-4-2H3zM10 3h7v6h-7z',
  },
  {
    key: 'isDraft',
    label: t('draft'),
    yes: t('draft'),
    no: t('not_draft'),
    icon: 'm16 3 5 5-12 12-6 1 1-6L16 3Zm-2 2 5 5',
  },
  {
    key: 'isPendingReview',
    label: t('queue_for_review'),
    yes: t('queue_for_review'),
    no: t('not_queued'),
    icon: 'M9 6h12M9 12h12M9 18h12M2 6l2 2 3-4M2 12l2 2 3-4M2 18l2 2 3-4',
  },
]
$effect(() => {
  ondirty?.(dirty || busy)
})
onDestroy(() => {
  onleave?.(
    record?.id ?? id,
    dirty && record
      ? {
          record: structuredClone($state.snapshot(record)),
          saved,
          photos: $state.snapshot(photos),
        }
      : null,
  )
  request++
  ondirty?.(false)
})
beforeNavigate(event => {
  if (busy || (dirty && !window.confirm(t('discard_unsaved_record_changes'))))
    event.cancel()
})
$effect(() => {
  const recordId = id
  untrack(() => {
    void load(recordId)
  })
})
async function load(recordId: string): Promise<void> {
  if (draft && !record && !accessDenied) {
    record = structuredClone(draft.record)
    photos = draft.photos
    saved = draft.saved
    loading = false
  }
  const token = ++request
  let acceptCached = !accessDenied && !record && Boolean(summaryRecord)
  if (acceptCached) {
    void recordCache.readEditor(sessionId, recordId).then(initial => {
      if (token !== request || !acceptCached || !initial || initial.id !== recordId)
        return
      record = initial
      saved = snapshot(initial)
      loading = false
    })
  }
  loading = !record
  failure = ''
  try {
    const query = recorderEditor(recordId)
    await query.refresh()
    const result = await query
    if (token !== request) return
    acceptCached = false
    if (record && result.version < record.version) return
    accessDenied = false
    recordCache.saveEditor(sessionId, recordId, result)
    if (record && saved !== snapshot(record)) {
      record.editable = result.editable
      record.manageable = result.manageable
      if (snapshot(result) === saved) {
        record.revisionId = result.revisionId
        record.version = result.version
        record.modifiedAt = result.modifiedAt
        record.photoRevisions = result.photoRevisions
      }
    } else if (!record || JSON.stringify(record) !== JSON.stringify(result)) {
      record = structuredClone(result)
      saved = snapshot(result)
    }
  } catch (cause) {
    if (token !== request) return
    if (accessLost(cause)) {
      accessDenied = true
      acceptCached = false
      recordCache.saveEditor(sessionId, recordId, null)
      record = null
      photos = []
      saved = ''
    }
    failure = t('could_not_open_this_record_check_your_connection_and_session_access')
  } finally {
    if (token === request) loading = false
  }
}
function openActions(photo?: PhotoAction): void {
  if (!busy && !actionBusy)
    onactions(
      photo,
      record
        ? record.manageable || record.editable
          ? record
          : null
        : summaryRecord?.actionRevision,
    )
}
// Advance the edit fence after a photo-only revision without overwriting unsaved fields.
$effect(() => {
  const upload = uploads.lastResult
  const result =
    removedPhoto?.id === id &&
    (!upload || upload.id !== id || removedPhoto.version >= upload.version)
      ? removedPhoto
      : upload
  if (
    record &&
    result?.id === id &&
    result.version > record.version &&
    snapshot(result) === saved
  ) {
    record.revisionId = result.revisionId
    record.modifiedAt = result.modifiedAt
    record.version = result.version
    record.photoRevisions = result.photoRevisions
  }
})
async function save(event: SubmitEvent): Promise<void> {
  event.preventDefault()
  if (!record || busy || !record.editable || !dirty) return
  busy = true
  failure = ''
  try {
    if (fieldsDirty) {
      // A refresh started before this save must not replace its acknowledgement.
      request++
      record = await saveRecorder({
        id: record.id,
        revisionId: record.revisionId,
        version: record.version,
        modifiedAt: record.modifiedAt,
        ...((record.annotation ?? '') !== savedText?.annotation && {
          annotationEdit: {
            previous: savedText?.annotation ?? '',
            value: record.annotation ?? '',
          },
        }),
        ...(record.title !== savedText?.title && { title: record.title }),
        ...(record.description !== savedText?.description && {
          description: record.description,
        }),
        status: record.status,
        values: record.values,
      })
      recordCache.saveEditor(sessionId, id, record)
      saved = snapshot(record)
    }
    await uploads.enqueue(id, photos)
    photos = []
    onsaved(id)
  } catch (cause) {
    failure = errorMessage(
      cause,
      'could_not_save_your_changes_are_still_here_try_again',
    )
  } finally {
    busy = false
  }
}
function summary(field: RecorderEditor['fields'][number]): string {
  const value = record?.values[field.id]
  if (value == null || value === '') return ''
  if (field.dataType === 'boolean') return value ? t('yes') : t('no')
  if (field.component === 'PhoneField') {
    try {
      const phones = JSON.parse(String(value))
      if (Array.isArray(phones)) return phones.join(', ')
    } catch {
      /* Retain legacy phone text. */
    }
  }
  if (field.dataType === 'link') {
    try {
      return JSON.parse(String(value))
        .items.map(
          (item: { label: { en?: string }; url: string }) => item.label.en || item.url,
        )
        .join(', ')
    } catch {
      return ''
    }
  }
  if (field.dataType === 'dateRange' || field.dataType === 'timeRange')
    return rangeText(field, String(value))
  const label = (id: string) => {
    const option = field.values?.find(item => item.id === id)
    return option ? optionLabel(option) : id
  }
  return Array.isArray(value) ? value.map(label).join(', ') : label(String(value))
}
</script>
<svelte:window
  onbeforeunload={event => {
    if (dirty) event.preventDefault()
  }}
/>
{#if record || (loading && summaryRecord)}
  <fieldset
    aria-label={t('record_actions', {
      record: record?.title || summaryRecord?.title || id,
    })}
    tabindex="-1"
    use:longPress={() => openActions()}
    class="px-1 py-2 select-none"
  >
    {@render identity(savedText?.title ?? record?.title ?? summaryRecord?.title ?? '')}
  </fieldset>
{/if}
{#if loading}
  <div
    role="status"
    aria-label={t('loading_record')}
    aria-busy="true"
    class="grid gap-3"
  >
    {#if !summaryRecord}
      <div aria-hidden="true" class="grid gap-2 px-1 py-2 motion-safe:animate-pulse">
        <div class="bg-surface h-6 w-2/3 rounded"></div>
        <div class="bg-surface h-4 w-24 rounded"></div>
      </div>
    {/if}
    {#if summaryRecord?.thumbnailRevision}
      <div
        aria-hidden="true"
        class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,5.5rem),1fr))] gap-1.5 motion-safe:animate-pulse"
      >
        {#each summaryRecord.photoRevisions?.length
          ? summaryRecord.photoRevisions
          : [summaryRecord.thumbnailRevision] as revision (revision)}
          <div class="bg-surface aspect-square rounded-lg"></div>
        {/each}
      </div>
    {/if}
    <div aria-hidden="true" class="flex justify-center gap-2 motion-safe:animate-pulse">
      <div class="border-line bg-panel h-11 w-28 rounded-xl border"></div>
      <div class="border-line bg-panel h-11 w-32 rounded-xl border"></div>
    </div>
    <div
      aria-hidden="true"
      class="border-line bg-panel grid gap-3 rounded-xl border px-3.5 py-4"
    >
      <div class="bg-raised h-4 w-16 rounded motion-safe:animate-pulse"></div>
      <div class="flex flex-wrap gap-1.5 motion-safe:animate-pulse">
        {#each [1, 2, 3] as chip (chip)}
          <div class="bg-surface h-7 w-20 rounded-md"></div>
        {/each}
      </div>
    </div>
    <div aria-hidden="true" class="border-line bg-panel rounded-xl border px-3.5 py-3">
      <div class="flex h-11 items-center">
        <div class="bg-raised h-4 w-14 rounded motion-safe:animate-pulse"></div>
      </div>
      <div class="divide-line mt-2 divide-y">
        {#each [1, 2, 3] as field (field)}
          <div class="grid gap-2 py-4 first:pt-1">
            <div class="bg-raised h-3 w-24 rounded motion-safe:animate-pulse"></div>
            <div
              class="bg-surface border-line h-11 rounded-lg border motion-safe:animate-pulse"
            ></div>
          </div>
        {/each}
      </div>
    </div>
  </div>
{:else if record}
  {#if !record.editable}
    <p class="text-muted">
      {t(
        archived
          ? 'archived_record_help'
          : 'this_record_is_read_only_published_or_linked_features_are_edited_in_hype',
      )}
    </p>
  {/if}
  <form onsubmit={save} class="grid gap-3 pb-[env(safe-area-inset-bottom)]">
    <RecordPhotos
      bind:photos
      revisions={record.photoRevisions ?? []}
      editable={record.editable}
      busy={busy || actionBusy}
      onactions={openActions}
    />
    <section class="border-line bg-panel rounded-xl border px-3.5 py-3">
      <button
        type="button"
        aria-expanded={statusOpen}
        aria-controls="record-status"
        onclick={() => (statusOpen = !statusOpen)}
        class="grid min-h-11 w-full content-center gap-2 text-left"
      >
        <span class="flex items-center justify-between text-base font-semibold"
          >{t('status')} <span aria-hidden="true">{statusOpen ? '−' : '+'}</span></span
        >
        {#if !statusOpen}
          <span class="flex flex-wrap gap-1.5 text-xs">
            <span
              class="bg-surface inline-flex items-center gap-1 rounded-md px-2 py-1"
            >
              <OptionIcon compact path={typeIcon(selectedType)} />
              {selectedType?.label || record.status.featureType}
            </span>
            {#each booleanFields as field (field.key)}
              <span
                class="bg-surface inline-flex items-center gap-1 rounded-md px-2 py-1"
              >
                <OptionIcon compact path={field.icon} />
                {record.status[field.key] ? field.yes : field.no}
              </span>
            {/each}
          </span>
        {/if}
      </button>
      <div id="record-status" hidden={!statusOpen} class="mt-3 grid gap-4">
        <Choice
          label={t('feature_type')}
          value={record.status.featureType}
          options={record.types.map(type => ({
            value: type.id,
            label: type.label,
            path: typeIcon(type),
          }))}
          disabled={busy || !record.editable}
          onchange={value => {
            if (record) record.status.featureType = value
          }}
        />
        {#each booleanFields as field (field.key)}
          <Choice
            label={field.label}
            value={String(record.status[field.key])}
            options={[
              {
                value: 'true',
                path: field.icon,
                label: field.key === 'isIntangible' ? t('intangible') : t('yes'),
              },
              {
                value: 'false',
                path: field.icon,
                label: field.key === 'isIntangible' ? t('tangible') : t('no'),
              },
            ]}
            disabled={busy || !record.editable}
            onchange={value => {
              if (record) record.status[field.key] = value === 'true'
            }}
          />
        {/each}
        <p class="text-muted text-sm">
          {t(
            'draft_marks_unfinished_work_clearing_it_does_not_publish_this_record_queue_for_review_flags_it_for_the_review_queue',
          )}
        </p>
      </div>
    </section>
    <section class="border-line bg-panel rounded-xl border px-3.5 py-3">
      <button
        type="button"
        aria-expanded={fieldsOpen}
        aria-controls="record-fields"
        onclick={() => (fieldsOpen = !fieldsOpen)}
        class="grid min-h-11 w-full content-center gap-2 text-left"
      >
        <span class="flex items-center justify-between text-base font-semibold"
          >{t('fields')} <span aria-hidden="true">{fieldsOpen ? '−' : '+'}</span></span
        >
        {#if !fieldsOpen}
          <span class="flex flex-wrap gap-1.5 text-xs"
            >{#each record.fields as field (field.id)}
              {@const text = summary(field)}
              {@const value = record.values[field.id]}
              {@const chosen =
                field.values?.filter(option =>
                  Array.isArray(value)
                    ? value.includes(option.id)
                    : value === option.id,
                ) ?? []}
              {#if chosen.length &&
                chosen.every(option => propertyOptionIcon(option.icon))}
                {#each chosen as option (option.id)}
                  <span
                    class="bg-surface inline-flex items-center gap-1.5 rounded-lg px-2 py-1"
                    title={field.i18n?.en?.label || field.key}
                  >
                    <span class="sr-only">{field.i18n?.en?.label || field.key}: </span>
                    <OptionIcon id={option.icon} compact />
                    {optionLabel(option)}
                  </span>
                {/each}
              {:else if text}
                <span class="bg-surface rounded-lg px-2 py-1 break-words"
                  >{field.i18n?.en?.label || field.key}: {text}</span
                >
              {/if}
            {/each}</span
          >
        {/if}
      </button>
      <div
        id="record-fields"
        hidden={!fieldsOpen}
        class="divide-line mt-2 grid divide-y"
      >
        {#each record.fields as field (field.id)}
          <div class="min-w-0 py-4 first:pt-1 last:pb-1">
            <RecordField
              {field}
              value={record.values[field.id] ?? null}
              disabled={busy || !record.editable}
              onchange={value => {
                if (record) record.values[field.id] = value
              }}
            />
          </div>
        {:else}
          <p class="text-muted">
            {t('no_fields_are_configured_for_this_recording_layer')}
          </p>
        {/each}
      </div>
    </section>
    <section class="border-line bg-panel rounded-xl border px-3.5 py-3">
      <button
        type="button"
        aria-controls="record-details"
        aria-expanded={detailsOpen}
        onclick={() => (detailsOpen = !detailsOpen)}
        class="grid min-h-11 w-full content-center gap-2 text-left"
      >
        <span class="flex items-center justify-between text-base font-semibold"
          >{t('details')}
          <span aria-hidden="true">{detailsOpen ? '−' : '+'}</span></span
        >
        {#if !detailsOpen}
          <span class="flex flex-wrap items-center gap-2 text-sm">
            <span class="inline-flex min-w-0 items-center gap-1 break-words">
              <OptionIcon compact path="M3 5h12M9 5v14M6 19h6M15 10h6m-3 0v9" />
              <span class="min-w-0 break-words"
                >{record.title || t('untitled_record')}</span
              >
            </span>
            <span class="text-muted inline-flex items-center gap-1">
              <OptionIcon compact path="M4 5h16M4 10h16M4 15h11M4 20h7" />
              <span class="sr-only">{t('description')}</span>
              {t(wordCount === 1 ? 'one_word' : 'word_count', { count: wordCount })}
            </span>
          </span>
        {/if}
      </button>
      <div id="record-details" hidden={!detailsOpen} class="mt-3 grid gap-3">
        <label class="grid gap-1 text-sm font-medium">
          {t('record_title')}
          <input
            bind:value={record.title}
            maxlength="128"
            disabled={busy || !record.editable}
            class="bg-surface border-line min-h-11 min-w-0 rounded-lg border px-3 text-base font-normal"
          >
        </label>
        <label class="grid gap-1 text-sm font-medium">
          {t('description')}
          <textarea
            bind:value={record.description}
            rows="3"
            maxlength="8192"
            disabled={busy || !record.editable}
            class="bg-surface border-line min-w-0 rounded-lg border px-3 py-2 text-base font-normal"
          ></textarea>
        </label>
        <label class="grid gap-1 text-sm font-medium">
          {t('annotation')}
          <textarea
            bind:value={record.annotation}
            rows="3"
            maxlength="8192"
            disabled={busy || !record.editable}
            class="bg-surface border-line min-w-0 rounded-lg border px-3 py-2 text-base font-normal"
          ></textarea>
        </label>
      </div>
    </section>
    {#if record.editable && dirty}
      <div
        transition:fly={{ y: 12, duration: prefersReducedMotion.current ? 0 : 160 }}
        inert={!dirty}
        class="bg-canvas sticky bottom-0 z-20 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        <button
          type="submit"
          disabled={busy}
          aria-busy={busy}
          class="bg-accent text-on-accent flex min-h-14 w-full items-center justify-center gap-2 rounded-xl px-4 font-semibold disabled:opacity-50"
        >
          {t('save_changes')}
        </button>
      </div>
    {/if}
  </form>
{/if}
{#if failure}
  <p role="alert" class="text-danger">{failure}</p>
  {#if !record}
    <button
      type="button"
      class="border-line min-h-12 rounded-xl border"
      onclick={() => load(id)}
    >
      {t('try_again')}
    </button>
  {/if}
{/if}
