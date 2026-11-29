// SVELTEKIT
import { error } from '@sveltejs/kit'
// VALIDATION
import { z } from 'zod'
// DRIZZLE
import { sql } from 'drizzle-orm'
import { appendPlanCalibration } from '#lib/db/services/planCalibration.js'
// API
import { guardedCommand, guardedQuery } from './server/guarded'
// DOMAIN
import { authorizeExteriorLocation } from '#lib/locations/exterior/authorize.server.js'
import { planCalibrationSchema } from '#lib/indoor/planCalibrationSchema.js'
import { readMapBundle } from '#lib/db/services/premisesMap.js'
import { premisesMapStorage } from '#lib/indoor/server/storage.js'

// TOC: Exact source read | Optimistic append-only save
const identity = z.object({
  locationId: z.string().min(1).max(200),
  mapId: z.string().min(1).max(200),
  hash: z.string().regex(/^[a-f0-9]{64}$/),
  assetId: z.string().max(200),
})

/** Read calibration only for the building's currently published map and model.
 * @param input Exact source identities. @returns Latest saved calibration and its revision.
 */
export const getLocationPlanCalibration = guardedQuery(identity, async (input, ctx) => {
  await authorizeExteriorLocation(ctx, input.locationId)
  const row = await ctx.db.get<{ revision: number; calibration: string }>(sql`
    SELECT c.revision,c.calibration FROM locationPlanCalibration c
    JOIN locationPremisesMap l ON l.locationId=c.locationId AND l.mapId=c.mapId
    JOIN premisesMap m ON m.id=c.mapId AND m.publishedHash=c.hash
    LEFT JOIN locationExteriorModel e ON e.locationId=c.locationId
    WHERE c.locationId=${input.locationId} AND c.mapId=${input.mapId} AND c.hash=${input.hash}
      AND c.assetId=${input.assetId} AND c.assetId=COALESCE(e.assetId,'')
    ORDER BY c.revision DESC LIMIT 1`)
  return row
    ? {
        revision: row.revision,
        calibration: planCalibrationSchema.parse(JSON.parse(row.calibration)),
      }
    : null
})

/** Save reviewed calibration without modifying drawing coordinates or existing capture pins.
 * @param input Exact sources, previous revision and reviewed transform.
 * @returns New revision. @remarks Source replacement and concurrent saves reject stale edits atomically.
 */
export const saveLocationPlanCalibration = guardedCommand(
  identity.extend({
    expectedRevision: z.number().int().nonnegative(),
    calibration: planCalibrationSchema,
  }),
  async (input, ctx) => {
    if (!ctx.user.superAdmin || ctx.user.isAnonymous) error(403, 'SUPER_ADMIN_REQUIRED')
    await authorizeExteriorLocation(ctx, input.locationId)
    const source =
      await ctx.db.get(sql`SELECT 1 FROM locationPremisesMap l JOIN premisesMap m ON m.id=l.mapId
    WHERE l.locationId=${input.locationId} AND l.mapId=${input.mapId} AND m.publishedHash=${input.hash}`)
    if (!source) error(409, 'The published plan changed. Reload before saving.')
    const bucket = premisesMapStorage(ctx.event.locals.platform)
    const bundle = await readMapBundle(bucket, input.mapId, input.hash)
    if (bundle.data.coordinateSpace !== 'image-pixels')
      error(400, 'This plan already uses geographic coordinates.')
    const calibration = input.calibration
    if (calibration.registration)
      calibration.registration.rotation = calibration.rotation
    const saved = await appendPlanCalibration(ctx.db, ctx.user.id, input)
    if (!saved)
      error(409, 'The plan, model or calibration changed. Reload before saving.')
    return saved
  },
)
