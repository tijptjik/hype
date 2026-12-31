// DRIZZLE
import { sql } from 'drizzle-orm'
// DOMAIN
import {
  primaryBuildingStreet,
  buildingStreetContent,
} from '#lib/locations/buildingStreetAddresses.js'
import { localAddressContent } from '#lib/addresses/locationDraft.js'
import { emptyFeatureAddress } from '#lib/addresses/featureAddress.js'
import { readLocationFacts } from '#lib/locations/factsSnapshot.js'
import { VenueLevel } from '#lib/locations/venueLevel.js'
// SERVICES
import { readSharedLocationCorrection } from './locationShared'
import { readBuildingStreets } from './buildingStreetAddresses'
import { relationshipScopeSql } from './locationRelationships'
import { currentLocationFacts } from './locationReadProjection'
// TYPES
import type { Database } from '#lib/types.js'

type PhysicalRow = {
  id: string
  facts: string
  version: number
  name: string
  unitId: string | null
}
const snapshot = sql`p.id,c.facts,c.version,coalesce(json_extract(c.rawSource,'$.unit_id'),(SELECT json_extract(initial.rawSource,'$.unit_id') FROM locationRevision initial WHERE initial.locationId=p.id AND initial.version=1)) unitId,coalesce(json_extract(c.facts,'$.i18n.en.name'),p.id) name`
const latest = sql`JOIN locationRevisionContent c ON c.locationId=p.id AND c.version=(SELECT max(version) FROM locationRevision WHERE locationId=p.id)`

/** Resolve only current direct members of the exact occupied Building.
 * @param db Request database. @param lease Current occupancy revision.
 * @param scope Authorized organisation. @param part Optional exact target.
 * @returns Effective physical parts, excluding suppressed memberships.
 */
export async function mappedParts(
  db: Database,
  lease: string,
  scope: string | null,
  part?: string,
) {
  const rows = await db.all<PhysicalRow>(sql`SELECT DISTINCT ${snapshot}
 FROM locationMembershipHead r JOIN location p ON p.id=r.childLocationId ${latest}
 JOIN locationOccupancyHead o ON o.containerLocationId=r.parentLocationId AND o.id=${lease}
 JOIN location b ON b.id=r.parentLocationId AND b.class='building' AND b.state!='redirect'
 WHERE p.class='building_part' AND p.state!='redirect' AND (p.ownerOrganisationId IS NULL OR p.ownerOrganisationId=${scope})
 AND (b.ownerOrganisationId IS NULL OR b.ownerOrganisationId=${scope})
 AND (o.scopeOrganisationId=${scope} OR (o.scopeOrganisationId IS NULL AND NOT EXISTS(SELECT 1 FROM locationOccupancyHead x WHERE x.relationshipId=o.relationshipId AND x.scopeOrganisationId=${scope})))
 AND o.assertionState='asserted' AND o.occupancyState='current'
 AND (o.effectiveFrom IS NULL OR o.effectiveFrom<=date('now')) AND (o.effectiveTo IS NULL OR o.effectiveTo>date('now'))
 AND r.assertionState='asserted' AND r.membershipState='current' AND ${relationshipScopeSql('locationMembership', scope)}
 AND (r.effectiveFrom IS NULL OR r.effectiveFrom<=date('now')) AND (r.effectiveTo IS NULL OR r.effectiveTo>date('now'))
 AND ${part ? sql`p.id=${part}` : sql`1`} ORDER BY name`)
  return Promise.all(
    rows.map(async row => {
      const facts = await currentLocationFacts(
        db,
        row.id,
        readLocationFacts(row.facts),
        scope,
      )
      const unit =
        facts.location.address.authored?.unit ??
        facts.location.address.canonical?.content.unit
      const level = VenueLevel.safeParse({
        floorType: unit?.floorType,
        floorRef: unit?.floorRef,
      })
      return {
        id: row.id,
        name: facts.names.en || row.name,
        version: row.version,
        unitId: row.unitId,
        level: level.success ? level.data : null,
        position: facts.location,
      }
    }),
  )
}

/** Resolve unambiguous building tenancy without replacing historical corrections or legacy placements.
 * @param db Request database. @param venue Operational identity. @param scope Authorized organisation.
 * @returns Building and retained address preference when opted into inheritance.
 */
export async function tenancy(db: Database, venue: string, scope: string | null) {
  const rows = await db.all<
    PhysicalRow & {
      lease: string
      root: string
      owner: string | null
      custom: number
      recordedAt: string
    }
  >(sql`SELECT ${snapshot},r.id lease,r.relationshipId root,r.scopeOrganisationId owner,
 r.recordedAt,(v.state='manual' AND (SELECT json_extract(facts,'$.common.location.address') FROM locationRevision WHERE locationId=v.id ORDER BY version DESC LIMIT 1)
 IS NOT (SELECT json_extract(facts,'$.common.location.address') FROM locationRevision WHERE locationId=v.id AND createdAt<=r.recordedAt ORDER BY version DESC LIMIT 1)) custom
 FROM locationOccupancyHead r JOIN location v ON v.id=r.establishmentLocationId
 JOIN location p ON p.id=r.containerLocationId ${latest}
 WHERE r.establishmentLocationId=${venue} AND p.class='building' AND p.state!='redirect'
 AND (p.ownerOrganisationId IS NULL OR p.ownerOrganisationId=${scope})
 AND r.assertionState='asserted' AND r.occupancyState='current' AND ${relationshipScopeSql('locationOccupancy', scope)}
 AND (r.effectiveFrom IS NULL OR r.effectiveFrom<=date('now')) AND (r.effectiveTo IS NULL OR r.effectiveTo>date('now'))
 AND json_extract(r.provenance,'$.process') IN ('wyndham-indoor','building-tenancy') LIMIT 2`)
  if (rows.length !== 1) return null
  const { facts, custom, recordedAt, unitId: _unit, ...host } = rows[0]
  // A correction predating the lease remains historical evidence, not an override of the new host.
  const correction = await readSharedLocationCorrection(db, venue)
  const edited = correction ? JSON.parse(correction.corrections).location : null
  const effective = await currentLocationFacts(
    db,
    host.id,
    readLocationFacts(facts),
    scope,
  )
  // Overlay only the primary street so building and complex fields survive.
  const streets = await readBuildingStreets(db, host.id, scope)
  const street =
    primaryBuildingStreet(streets) ?? (streets.length === 1 ? streets[0] : undefined)
  if (street) {
    const source = effective.location.address
    const content = localAddressContent({ ...emptyFeatureAddress(), source })
    for (const [tag, fields] of Object.entries(buildingStreetContent(street).i18n)) {
      content.i18n[tag] = { ...content.i18n[tag], ...fields, formattedAddress: '' }
    }
    effective.location.address = { ...source, authored: content }
  }
  return {
    ...host,
    name: effective.names.en || host.name,
    position: effective.location,
    custom: Boolean(
      custom || (edited?.choice?.mode === 'override' && edited.editedAt > recordedAt),
    ),
  }
}
