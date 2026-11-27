// DRIZZLE
import { sql } from 'drizzle-orm'
// TYPES
import type { Database } from '#lib/types.js'
import type { PlanCalibration } from '#lib/indoor/planCalibration.js'

/** Append a calibration only while both sources and the previous revision still match.
 * @param db Authorized database. @param actorId Reviewing administrator. @param input Exact sources and reviewed calibration.
 * @returns Saved revision, or undefined when a source or prior revision changed.
 */
export async function appendPlanCalibration(
  db: Database,
  actorId: string,
  input: {
    locationId: string
    mapId: string
    hash: string
    assetId: string
    expectedRevision: number
    calibration: PlanCalibration
  },
): Promise<{ revision: number } | undefined> {
  const { locationId, mapId, hash, assetId, expectedRevision } = input
  // Fence both linked sources and the prior revision in the same insertion.
  const saved = await db.get<{ revision: number }>(sql`
    INSERT INTO locationPlanCalibration (locationId,mapId,hash,assetId,revision,calibration,actorId,savedAt)
    SELECT ${locationId},${mapId},${hash},${assetId},${expectedRevision + 1},${JSON.stringify(input.calibration)},${actorId},${new Date().toISOString()}
    WHERE EXISTS (SELECT 1 FROM locationPremisesMap l JOIN premisesMap m ON m.id=l.mapId
      LEFT JOIN locationExteriorModel e ON e.locationId=l.locationId
      WHERE l.locationId=${locationId} AND l.mapId=${mapId} AND m.publishedHash=${hash} AND COALESCE(e.assetId,'')=${assetId})
    AND ${expectedRevision}=COALESCE((SELECT MAX(revision) FROM locationPlanCalibration
      WHERE locationId=${locationId} AND mapId=${mapId} AND hash=${hash} AND assetId=${assetId}),0)
    RETURNING revision`)
  return saved
}
