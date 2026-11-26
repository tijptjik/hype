<script lang="ts">
// SVELTE
import { page } from '$app/state'
// BITS COMPONENTS
import Avatar from '#lib/bits/core/avatar/Avatar.svelte'
import { getRowRootClass } from '#lib/bits/custom/rows/row.styles.js'
// ICONS
import ThumbsUp from 'virtual:icons/lucide/thumbs-up'
import ThumbsDown from 'virtual:icons/lucide/thumbs-down'
import FieldResearchIcon from '#lib/bits/custom/icon/FieldResearchIcon.svelte'
// CONTEXT
import { getAdminCtx } from '#lib/context/admin.svelte.js'
import { getHeaderCtrl } from '#lib/context/header.svelte.js'
// API
import {
  getAssessmentProjects,
  getAssessmentRecords,
  getAssessmentSessions,
  setAssessmentDecision,
} from '#lib/api/fieldAssessment.remote.js'
// DOMAIN
import { getImageSrc } from '#lib/client/services/image.js'
import { recorderPhotoThumbnailTransform } from '#lib/fieldResearch/recorderPhotos.js'

const admin = getAdminCtx()
const header = getHeaderCtrl()
const path = '/admin/field-assessments'
const sessionId = $derived(page.url.searchParams.get('session'))
const cursor = $derived(Number(page.url.searchParams.get('before')))
const search = $derived((page.url.searchParams.get('q') ?? '').trim().slice(0, 200))
const projectId = $derived(page.url.searchParams.get('project') ?? '')
const pageNumber = $derived(Number(page.url.searchParams.get('page')))
const indexPage = $derived(
  Number.isSafeInteger(pageNumber) && pageNumber > 0 && pageNumber <= 1_000_000
    ? pageNumber
    : 0,
)
const projects = $derived(!sessionId ? getAssessmentProjects({}) : null)
const sessions = $derived(
  !sessionId
    ? getAssessmentSessions({
        search: search || undefined,
        projectId: projectId || undefined,
        page: indexPage,
      })
    : null,
)
const control = 'bg-panel border-border w-full min-w-0 rounded-md border px-3 py-2'
const rowClass = getRowRootClass({
  className: 'min-h-16 grid-cols-[auto_minmax(0,1fr)] gap-3 px-3 py-2',
})

/** Keep the current list filters while opening records or changing pages.
 * @param index Zero-based session list page.
 * @param session Optional session to open.
 * @param before Optional record cursor.
 * @returns A shareable URL for the selected view.
 */
function viewUrl(index: number, session?: string, before?: number): string {
  const params = new URLSearchParams()
  if (search) params.set('q', search)
  if (projectId) params.set('project', projectId)
  if (index) params.set('page', String(index))
  if (session) params.set('session', session)
  if (before) params.set('before', String(before))
  return params.size ? `${path}?${params}` : path
}
const records = $derived(
  sessionId
    ? getAssessmentRecords({
        sessionId,
        before: Number.isSafeInteger(cursor) && cursor > 0 ? cursor : undefined,
      })
    : null,
)
let busy = $state(false)
let failure = $state('')
const button =
  'border-border rounded-md border px-3 py-2 text-sm aria-pressed:bg-primary aria-pressed:text-primary-content disabled:opacity-60'
$effect(() => {
  admin.setResourceType(false)
  header.setHeaderForIndex('Field assessments', FieldResearchIcon, {
    showNew: false,
    showFilter: false,
    showViewActions: false,
    showLayoutToggle: false,
    showControlBarToggle: false,
  })
})
$effect(() => {
  page.url.href
  failure = ''
})

/** Save the displayed decision against its exact revision and refresh the active page.
 * @param row Inspected record. @param decision Keep, reject or clear. @returns Completion after readback.
 */
async function decide(
  row: Awaited<ReturnType<typeof getAssessmentRecords>>['records'][number],
  decision: boolean | null,
): Promise<void> {
  const query = records
  if (!query?.current || !sessionId || busy) return
  busy = true
  failure = ''
  try {
    await setAssessmentDecision({
      sessionId,
      id: row.id,
      bindingVersion: query.current.bindingVersion,
      revisionId: row.revisionId,
      version: row.version,
      decision,
    })
    await query.refresh()
  } catch (cause) {
    failure = cause instanceof Error ? cause.message : 'Could not save the assessment.'
    await query.refresh().catch(() => {})
  } finally {
    busy = false
  }
}
</script>

<section
  class="mx-auto grid w-full max-w-5xl content-start gap-4 overflow-y-auto p-4"
  aria-label="Field assessments"
>
  {#if failure}
    <p role="alert">{failure}</p>
  {/if}
  {#if sessionId}
    <a class="text-primary underline" href={viewUrl(indexPage)}
      >All assessment sessions</a
    >
  {/if}
  {#if !sessionId}
    <form
      method="GET"
      action={path}
      aria-label="Filter assessment sessions"
      class="grid items-end gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]"
    >
      <label class="grid gap-1 text-sm font-medium">
        Search sessions
        <input
          class={control}
          type="search"
          name="q"
          maxlength="200"
          value={search}
          placeholder="Session or project name"
        >
      </label>
      <label class="grid gap-1 text-sm font-medium">
        Project
        <select class={control} name="project" value={projectId}>
          <option value="">All projects</option>
          {#each projects?.current ?? [] as project (project.id)}
            <option value={project.id}>{project.name}</option>
          {/each}
        </select>
      </label>
      <button
        class="bg-primary text-primary-content rounded-md px-4 py-2 text-sm font-medium"
        type="submit"
      >
        Apply filters
      </button>
    </form>
    {#if search || projectId}
      <a class="text-primary w-fit text-sm underline" href={path}>Clear filters</a>
    {/if}
  {/if}
  {#if sessions?.error || records?.error || projects?.error}
    <p role="alert">
      Assessment unavailable. Check your project access and reopen the session.
    </p>
  {:else if records?.current}
    {@const result = records.current}
    <h2 class="text-xl font-semibold">{result.name}</h2>
    {#if !result.fieldLabel}
      <p>This project has no assessment property configured.</p>
    {/if}
    {#each result.records as row (row.id)}
      <article class="border-border flex flex-wrap items-center gap-4 border-b py-3">
        {#if row.photo}
          {@const photo = `/api/images/revisions/${encodeURIComponent(row.photo)}`}
          <a href={photo} target="_blank" rel="noreferrer">
            <img
              class="size-20 rounded-md object-cover"
              src={`${photo}?t=${recorderPhotoThumbnailTransform}`}
              loading="lazy"
              alt={`Open photo of ${row.title}`}
            >
          </a>
        {/if}
        <div class="min-w-40 flex-1">
          <h3 class="font-semibold break-words">{row.title}</h3>
          {#if row.address}
            <p class="text-sm">{row.address}</p>
          {/if}
          {#if row.canAssess}
            <p class="text-sm">
              {result.fieldLabel} ·
              {row.decision === null ? 'Unassessed' : row.decision ? 'Keep' : 'Reject'}
            </p>
          {:else if result.fieldLabel}
            <p class="text-sm">Assessment unavailable on this layer.</p>
          {/if}
        </div>
        {#if row.canAssess}
          <fieldset class="flex flex-wrap gap-2">
            <legend class="sr-only">{result.fieldLabel}</legend>
            <button
              type="button"
              class={button}
              disabled={busy}
              aria-pressed={row.decision === true}
              onclick={() => decide(row, true)}
            >
              <ThumbsUp class="inline size-4" /> Keep
            </button>
            <button
              type="button"
              class={button}
              disabled={busy}
              aria-pressed={row.decision === false}
              onclick={() => decide(row, false)}
            >
              <ThumbsDown class="inline size-4" /> Reject
            </button>
            {#if row.decision !== null}
              <button
                type="button"
                class={button}
                disabled={busy}
                onclick={() => decide(row, null)}
              >
                Clear
              </button>
            {/if}
          </fieldset>
        {/if}
      </article>
    {:else}
      <p>No records are available for assessment.</p>
    {/each}
    {#if result.next}
      <a
        class="text-primary underline"
        href={viewUrl(indexPage, sessionId ?? undefined, result.next)}
        >Next records</a
      >
    {/if}
  {:else if sessions?.current}
    <ul class="grid gap-2">
      {#each sessions.current.sessions as session (session.id)}
        <li>
          <a class={rowClass} href={viewUrl(indexPage, session.id)}>
            <span aria-hidden="true" class="flex">
              <Avatar
                src={getImageSrc(session.projectImage, {
                  transformation: 'c_fill,h_128,w_128',
                })}
                fallbackSeed={session.projectId}
                name={session.projectName}
                shape="square"
                class="rounded-md"
              />
            </span>
            <span class="min-w-0 break-words">
              <strong class="block">{session.name}</strong>
              <span class="text-muted-foreground block text-sm"
                >{session.projectName}</span
              >
            </span>
          </a>
        </li>
      {:else}
        <li>
          {search || projectId
            ? 'No sessions match these filters.'
            : indexPage
              ? 'No sessions on this page.'
              : 'No field sessions are available for assessment.'}
        </li>
      {/each}
    </ul>
    {#if indexPage || sessions.current.hasMore}
      <nav
        class="flex items-center gap-4 text-sm"
        aria-label="Assessment session pages"
      >
        {#if indexPage}
          <a class="text-primary underline" href={viewUrl(indexPage - 1)}
            >Previous sessions</a
          >
        {/if}
        <span>Page {indexPage + 1}</span>
        {#if sessions.current.hasMore}
          <a class="text-primary underline" href={viewUrl(indexPage + 1)}
            >Next sessions</a
          >
        {/if}
      </nav>
    {/if}
  {:else}
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading assessments"
      class="grid gap-3"
    >
      {#each [1, 2, 3] as n (n)}
        <div class="bg-base-200 h-20 animate-pulse rounded-lg"></div>
      {/each}
    </div>
  {/if}
</section>
