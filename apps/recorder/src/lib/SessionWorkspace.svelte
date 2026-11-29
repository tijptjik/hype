<script lang="ts">
// SVELTE
import { onDestroy, untrack, tick } from 'svelte'
import { SvelteMap } from 'svelte/reactivity'
import { pushState, replaceState } from '$app/navigation'
import { page } from '$app/state'
// I18N
import { partLabel, t, errorMessage } from './i18n'
import { preferences } from './preferences.svelte'
import { pinAddress } from './pinAddress'
import { localizedPlaces } from './localizedPlaces'
// COMPONENTS
import Selector from './Selector.svelte'
import { selectorIcons as icons } from './selectorIcons'
import { longPress } from './longPress'
import RecordActions, { type PhotoAction } from './RecordActions.svelte'
import type { RecorderEditor as EditorData } from '../../../../src/lib/fieldResearch/recorderEditor'
import RecordEditor from './RecordEditor.svelte'
import RecordIdentity from './RecordIdentity.svelte'
import RecordIndex from './RecordIndex.svelte'
import PullToRefresh from './PullToRefresh.svelte'
import RecordMapButtons from './RecordMapButtons.svelte'
import SessionRecordMap from './SessionRecordMap.svelte'
import RecordGlobalMap from './RecordGlobalMap.svelte'
import { recorderLocationAddresses } from '../../../../src/lib/fieldResearch/recorder'
import BottomMenu from './BottomMenu.svelte'
import Thumbnail from './Thumbnail.svelte'
import { facilitySymbol } from '../../../../src/lib/indoor/facilities'
import { fly, slide } from 'svelte/transition'
import { prefersReducedMotion } from 'svelte/motion'
import OptionIcon from './OptionIcon.svelte'
import { flip } from 'svelte/animate'
import SessionMap from './SessionMap.svelte'
import { loadingThumbnails } from './thumbnailCache'
// API
import {
  recordFeature,
  duplicateRecorderRecord,
  recorderLocations,
  recorderIndex,
  recorderSessions,
} from './api/recorderSessions.remote'
// TYPES
import type { PhotoQueue } from './photoQueue.svelte'
import { emptyFilters, type RecordFilterDetails } from './recordFilters'
import {
  accessLost,
  reconcileRows,
  type RecordCache,
  type SessionIndex,
} from './recordCache'
import {
  manageRecorder,
  removeRecorderPhoto,
  recorderAssessments,
} from './api/recorderEditor.remote'
import type { IndexView } from './recordGroups'
import type { RecordDraft } from './recordDraft'
import type {
  RecorderActionRevision,
  RecorderLocation,
  RecorderPlace,
  RecorderRecord,
  RecorderPin,
  RecorderPlacement,
  SpatialRealm,
  RecorderSession,
} from '../../../../src/lib/fieldResearch/recorder'

let {
  message,
  uploads,
  recordCache,
  account = null,
  onSignOut,
}: {
  message: string
  uploads: PhotoQueue
  recordCache: RecordCache
  account?: { name: string | null; image?: string | null; email?: string | null } | null
  onSignOut?: () => Promise<void>
} = $props()
let editorDirty = $state(false)
const drafts = new Map<string, RecordDraft>()
async function signOut(): Promise<void> {
  if (
    (editorDirty || drafts.size > 0) &&
    !window.confirm(t('discard_unsaved_record_changes_and_sign_out'))
  )
    return
  await onSignOut?.()
}
let sessions = $state<RecorderSession[]>([])
let sessionsLoaded = $state(false)
const sessionCache = new Map<string, SessionIndex>()
const sessionViews = new Map<
  string,
  {
    filters: ReturnType<typeof emptyFilters>
    view: IndexView
    filterDetails?: RecordFilterDetails
    selectedId: string
    realm: SpatialRealm | null
    pin: RecorderPin | null
  }
>()
let sessionLoaded = $state(false)
let session = $state<RecorderSession | null>(null)
let sourcePlaces = $state<RecorderLocation[]>([])
let places = $derived(localizedPlaces(sourcePlaces, preferences.language))
let savedRecords = $state<RecorderRecord[]>([])
let assessmentDecisions = $state<Record<string, boolean | null>>({})
type RecordAction = 'archive' | 'restore' | 'delete'
const pendingActions = new SvelteMap<string, RecordAction>()
let records = $derived(
  pendingActions.size ? applyRecordActions(savedRecords, pendingActions) : savedRecords,
)
let actionError = $state('')

/** Show pending changes over the latest index, retaining the server rows for rollback.
 * @param rows Captures in their original order. @param actions Changes keyed by capture ID.
 * @returns Visible records with their projected archive state.
 */
function applyRecordActions(
  rows: RecorderRecord[],
  actions: ReadonlyMap<string, RecordAction>,
): RecorderRecord[] {
  return rows.flatMap(row => {
    const action = actions.get(row.id)
    if (action === 'delete') return []
    return action ? [{ ...row, archived: action === 'archive' }] : [row]
  })
}
let headerHeight = $state(0)
let filterDetails = $state.raw<RecordFilterDetails>()
let filters = $state(emptyFilters())
let indexView = $state<IndexView>({
  mode: 'all',
  sort: 'update_time',
  ascending: false,
  collapsed: [],
})
let screen = $state<'sessions' | 'session' | 'records'>('sessions')
let route = $derived(page.state.recorder)
let realm = $state<SpatialRealm | null>(null)
let pin = $state<RecorderPin | null>(null)
const onIndex = $derived(route?.view === 'session' || route?.view === 'records')
let recordIndex = $state<RecordIndex>()
const mapView = $derived(
  route?.view === 'sessionMap' || route?.view === 'globalMap' ? route.view : null,
)
const streetMapOpen = $derived(mapView !== null)
const mapSessionId = $derived(route?.sessionId)
const mapRecordId = $derived(route?.recordId)
// Keep one rendered street map for the current session and its selected destination.
let retainedMap = $state.raw<{
  sessionId: string
  view: 'sessionMap' | 'globalMap'
  recordId?: string
  openedAt: number
  failed?: boolean
}>()
$effect(() => {
  const id = session?.id
  const previous = untrack(() => retainedMap)
  if (!id || previous?.sessionId !== id) retainedMap = undefined
  const view = mapView
  if (id && mapSessionId === id && view) {
    const recordId = mapRecordId
    // Remount on a different destination and periodically let the tile index refresh.
    if (
      previous?.sessionId !== id ||
      previous.view !== view ||
      previous.recordId !== recordId ||
      previous.failed ||
      (view === 'globalMap' && Date.now() - previous.openedAt >= 300_000)
    ) {
      retainedMap = { sessionId: id, view, recordId, openedAt: Date.now() }
    }
  }
})
// The index keeps its session map ready. Other screens release an unused map after a short visit.
$effect(() => {
  if (!retainedMap || streetMapOpen || (onIndex && retainedMap.view === 'sessionMap'))
    return
  const timer = setTimeout(() => {
    retainedMap = undefined
  }, 120_000)
  return () => clearTimeout(timer)
})
let retainedRecord = $derived(
  retainedMap?.recordId
    ? records.find(row => row.id === retainedMap?.recordId)
    : undefined,
)
let recordOnMap = $derived(records.find(row => row.id === route?.recordId))
let loading = $state(true)
let saving = $state(false)
let failure = $state('')
// Give the index its first paint and let lazy thumbnails register before scheduling the filter catalogue and map.
$effect(() => {
  const id = session?.id
  if (
    !id ||
    !onIndex ||
    mapSessionId !== id ||
    !sessionLoaded ||
    loading ||
    !recordIndex ||
    recordIndex.isLoading()
  )
    return
  const index = recordIndex
  const needsMap = retainedMap?.sessionId !== id || retainedMap.view !== 'sessionMap'
  const needsFilters = index.needsFilterPreload()
  if (!needsFilters && (!needsMap || loadingThumbnails.size)) return
  let idle: number | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  const preload = () => {
    if (needsFilters) void index.loadDetails()
    if (needsMap && !loadingThumbnails.size)
      retainedMap = { sessionId: id, view: 'sessionMap', openedAt: Date.now() }
  }
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(() => {
      if (typeof requestIdleCallback === 'function')
        idle = requestIdleCallback(preload, { timeout: 1000 })
      else timer = setTimeout(preload, 0)
    })
  })
  return () => {
    cancelAnimationFrame(frame)
    if (idle !== undefined) cancelIdleCallback(idle)
    clearTimeout(timer)
  }
})
let notice = $state('')
let layerId = $state('')
let pendingRecord: {
  sessionId: string
  id: string
  layerId: string
  placement: RecorderPlacement
} | null = null
let copyRequest: { sessionId: string; sourceId: string; id: string } | null = null
let request = 0
onDestroy(() => {
  request++
})
let selectedId = $state('')
let activeVisit = ''
let lastView = ''
let indexScroll = 0
let assignedPlace = $derived(places.find(row => row.id === selectedId))
let selectedPlace = $derived(
  assignedPlace ??
    places
      .flatMap(row => [row.building, row.premises])
      .find(row => row?.id === selectedId),
)
let placeIcon = $derived(
  assignedPlace?.kind === 'building_part' && assignedPlace.iconPath
    ? assignedPlace.iconPath
    : pin?.realm === 'interior' && pin.unitCategory
      ? facilitySymbol(pin.unitCategory, pin.unitLabel).path
      : (assignedPlace?.iconPath ?? icons[selectedPlace?.kind ?? 'location']),
)
const sourceById = $derived.by(() => {
  const lookup = new Map<string, RecorderPlace>()
  for (const row of sourcePlaces) {
    for (const item of [row.premises, row.building, row])
      if (item) lookup.set(item.id, item)
  }
  return lookup
})
let title = $derived(
  (pin?.realm === 'interior' &&
    pin.unitAddress &&
    pinAddress(pin.unitAddress, sourceById.get(selectedId), preferences.language)) ||
    selectedPlace?.address ||
    assignedPlace?.building?.address ||
    assignedPlace?.premises?.address ||
    selectedPlace?.name ||
    t('choose_location'),
)
let detail = $derived(
  pin?.realm === 'exterior' && 'surface' in pin
    ? [pin.floorLabel, pin.direction + ' facade'].filter(Boolean).join(' · ')
    : pin?.realm === 'interior' && pin.unitLabel
      ? selectedPlace?.kind === 'building_part' &&
        selectedPlace.id === pin.unitLocationId
        ? selectedPlace.name
        : partLabel(pin.unitLabel)
      : selectedPlace?.name,
)

let addressById = $derived(recorderLocationAddresses(places))

function recordAddress(row: Pick<RecorderRecord, 'locationId' | 'pin'>): string {
  return (
    (row.pin?.realm === 'interior' &&
      row.pin.unitAddress &&
      pinAddress(
        row.pin.unitAddress,
        sourceById.get(row.locationId ?? ''),
        preferences.language,
      )) ||
    addressById.get(row.locationId ?? '') ||
    t('no_record_address')
  )
}

async function load(): Promise<void> {
  const current = ++request
  const selected = session
  const view = screen
  failure = ''
  loading = true
  let acceptCached = !sessionLoaded
  if (selected && acceptCached) {
    void recordCache.readIndex(selected.id).then(cached => {
      if (
        current !== request ||
        !acceptCached ||
        !cached ||
        !Array.isArray(cached.records) ||
        !Array.isArray(cached.places)
      )
        return
      sourcePlaces = cached.places
      savedRecords = cached.records
      sessionCache.set(selected.id, cached)
      sessionLoaded = true
    })
  }
  try {
    if (!selected || view === 'sessions') {
      const query = recorderSessions()
      await query.refresh()
      const rows = await query
      if (current === request) {
        for (const id of sessionCache.keys()) {
          if (!rows.some(row => row.id === id)) forgetSession(id)
        }
        sessions = rows
        sessionsLoaded = true
      }
    } else {
      const locationsQuery = recorderLocations(selected.id)
      const recordsQuery = recorderIndex(selected.id)
      const assessmentQuery = selected.canContribute
        ? null
        : recorderAssessments(selected.id)
      const assessmentResult = assessmentQuery
        ? assessmentQuery
            .refresh()
            .then(() => assessmentQuery)
            .catch(() => [])
        : Promise.resolve([])
      let latestUpload = uploads.lastResult
      await Promise.all([locationsQuery.refresh(), recordsQuery.refresh()])
      const locations = await locationsQuery
      let captures = await recordsQuery
      const decisions = await assessmentResult
      // An upload can finish while the slower location request still holds the old index.
      while (current === request && latestUpload !== uploads.lastResult) {
        latestUpload = uploads.lastResult
        await recordsQuery.refresh()
        captures = await recordsQuery
      }
      if (current === request) {
        assessmentDecisions = Object.fromEntries(
          decisions.map(row => [row.id, row.decision]),
        )
        acceptCached = false
        const retained = new Set(captures.map(row => row.id))
        for (const row of savedRecords) {
          if (!retained.has(row.id)) {
            recordCache.saveEditor(selected.id, row.id, null)
            drafts.delete(row.id)
          }
        }
        sourcePlaces = reconcileRows(sourcePlaces, locations)
        savedRecords = reconcileRows(savedRecords, captures)
        const index = { places: sourcePlaces, records: savedRecords }
        sessionCache.set(selected.id, index)
        recordCache.saveIndex(selected.id, index)
        sessionLoaded = true
      }
    }
  } catch (cause) {
    if (current !== request) return
    if (accessLost(cause)) {
      acceptCached = false
      if (selected) {
        forgetSession(selected.id)
        sessionLoaded = false
        savedRecords = []
        sourcePlaces = []
        filterDetails = undefined
        if (!onIndex) interrupt()
      } else {
        for (const id of sessionCache.keys()) forgetSession(id)
        sessions = []
        sessionsLoaded = false
      }
    }
    failure = t(
      view === 'session'
        ? 'load_failed_locations'
        : view === 'sessions'
          ? 'load_failed_sessions'
          : 'load_failed_records',
    )
  } finally {
    if (current === request) loading = false
  }
}
/** Remove the session’s previously authorized records and local view state. */
function forgetSession(id: string): void {
  for (const row of sessionCache.get(id)?.records ?? []) drafts.delete(row.id)
  recordCache.forgetSession(id)
  sessionCache.delete(id)
  sessionViews.delete(id)
}
/** Retain each visited session's data and display choices for immediate return navigation. */
function rememberSession(): void {
  if (!session || !sessionLoaded) return
  sessionCache.set(session.id, { places: sourcePlaces, records: savedRecords })
  sessionViews.set(session.id, {
    filters,
    view: indexView,
    filterDetails,
    selectedId,
    realm,
    pin,
  })
}
// Shallow history gives the Android WebView one back entry per screen, including the location picker.
$effect(() => {
  const next = route
  untrack(() => {
    const target =
      next?.sessionId && next.visit === activeVisit
        ? sessions.find(item => item.id === next.sessionId)
        : undefined
    if (!target) {
      rememberSession()
      screen = 'sessions'
      session = null
      notice = ''
      if (next && !sessions.length) replaceState('', {})
      void load()
      return
    }
    const changedSession = session?.id !== target.id
    if (changedSession) {
      rememberSession()
      assessmentDecisions = {}
      session = target
      const cached = sessionCache.get(target.id)
      sessionLoaded = Boolean(cached)
      layerId =
        target.layers.find(row => row.id === target.defaultLayerId)?.id ??
        (target.layers.length === 1 ? target.layers[0].id : '')
      const remembered = sessionViews.get(target.id)
      filterDetails = remembered?.filterDetails
      filters = remembered?.filters ?? emptyFilters()
      indexView = remembered?.view ?? {
        mode: 'all',
        sort: 'update_time',
        ascending: false,
        collapsed: [],
      }
      sourcePlaces = cached?.places ?? []
      selectedId = remembered?.selectedId ?? ''
      notice = ''
      savedRecords = cached?.records ?? []
      realm = remembered?.realm ?? null
      pin = remembered?.pin ?? null
    }
    const nextScreen =
      next?.view === 'records' || next?.view === 'recordMap' ? 'records' : 'session'
    const reload =
      changedSession ||
      ((next?.view === 'session' || next?.view === 'records') &&
        next.view !== lastView) ||
      screen !== nextScreen ||
      (lastView === 'edit' && next?.view !== 'edit') ||
      (next?.view === 'session' &&
        (!sourcePlaces.length || lastView === 'edit' || lastView === 'recordMap'))
    const restoreIndex =
      lastView === 'edit' && (next?.view === 'session' || next?.view === 'records')
    lastView = next?.view ?? ''
    screen = nextScreen
    if (reload) void load()
    if (restoreIndex)
      void tick().then(() => window.scrollTo({ top: indexScroll, behavior: 'instant' }))
  })
})
let actions = $state<RecordActions>()
let removedPhoto = $state.raw<EditorData>()
let discardOnLeave: string | undefined

function openActions(
  row: RecorderRecord,
  photo?: PhotoAction,
  revision = row.actionRevision,
): void {
  if (!saving && !pendingActions.has(row.id)) void actions?.open(row, photo, revision)
}

// Update the overview thumbnail when an upload finishes after its editor has closed.
function updateGallery(result: EditorData): void {
  const row = savedRecords.find(item => item.id === result.id)
  if (
    !session ||
    !row ||
    (row.actionRevision && row.actionRevision.version > result.version)
  )
    return
  row.updatedAt = result.modifiedAt
  row.actionRevision =
    result.manageable || result.editable
      ? { revisionId: result.revisionId, version: result.version }
      : null
  row.photoRevisions = result.photoRevisions
  if (!row.thumbnailRevision || !result.photoRevisions.includes(row.thumbnailRevision))
    row.thumbnailRevision = result.photoRevisions[0] ?? null
  recordCache.saveEditor(session.id, row.id, result)
  if (sessionLoaded)
    recordCache.saveIndex(session.id, { places: sourcePlaces, records: savedRecords })
}

$effect(() => {
  const result = uploads.lastResult
  if (result) untrack(() => updateGallery(result))
})

async function deletePhoto(
  row: RecorderRecord,
  photoRevision: string,
  revision: RecorderActionRevision,
): Promise<boolean> {
  if (!session || saving || uploads.jobs.some(job => job.recordId === row.id))
    return false
  const sessionId = session.id
  saving = true
  actionError = ''
  try {
    const result = await removeRecorderPhoto({
      id: row.id,
      photoRevision,
      revisionId: revision.revisionId,
      version: revision.version,
    })
    recordCache.saveEditor(sessionId, row.id, result)
    if (session?.id === sessionId) {
      removedPhoto = result
      updateGallery(result)
      void load()
    } else {
      sessionCache.delete(sessionId)
      recordCache.saveIndex(sessionId, null)
    }
    return true
  } catch {
    actionError = t('delete_photo_failed')
    return false
  } finally {
    saving = false
  }
}
function openSession(id: string): void {
  if (saving) return
  activeVisit = crypto.randomUUID()
  window.scrollTo({ top: 0, behavior: 'instant' })
  pushState('', { recorder: { sessionId: id, view: 'session', visit: activeVisit } })
}
function navigate(
  view: 'map' | 'recordMap' | 'globalMap' | 'sessionMap' | 'edit',
  recordId?: string,
): void {
  if (route?.view === 'session' || route?.view === 'records')
    indexScroll = window.scrollY
  if (session)
    pushState('', {
      recorder: { view, sessionId: session.id, visit: activeVisit, recordId },
    })
  if (view === 'edit') window.scrollTo({ top: 0, behavior: 'instant' })
}
function back(): void {
  history.back()
}
function interrupt(): void {
  activeVisit = ''
  pendingRecord = null
  replaceState('', {})
}
async function duplicate(source: RecorderRecord): Promise<void> {
  if (!session || session.completed || session.captureIssue || saving) return
  const sessionId = session.id
  const visit = activeVisit
  const origin = route
  if (copyRequest?.sourceId !== source.id || copyRequest.sessionId !== sessionId)
    copyRequest = { sessionId, sourceId: source.id, id: crypto.randomUUID() }
  saving = true
  notice = ''
  try {
    const id = await duplicateRecorderRecord(copyRequest)
    copyRequest = null
    if (
      session?.id !== sessionId ||
      visit !== activeVisit ||
      route?.view !== origin?.view ||
      route?.recordId !== origin?.recordId
    )
      return
    savedRecords = [
      ...savedRecords,
      { ...source, id, actionRevision: undefined, identifierTags: [] },
    ]
    pushState('', {
      recorder: { view: 'edit', sessionId, visit, recordId: id, newRecord: true },
    })
    window.scrollTo({ top: 0, behavior: 'instant' })
    void load()
  } catch (error) {
    notice = errorMessage(error, 'duplicate_failed')
  } finally {
    saving = false
  }
}
function beginCapture(): void {
  if (!session) return
  indexScroll = window.scrollY
  pushState('', {
    recorder: {
      view: 'map',
      sessionId: session.id,
      visit: activeVisit,
      chooseAddress: true,
    },
  })
}
async function manageRecord(
  row: RecorderRecord,
  action: 'archive' | 'restore' | 'delete',
  detail: RecorderActionRevision,
): Promise<void> {
  if (!session || saving || pendingActions.has(row.id)) return
  if (
    route?.view === 'edit' &&
    route.recordId === row.id &&
    editorDirty &&
    !window.confirm(t('discard_unsaved_record_changes'))
  )
    return
  const sessionId = session.id
  actionError = ''
  pendingActions.set(row.id, action)
  try {
    await manageRecorder({
      id: row.id,
      action,
      revisionId: detail.revisionId,
      version: detail.version,
    })
    drafts.delete(row.id)
    // Commit only this row, including when the contributor has moved to another session.
    const change = new Map([[row.id, action]])
    const cached = sessionCache.get(sessionId)
    if (cached) {
      cached.records = applyRecordActions(cached.records, change)
      recordCache.saveIndex(sessionId, cached)
    }
    recordCache.saveEditor(sessionId, row.id, null)
    if (session?.id === sessionId)
      savedRecords = applyRecordActions(savedRecords, change)
    if (
      session?.id === sessionId &&
      route?.view === 'edit' &&
      route.recordId === row.id
    ) {
      discardOnLeave = row.id
      back()
    }
  } catch {
    actionError = t('record_action_rolled_back', {
      record: row.title || recordAddress(row),
    })
  } finally {
    pendingActions.delete(row.id)
    if (session?.id === sessionId) void load()
  }
}
async function capture(placement: RecorderPlacement): Promise<void> {
  if (!session || session.completed || session.captureIssue || !layerId || saving)
    return
  saving = true
  notice = ''
  const sessionId = session.id
  const origin = route?.view
  const visit = activeVisit
  if (
    pendingRecord?.sessionId !== sessionId ||
    pendingRecord.layerId !== layerId ||
    JSON.stringify(pendingRecord.placement) !== JSON.stringify(placement)
  )
    pendingRecord = { sessionId, id: crypto.randomUUID(), layerId, placement }
  try {
    const recordId = await recordFeature(pendingRecord)
    pendingRecord = null
    if (route?.view === origin && session?.id === sessionId && activeVisit === visit) {
      selectedId = placement.locationId ?? ''
      realm = placement.spatialRealm
      pin = placement.pin
      // Show the capture's placement immediately while its saved identifier loads.
      savedRecords = [
        ...savedRecords,
        {
          ...placement,
          id: recordId,
          featureId: null,
          title: null,
          identifierTags: [],
          thumbnailRevision: null,
        },
      ]
      // Replace the accepted picker so Back and Save both lead to the session index.
      const enter = origin === 'map' ? replaceState : pushState
      enter('', {
        recorder: { view: 'edit', sessionId, visit, recordId, newRecord: true },
      })
      window.scrollTo({ top: 0, behavior: 'instant' })
      void load()
    }
  } catch (error) {
    notice = errorMessage(
      error,
      origin === 'map'
        ? 'could_not_confirm_location'
        : 'could_not_confirm_the_record_tap_record_to_retry',
    )
  } finally {
    saving = false
  }
}
</script>

<header bind:offsetHeight={headerHeight} class="bg-canvas sticky top-0 z-10">
  {#if session}
    <div
      use:longPress={route?.view === 'edit' && recordOnMap
        ? () => {
            if (recordOnMap) openActions(recordOnMap)
          }
        : undefined}
      class="border-line flex items-center justify-between gap-3 border-b pt-[max(0.5rem,env(safe-area-inset-top))] pb-2"
    >
      <BottomMenu {account} onSignOut={onSignOut ? signOut : undefined} />
      <h1 class="min-w-0 flex-1 text-xl leading-tight font-semibold break-words">
        {session.name}
      </h1>
      {#if !route?.recordId && !streetMapOpen}
        <button
          type="button"
          aria-label={t('session_map')}
          class="grid size-11 place-items-center"
          onclick={() => navigate('sessionMap')}
        >
          <svg
            aria-hidden="true"
            class="size-6"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
          >
            <path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16" />
          </svg>
        </button>
      {/if}
      <button
        type="button"
        disabled={saving}
        aria-label={t(
          streetMapOpen
            ? 'close_map'
            : route?.recordId
              ? 'close_record'
              : 'interrupt_session',
        )}
        class="grid size-11 shrink-0 place-items-center text-xl"
        onclick={() => {
          if (streetMapOpen || route?.recordId) {
            back()
            return
          }
          interrupt()
        }}
      >
        ×
      </button>
    </div>
  {:else}
    <div class="flex items-center gap-3">
      <BottomMenu {account} onSignOut={onSignOut ? signOut : undefined} />
      <h1 class="text-3xl font-semibold">{t('sessions')}</h1>
    </div>
  {/if}
  {#if uploads.jobs.length || uploads.storageError}
    <aside
      aria-label={t('photo_uploads')}
      class="bg-panel border-line flex h-14 items-center gap-3 border-b px-3"
      transition:slide={{ duration: prefersReducedMotion.current ? 0 : 160 }}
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
          onclick={() => (uploads.storageError ? uploads.restore() : uploads.retry())}
        >
          {t('retry')}
        </button>
      {/if}
    </aside>
  {/if}
</header>
{#if session}
  {#key session.id}
    <RecordActions
      bind:this={actions}
      {recordAddress}
      {saving}
      onmanage={manageRecord}
      ondeletephoto={deletePhoto}
      onduplicate={session.completed || session.captureIssue ? undefined : duplicate}
      pendingPhotos={new Set(uploads.jobs.map(job => job.recordId))}
    />
  {/key}
{/if}
{#if actionError}
  <div
    role="alert"
    class="border-danger bg-panel text-ink sticky top-[var(--error-top)] z-20 flex items-center justify-between gap-2 rounded-xl border px-3"
    style:--error-top={`${headerHeight}px`}
  >
    {actionError}
    <button
      type="button"
      aria-label={t('close')}
      class="grid size-11 shrink-0 place-items-center"
      onclick={() => (actionError = '')}
    >
      ×
    </button>
  </div>
{/if}
{#if message}
  <p role="status">{message}</p>
{/if}
{#if session && retainedMap?.sessionId === session.id}
  {#key retainedMap}
    <div
      class={streetMapOpen
        ? 'contents'
        : onIndex && retainedMap.view === 'sessionMap'
          ? 'pointer-events-none invisible fixed inset-x-0 bottom-0 flex flex-col overflow-hidden px-4 pt-3 [&>section]:w-screen'
          : 'hidden'}
      style:top={headerHeight + 'px'}
      inert={!streetMapOpen}
    >
      {#if retainedMap.view === 'sessionMap'}
        <SessionRecordMap
          active={streetMapOpen}
          onstartfailure={() => {
            if (retainedMap) retainedMap.failed = true
          }}
          projectImageRevision={session.projectImageRevision}
          {records}
          {assessmentDecisions}
          {places}
          {recordAddress}
          onactions={openActions}
          onedit={id => navigate('edit', id)}
        />
      {:else}
        <RecordGlobalMap record={retainedRecord} {places} />
      {/if}
    </div>
  {/key}
{/if}
{#if session && route?.view === 'edit' && route.recordId}
  {#key route.recordId}
    <RecordEditor
      {recordCache}
      sessionId={session.id}
      {uploads}
      id={route.recordId}
      archived={recordOnMap?.archived}
      summaryRecord={recordOnMap}
      {removedPhoto}
      actionBusy={saving || pendingActions.has(route.recordId)}
      onactions={(photo, revision) => {
        if (recordOnMap) openActions(recordOnMap, photo, revision)
      }}
      onsaved={id => {
        if (route?.view === 'edit' && route.recordId === id) {
          notice = t('changes_saved')
          back()
        }
      }}
      draft={drafts.get(route.recordId)}
      onleave={(id, draft) => {
        if (draft && sessionLoaded && discardOnLeave !== id) drafts.set(id, draft)
        else drafts.delete(id)
        if (discardOnLeave === id) discardOnLeave = undefined
      }}
      ondirty={value => (editorDirty = value)}
    >
      {#snippet identity(title)}
        <div class="flex items-start gap-2">
          <RecordIdentity
            heading
            address={recordOnMap ? recordAddress(recordOnMap) : t('no_record_address')}
            tags={recordOnMap?.identifierTags ?? []}
            {title}
            realm={recordOnMap?.spatialRealm}
            archived={recordOnMap?.archived}
          />
          <RecordMapButtons
            locator={Boolean(recordOnMap?.locationId && recordOnMap?.spatialRealm)}
            onglobal={() => navigate('globalMap', route?.recordId)}
            onlocator={() => navigate('recordMap', route?.recordId)}
          />
        </div>
      {/snippet}
    </RecordEditor>
  {/key}
{:else if session &&
  (route?.view === 'map' || (route?.view === 'recordMap' && recordOnMap))}
  <section
    aria-label={t('location')}
    class="bg-canvas flex min-h-0 flex-1 flex-col gap-3"
    in:fly={{ y: 56, duration: 190 }}
  >
    {#if route.view === 'map' &&
      !session.completed &&
      !session.captureIssue &&
      session.layers.length > 1}
      <Selector
        label={t('recording_layer')}
        icon="layer"
        options={session.layers}
        value={layerId}
        onchange={id => (layerId = id)}
        disabled={saving}
      />
    {/if}
    {#if notice && route.view === 'map'}
      <p role="status">{notice}</p>
    {/if}
    {#key route.view + ':' + (route.recordId ?? session.id)}
      <SessionMap
        {places}
        chooseAddress={route.chooseAddress}
        {selectedId}
        {realm}
        {pin}
        {saving}
        canCapture={!session.completed && !session.captureIssue && !!layerId}
        onuse={(locationId, spatialRealm, pin) =>
          capture({ locationId, spatialRealm, pin })}
        oncancel={back}
        onupdated={async () => {
          if (session && route?.recordId) {
            recordCache.saveEditor(session.id, route.recordId, null)
          }
          await load()
        }}
        record={route.view === 'recordMap' ? recordOnMap : undefined}
      />
    {/key}
  </section>
{:else if !streetMapOpen}
  {#key session?.id}
    <PullToRefresh disabled={loading || saving} onrefresh={load} />
  {/key}
  {#if loading && !(session ? sessionLoaded : sessionsLoaded)}
    <div
      class="grid content-start gap-2"
      role="status"
      aria-label={t(
        screen === 'sessions'
          ? 'loading_sessions'
          : screen === 'session'
            ? 'loading_session'
            : 'loading_records',
      )}
      aria-busy="true"
    >
      {#if session}
        <div class="flex min-h-12 items-center justify-between">
          <div class="bg-surface h-6 w-24 animate-pulse rounded"></div>
          <div class="bg-panel size-12 animate-pulse rounded-full"></div>
        </div>
      {/if}
      {#each [1, 2, 3] as n (n)}
        <div
          class={[
            'bg-panel grid content-center gap-2 rounded-2xl px-4 py-3',
            session ? 'min-h-24' : 'min-h-16',
          ]}
        >
          <div class="bg-surface h-5 w-2/3 animate-pulse rounded"></div>
          {#if session}
            <div class="bg-surface h-3 w-4/5 animate-pulse rounded"></div>
          {/if}
        </div>
      {/each}
    </div>
  {:else if failure && !(session ? sessionLoaded : sessionsLoaded)}
    <p role="alert">{failure}</p>
    <button type="button" class="border-line min-h-12 rounded-xl border" onclick={load}>
      {t('retry')}
    </button>
  {:else if screen === 'sessions'}
    <ul class="grid gap-2">
      {#each sessions as item (item.id)}
        <li animate:flip={{ duration: 180 }} in:fly={{ y: 12, duration: 180 }}>
          <button
            type="button"
            class="bg-panel flex min-h-16 w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left font-semibold"
            onclick={() => openSession(item.id)}
          >
            {#if item.projectImageRevision}
              <Thumbnail
                project
                revision={item.projectImageRevision}
                class="size-10 shrink-0 rounded-lg"
              />
            {:else}
              <span
                aria-hidden="true"
                class="bg-surface size-10 shrink-0 rounded-lg"
              ></span>
            {/if}
            <span class="min-w-0 flex-1 break-words">{item.name}</span
            ><span aria-hidden="true">›</span>
          </button>
        </li>
      {:else}
        <li class="text-muted">{t('no_sessions_available')}</li>
      {/each}
    </ul>
  {:else if session}
    {#if session.canContribute && session.captureIssue}
      <p role="status">
        {errorMessage(
          session.captureIssue,
          'configure_the_session_and_a_recording_layer_in_field_sessions',
        )}
      </p>
    {:else if session.canContribute && session.layers.length > 1}
      <Selector
        label={t('recording_layer')}
        icon="layer"
        options={session.layers}
        value={layerId}
        onchange={id => (layerId = id)}
        disabled={saving}
      />
    {/if}
    <RecordIndex
      bind:this={recordIndex}
      stickyTop={headerHeight}
      projectImageRevision={session.projectImageRevision}
      {records}
      {places}
      sessionUpdatedAt={session.updatedAt}
      bind:filterDetails
      {recordAddress}
      bind:view={indexView}
      bind:filters
      sessionId={session.id}
      ondetail={(id, detail) => {
        if (session) recordCache.saveEditor(session.id, id, detail)
      }}
      onactions={openActions}
      {pendingActions}
      onedit={id => navigate('edit', id)}
      onmap={id => navigate('recordMap', id)}
    />
  {/if}
  {#if failure && (session ? sessionLoaded : sessionsLoaded)}
    <p role="alert">{failure}</p>
    <button type="button" onclick={load}>{t('retry')}</button>
  {/if}
  {#if notice}
    <p role="status">{notice}</p>
  {/if}
  {#if session && session.canContribute}
    {#if session.completed}
      <p class="text-muted">{t('session_completed')}</p>
    {/if}
    <div
      aria-hidden="true"
      class="h-[calc(5rem+env(safe-area-inset-bottom))] shrink-0"
    ></div>
    <footer
      class="bg-canvas fixed inset-x-0 bottom-0 z-20 mx-auto flex max-w-lg items-center gap-2 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      <button
        type="button"
        aria-label={t('location')}
        disabled={saving || (loading && !sessionLoaded)}
        onclick={() => {
          notice = ''
          navigate('map')
        }}
        class="border-line bg-panel grid min-h-12 min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-xl border px-3 py-1.5 text-left"
      >
        <svg
          aria-hidden="true"
          class="size-5 shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
        >
          <path d={placeIcon} />
        </svg>
        <span
          ><strong class="block break-words">{title}</strong>
          {#if detail && detail !== title}
            <small class="text-muted block">{detail}</small>
          {/if}</span
        >
        <svg
          aria-hidden="true"
          class="size-5 shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="m6 15 6-6 6 6" />
        </svg>
      </button>
      <button
        type="button"
        aria-label={t('record')}
        disabled={saving || session.completed || !!session.captureIssue || !layerId}
        class="bg-accent text-on-accent grid size-12 shrink-0 place-items-center rounded-full text-2xl disabled:opacity-40"
        onclick={() =>
          selectedId
            ? capture({ spatialRealm: realm, locationId: selectedId, pin })
            : beginCapture()}
      >
        +
      </button>
    </footer>
  {/if}
{/if}
