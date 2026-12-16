// SVELTEKIT
import { command, getRequestEvent, query } from '$app/server'
import { error } from '@sveltejs/kit'
// VALIDATION
import { z } from 'zod'
// API
import { setupRequestHandler } from './index'
import { recorderPlacementSchema } from '#lib/fieldResearch/recorderPlacementSchema.js'
import { premisesMapStorage } from '#lib/indoor/server/storage.js'
import { textureComparisonBucket } from '#lib/locations/exterior/textureComparison.server.js'
// DOMAIN
import { researchFeatureDefaultsSchema } from '#lib/fieldResearch/configuration.js'
import { listAssessmentRecords } from '#lib/db/services/fieldAssessment.js'
// SERVICES
import {
  readRecorderEditor,
  readRecorderFilters,
  saveRecorderEditor,
  manageRecorderRecord,
  deleteRecorderPhoto,
} from '#lib/db/services/recorderEditor.js'

/** Resolve current device roles. @returns Authenticated database context. */
async function context() {
  const event = getRequestEvent()
  const ctx = await setupRequestHandler({ ...event, platform: event.locals.platform })
  if (ctx.user.isAnonymous) error(403, 'Sign in to HYPE')
  return ctx
}
/** @param id Shared record identity. @returns Status and field editor. */
export const recorderEditor = query(z.string().min(1).max(100), async id =>
  readRecorderEditor(await context(), id),
)
/** @param id Session identity. @returns Shared filter definitions and saved values. */
export const recorderFilters = query(z.string().min(1).max(100), async id =>
  readRecorderFilters(await context(), id),
)

/** @param id Session identity. @returns Current assessment decisions for the session. */
export const recorderAssessments = query(z.string().min(1).max(100), async id => {
  const ctx = await context()
  const decisions: { id: string; decision: boolean | null }[] = []
  let before: number | undefined
  do {
    const page = await listAssessmentRecords(ctx, id, before)
    decisions.push(...page.records.map(({ id, decision }) => ({ id, decision })))
    before = page.next ?? undefined
  } while (before !== undefined)
  return decisions
})
/** @param input Versioned record edits. @returns Persisted editor state. */
export const saveRecorder = command(
  z.object({
    id: z.string().min(1).max(100),
    revisionId: z.string().min(1).max(100),
    version: z.number().int().nonnegative(),
    modifiedAt: z.string().min(1).max(100),
    title: z.string().max(128).optional(),
    annotationEdit: z
      .object({ previous: z.string().max(8192), value: z.string().max(8192) })
      .optional(),
    description: z.string().max(8192).optional(),
    status: researchFeatureDefaultsSchema,
    placement: recorderPlacementSchema.optional(),
    values: z.record(
      z.string().min(1).max(100),
      z.union([
        z.string().max(50000),
        z.number().finite(),
        z.boolean(),
        z.array(z.string().max(200)).max(100),
        z.null(),
      ]),
    ),
  }),
  async input => {
    const pin = input.placement?.pin
    const platform = getRequestEvent().locals.platform
    const bucket =
      pin?.realm === 'interior'
        ? premisesMapStorage(platform)
        : pin && 'surface' in pin && pin.geometryId !== pin.assetId
          ? textureComparisonBucket(platform)
          : undefined
    return saveRecorderEditor(await context(), input, bucket)
  },
)

/** @param input Observed capture and action. @returns Nothing after the authorized change. */
export const manageRecorder = command(
  z.object({
    id: z.string().min(1).max(100),
    action: z.enum(['archive', 'restore', 'delete']),
    revisionId: z.string().min(1).max(100),
    version: z.number().int().nonnegative(),
  }),
  async input => manageRecorderRecord(await context(), input),
)

/** @param input Observed record version and selected gallery revision. @returns Updated editor. */
export const removeRecorderPhoto = command(
  z.object({
    id: z.string().min(1).max(100),
    revisionId: z.string().min(1).max(100),
    version: z.number().int().nonnegative(),
    photoRevision: z.string().min(1).max(100),
  }),
  async input => deleteRecorderPhoto(await context(), input),
)
