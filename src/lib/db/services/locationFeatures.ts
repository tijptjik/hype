// DRIZZLE
import { and, eq, gt, sql, type SQL } from 'drizzle-orm'
// RELATIONSHIPS
import { canonicalLocationSQL } from './locationRedirect'
// SCHEMA
import { feature } from '#lib/db/schema/feature.js'
import { project } from '#lib/db/schema/project.js'
import { organisation } from '#lib/db/schema/organisation.js'
// TYPES
import type { Database, LocaleKey } from '#lib/types.js'
import type { FeatureAuthTarget } from '#lib/api/services/authz/feature.js'

// +++ Table Of Contents
// ═══════════════════════
// TABLE OF CONTENTS
// ═══════════════════════
//
// 1. Authorized reverse lookup
// - listLocationLinkedFeatures
// 2. Shared relationship predicate
// - locationFeatureCondition
// ---

export type LocationLinkedFeature = {
  id: string
  title: string
  projectId: string
  projectName: string
  layerId: string
  layerName: string
  isPublished: boolean
  isArchived: boolean
  isDraft: boolean
}
export type LocationLinkedFeaturePage = {
  data: LocationLinkedFeature[]
  nextCursor: string | null
}

/** List current reverse associations without granting Feature access through a Location.
 * @param db Request-local database.
 * @param input Location ID, locale, cursor, and the caller's normal Feature read decision.
 * @returns Up to 25 readable Feature summaries and an accessible-row cursor.
 * @remarks Past placements use exact retained relationship references and current Feature authority. Permissions are evaluated before output pagination. Bounded internal scans include
 * drafts and archived rows when authorized; historical or unlinked associations are excluded. Associated building/part listings include current scoped physical descendants and current occupants, deduplicated before pagination. Former and unconfirmed occupants are excluded; placed/past views retain exact accepted placement semantics.
 */
export async function listLocationLinkedFeatures(
  db: Database,
  input: {
    locationId: string
    view?: 'associated' | 'placed' | 'past'
    locale: LocaleKey
    after?: string
    canRead: (
      probe: FeatureAuthTarget & { isPublished: boolean; isArchived: boolean },
    ) => boolean
  },
): Promise<LocationLinkedFeaturePage> {
  const visible: LocationLinkedFeature[] = []
  let after = input.after
  do {
    // Hydrate only a bounded set of current links; ancestry is read from the persisted Project.
    const rows = await db
      .select({
        id: feature.id,
        projectId: feature.projectId,
        layerId: feature.layerId,
        organisationId: project.organisationId,
        resourceHubId: organisation.hubId,
        isPublished: feature.isPublished,
        isArchived: feature.isArchived,
        isDraft: feature.isDraft,
        title: sql<string>`coalesce((SELECT title FROM featureI18n WHERE featureId=${feature.id} AND title!='' ORDER BY CASE locale WHEN ${input.locale} THEN 0 WHEN 'en' THEN 1 ELSE 2 END,locale LIMIT 1),${feature.id})`,
        projectName: sql<string>`coalesce((SELECT coalesce(nullif(nameShort,''),name) FROM projectI18n WHERE projectId=${feature.projectId} ORDER BY CASE locale WHEN ${input.locale} THEN 0 WHEN 'en' THEN 1 ELSE 2 END,locale LIMIT 1),${feature.projectId})`,
        layerName: sql<string>`coalesce((SELECT coalesce(nullif(nameShort,''),name) FROM layerI18n WHERE layerId=${feature.layerId} ORDER BY CASE locale WHEN ${input.locale} THEN 0 WHEN 'en' THEN 1 ELSE 2 END,locale LIMIT 1),${feature.layerId})`,
      })
      .from(feature)
      .innerJoin(project, eq(project.id, feature.projectId))
      .innerJoin(organisation, eq(organisation.id, project.organisationId))
      .where(
        and(
          locationFeatureCondition(input.locationId, input.view),
          after ? gt(feature.id, after) : undefined,
        ),
      )
      .orderBy(feature.id)
      .limit(80)
    for (const row of rows) {
      if (!input.canRead(row)) continue
      const {
        organisationId: _organisationId,
        resourceHubId: _resourceHubId,
        ...summary
      } = row
      visible.push(summary)
      if (visible.length === 26)
        return { data: visible.slice(0, 25), nextCursor: visible[24].id }
    }
    after = rows.length === 80 ? rows.at(-1)?.id : undefined
  } while (after)
  return { data: visible, nextCursor: null }
}

/** Resolve the exact Location relationship predicate shared by both feature lists.
 * @param locationId Persisted subject Location.
 * @param view Association, current accepted placement or retained past placement.
 * @returns A narrowing predicate; callers must independently enforce Location and Feature access.
 */
export function locationFeatureCondition(
  locationId: string,
  view: 'associated' | 'placed' | 'past' = 'associated',
): SQL {
  return view === 'placed'
    ? sql`EXISTS(SELECT 1 FROM featureLocationMembership m WHERE m.featureId=${feature.id} AND m.containerLocationId=${locationId})`
    : view === 'past'
      ? sql`EXISTS(SELECT 1 FROM featureLocationHistory h WHERE h.featureId=${feature.id}
                AND NOT EXISTS(SELECT 1 FROM featureLocation live WHERE live.featureId=h.featureId AND live.version=h.version)
                AND (EXISTS(SELECT 1 FROM json_each(h.policySnapshot,'$.areaIds') a WHERE a.value=${locationId})
                  OR h.locationId=${locationId}
                  OR EXISTS(SELECT 1 FROM locationOccupancy o WHERE o.id=h.occupancyRevisionId AND o.containerLocationId=${locationId})
                  OR EXISTS(SELECT 1 FROM locationMembership m JOIN json_each(h.membershipRevisionIds) j ON j.value=m.id WHERE m.parentLocationId=${locationId} OR m.childLocationId=${locationId})))`
      : sql`EXISTS(
                WITH RECURSIVE physical(id) AS (
                  SELECT ${locationId}
                  UNION
                  SELECT ${canonicalLocationSQL(sql`m.childLocationId`)} FROM physical p
                  JOIN location parent ON parent.id=p.id AND parent.matchingType IN ('building','building_part')
                  JOIN locationMembershipHead m ON ${canonicalLocationSQL(sql`m.parentLocationId`)}=p.id
                  JOIN location child ON child.id=${canonicalLocationSQL(sql`m.childLocationId`)} AND child.matchingType='building_part'
                  WHERE m.assertionState='asserted' AND m.membershipState='current'
                    AND (child.state!='manual' OR child.ownerOrganisationId=(SELECT organisationId FROM project WHERE id=${feature.projectId}))
                    AND (m.scopeOrganisationId=(SELECT organisationId FROM project WHERE id=${feature.projectId}) OR (m.scopeOrganisationId IS NULL AND NOT EXISTS(
                      SELECT 1 FROM locationMembershipHead override WHERE override.relationshipId=m.relationshipId AND override.scopeOrganisationId=(SELECT organisationId FROM project WHERE id=${feature.projectId}))))
                ), related(id,occupancy) AS (
                  SELECT id,NULL FROM physical
                  UNION
                  SELECT ${canonicalLocationSQL(sql`o.establishmentLocationId`)},o.id FROM locationOccupancyHead o
                  JOIN physical p ON p.id=${canonicalLocationSQL(sql`o.containerLocationId`)}
                  JOIN location container ON container.id=p.id AND container.matchingType IN ('building','building_part')
                  JOIN location tenant ON tenant.id=${canonicalLocationSQL(sql`o.establishmentLocationId`)}
                  WHERE o.assertionState='asserted' AND o.occupancyState='current'
                    AND (tenant.state!='manual' OR tenant.ownerOrganisationId=(SELECT organisationId FROM project WHERE id=${feature.projectId}))
                    AND (o.scopeOrganisationId=(SELECT organisationId FROM project WHERE id=${feature.projectId}) OR (o.scopeOrganisationId IS NULL AND NOT EXISTS(
                      SELECT 1 FROM locationOccupancyHead override WHERE override.relationshipId=o.relationshipId AND override.scopeOrganisationId=(SELECT organisationId FROM project WHERE id=${feature.projectId}))))
                ) SELECT 1 FROM featureLocation linked WHERE linked.featureId=${feature.id}
                  AND (EXISTS(SELECT 1 FROM related r WHERE r.id=linked.locationId AND
                    (r.occupancy IS NULL OR coalesce(json_array_length(linked.acceptancePolicy,'$.areaIds'),0)=0
                      OR EXISTS(SELECT 1 FROM json_each(linked.acceptancePolicy,'$.areaIds') target
                        JOIN venueArea a ON a.areaId=target.value WHERE a.placed=1 AND a.occupancyId=r.occupancy)))
                    OR EXISTS(SELECT 1 FROM json_each(linked.acceptancePolicy,'$.areaIds') a WHERE a.value=${locationId})))`
}
