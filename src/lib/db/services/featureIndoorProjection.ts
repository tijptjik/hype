// DRIZZLE
import { sql, type SQL } from 'drizzle-orm'

// SERVICES
import { venueAreas } from './venueArea'
// TYPES
import type { Database } from '#lib/types.js'

/** Project the source unit of a Feature's accepted current occupancy.
 * @returns A LandsD unit ID, or null when no accepted, accessible placement exists.
 * @remarks Apply only within independently authorized root Feature queries. Uses the
 * accepted revision rather than a newer occupancy head; source correlation survives publication.
 */
export function featureIndoorUnitSQL(): SQL<string | null> {
  return sql<string | null>`(SELECT substr(d.sourceKey,17)
    FROM featureLocation fp
    JOIN locationOccupancy o ON o.id=fp.occupancyRevisionId AND o.establishmentLocationId=fp.locationId
    JOIN location tenant ON tenant.id=fp.locationId
    JOIN location unit ON unit.id=o.containerLocationId
    JOIN locationCanonicalDraft d ON d.locationId=unit.id
    WHERE fp.featureId="feature"."id" AND "feature"."isDraft"=0
      AND o.assertionState='asserted' AND o.occupancyState='current'
      AND d.sourceKey LIKE 'landsd-mtr-unit:%'
      AND (o.scopeOrganisationId IS NULL OR o.scopeOrganisationId=(SELECT organisationId FROM project WHERE id="feature"."projectId"))
      AND (tenant.state!='manual' OR tenant.ownerOrganisationId=(SELECT organisationId FROM project WHERE id="feature"."projectId"))
      AND (unit.state!='manual' OR unit.ownerOrganisationId=(SELECT organisationId FROM project WHERE id="feature"."projectId")))`
}

/** Hydrate single-Area markers for already-authorized Feature rows, respecting explicit pins.
 * @param db Request database. @param rows Mutable response rows, never historical or stored snapshots.
 * @returns Completion after attaching current room coordinates and viewer unit IDs.
 */
export async function projectMappedMarkers(
  db: Database,
  rows: Record<string, unknown>[],
): Promise<void> {
  const byId = new Map(rows.filter(row => row.geometry).map(row => [row.id, row]))
  if (!byId.size) return
  const links = await db.all<{
    featureId: string
    venue: string
    area: string
    scope: string
  }>(sql`SELECT b.featureId,b.locationId venue,json_extract(b.acceptancePolicy,'$.areaIds[0]') area,p.organisationId scope
 FROM featureLocation b JOIN feature f ON f.id=b.featureId JOIN project p ON p.id=f.projectId JOIN location l ON l.id=b.locationId
 WHERE b.featureId IN (SELECT value FROM json_each(${JSON.stringify([...byId.keys()])}))
 AND l.state!='redirect' AND (l.ownerOrganisationId IS NULL OR l.ownerOrganisationId=p.organisationId)
 AND json_array_length(b.acceptancePolicy,'$.areaIds')=1 AND b.acceptedGeometry IS NULL
 AND (coalesce(json_extract(b.acceptedOverrides,'$.location.mode'),'inherit')='inherit' OR json_extract(b.acceptedOverrides,'$.location.scope')='address')`)
  for (const [scope, group] of Map.groupBy(links, link => link.scope)) {
    const areas = await venueAreas(db, [...new Set(group.map(l => l.venue))], scope)
    for (const link of group) {
      const target = areas.find(a => a.id === link.area && a.venueId === link.venue)
      const row = byId.get(link.featureId)
      if (row && target?.partId && target.geometry?.type === 'Point') {
        row.geometry = target.geometry
        if (target.unitId) row.indoorUnitId = target.unitId
      }
    }
  }
}
