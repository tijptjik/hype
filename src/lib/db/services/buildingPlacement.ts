// DRIZZLE
import { sql, type SQL } from 'drizzle-orm'
// DB
import { physicalBuildingMembers } from './physicalBuilding.js'
// DOMAIN
import {
  placementKey,
  type BuildingPlacement,
} from '#lib/locations/buildingPlacement.js'
// TYPES
import type { Database } from '#lib/types.js'

/** Append a floor or slice assignment only while its sources, scope and membership still match.
 * @param db Authorized database. @param actorId Reviewing user. @param input Validated source and assignment.
 * @param sourceFence Current published drawing predicate, or a constant for an asset-fenced slice.
 * @returns New revision, or undefined for a conflicting write.
 */
export async function appendBuildingPlacement(
  db: Database,
  actorId: string,
  input: {
    locationId: string
    organisationId: string | null
    assetId: string
    inheritedRevision?: number
    expectedRevision: number
    placement: BuildingPlacement
  },
  sourceFence: SQL,
): Promise<{ revision: number } | undefined> {
  const { locationId, organisationId, assetId, expectedRevision, placement: p } = input
  const key = placementKey(p),
    scope = organisationId ?? '',
    revision = expectedRevision + 1
  // Check the exact current model, publication, effective members and prior revision atomically.
  const saved = await db.get<{
    revision: number
  }>(sql`INSERT INTO locationBuildingPlacement(locationId,scope,sourceKey,revision,placement,actorId,savedAt)
    SELECT ${locationId},${scope},${key},${revision},${JSON.stringify(p)},${actorId},${new Date().toISOString()}
    WHERE ${sourceFence} AND COALESCE((SELECT assetId FROM locationExteriorModel WHERE locationId=${locationId}),'')=${assetId}
    AND NOT EXISTS(SELECT 1 FROM json_each(${JSON.stringify(p.coverage.members)}) chosen WHERE NOT EXISTS(
      SELECT 1 FROM json_each(${physicalBuildingMembers(sql`${locationId}`, organisationId)}) m WHERE m.value->>'$.childLocationId'=chosen.value))
    AND (${scope}='' OR ${expectedRevision}>0 OR ${input.inheritedRevision ?? 0}=COALESCE((SELECT MAX(revision) FROM locationBuildingPlacement WHERE locationId=${locationId} AND scope='' AND sourceKey=${key}),0))
    AND ${expectedRevision}=COALESCE((SELECT MAX(revision) FROM locationBuildingPlacement WHERE locationId=${locationId} AND scope=${scope} AND sourceKey=${key}),0)
    RETURNING revision`)
  return saved
}

/** Select the latest organisation override or shared placement for each source. @param scope Current organisation. @returns Predicate for placement alias p. */
export function effectivePlacementHead(scope: string | null): SQL {
  return sql`p.scope IN ('',${scope ?? ''}) AND p.revision=(SELECT MAX(q.revision) FROM locationBuildingPlacement q WHERE q.locationId=p.locationId AND q.scope=p.scope AND q.sourceKey=p.sourceKey)
    AND (p.scope=${scope ?? ''} OR NOT EXISTS(SELECT 1 FROM locationBuildingPlacement q WHERE q.locationId=p.locationId AND q.scope=${scope ?? ''} AND q.sourceKey=p.sourceKey))`
}
