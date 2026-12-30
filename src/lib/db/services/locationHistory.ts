// DRIZZLE
import { sql } from 'drizzle-orm'
// DOMAIN
import { resolveFeatureLocation } from '#lib/locations/resolve.js'
import { FeatureLocationOverridesSchema } from '#lib/locations/validation.js'
import { readLocationFacts } from '#lib/locations/factsSnapshot.js'
import { resolveSharedCorrections } from '#lib/locations/sharedCorrection.js'
import { diffRevisionValues } from '#lib/revisions/diff.js'
// TYPES
import type { Database } from '#lib/types.js'
import type { OrganisationHistoryPage } from './resourceHistory'
import type { RevisionValue } from '#lib/revisions/value.js'

type RecordChange = {
  id: string
  seq: number
  createdAt: string
  actorId: string | null
  actorName: string | null
  username: string | null
  displayUsername: string | null
  image: string | null
  kind: 'local' | 'saanseoi' | 'shared' | 'manual'
  facts: string
  patch: string | null
}

/** Keep provenance, raw address payloads and private cross-record references out of the viewer.
 * @param row Source snapshot or immutable correction at this point in the record's history.
 * @returns Displayable field values for the shared comparison UI.
 */
function visibleValues(row: RecordChange): RevisionValue {
  const source = readLocationFacts(row.facts)
  const facts =
    row.kind === 'shared' && row.patch
      ? resolveSharedCorrections(source, JSON.parse(row.patch), false).facts
      : row.kind === 'manual' && row.patch
        ? resolveFeatureLocation(
            source,
            source.location,
            FeatureLocationOverridesSchema.parse(JSON.parse(row.patch)),
          )
        : source
  const values = {
    names: facts.names,
    brands: facts.brands?.map(brand => brand.names),
    branch: facts.branch,
    format: facts.format,
    phoneNumber: facts.phoneNumber,
    websites: facts.websites,
    emails: facts.emails,
    socials: facts.socials,
    address: facts.location?.address.authored?.i18n,
    unit: facts.location?.address.authored?.unit,
    coordinates: facts.location?.geometry.coordinates,
    accessibility: facts.accessibility,
    operatingStatus: facts.operatingStatus,
    buildingStatus: facts.buildingStatus,
  }
  return JSON.parse(JSON.stringify(values))
}

/** Page through the authorized Location's source and correction timeline.
 * @param db Request database. @param identity Persisted and authorized record scope.
 * @param before Exclusive sequence cursor. @returns Newest-first changes and a continuation cursor.
 * @remarks Private organisation revisions are included only on that owner's manual record.
 */
export async function readLocationHistory(
  db: Database,
  identity: {
    id: string
    state: string
    ownerOrganisationId: string | null
  },
  before?: number,
): Promise<OrganisationHistoryPage> {
  // Scope every stream to this identity and fence owner and visibility changes in the read.
  const rows = await db.all<RecordChange>(sql`WITH events AS (
    SELECT r.id,r.createdAt,r.origin kind,r.id sourceId,NULL patch,
      CASE WHEN r.origin='local' THEN json_extract(r.rawSource,'$.actorId') END actorId
    FROM locationRevision r WHERE r.locationId=${identity.id}
      AND (${identity.state}!='linked' OR r.origin='saanseoi')
    UNION ALL
    SELECT s.id,s.createdAt,'shared',s.sourceRevisionId,s.corrections,s.actorId
    FROM locationSharedRevision s WHERE s.locationId=${identity.id} AND ${identity.state}!='manual'
    UNION ALL
    SELECT o.id,o.createdAt,'manual',(SELECT r.id FROM locationRevision r WHERE r.locationId=o.locationId AND r.createdAt<=o.createdAt ORDER BY r.version DESC LIMIT 1),o.overrides,o.actorId
    FROM organisationLocation o WHERE o.locationId=${identity.id} AND ${identity.state}='manual' AND o.organisationId=${identity.ownerOrganisationId}
  ), numbered AS (
    SELECT *,row_number() OVER(ORDER BY createdAt,kind IN ('shared','manual'),id) seq FROM events
  )
  SELECT n.*,r.facts,u.name actorName,u.username,u.displayUsername,u.image FROM numbered n
  JOIN locationRevisionContent r ON r.id=n.sourceId AND r.locationId=${identity.id}
  JOIN location l ON l.id=r.locationId AND l.state=${identity.state} AND l.ownerOrganisationId IS ${identity.ownerOrganisationId}
  LEFT JOIN user u ON u.id=n.actorId
  WHERE n.seq<${before ?? Number.MAX_SAFE_INTEGER} ORDER BY n.seq DESC LIMIT 21`)
  // Include one predecessor across the page boundary to compare the oldest visible entry.
  const snapshots = rows.map(visibleValues)
  return {
    available: true,
    nextCursor: rows.length > 20 ? rows[19].seq : null,
    entries: rows.slice(0, 20).map((row, index) => ({
      id: row.id,
      createdAt: row.createdAt,
      previousCreatedAt: rows[index + 1]?.createdAt,
      initial: !rows[index + 1],
      actorId: row.actorId ?? 'system',
      origin: row.actorId ? 'user' : 'system',
      actor: row.actorId
        ? {
            name: row.actorName,
            username: row.username,
            displayUsername: row.displayUsername,
            image: row.image,
          }
        : null,
      reason:
        row.kind === 'shared'
          ? 'Shared Location updated'
          : row.kind === 'saanseoi'
            ? 'SaanSeoi import'
            : row.seq === 1
              ? 'Location created'
              : 'Location updated',
      changes: rows[index + 1]
        ? diffRevisionValues(
            { present: true, value: snapshots[index + 1] },
            { present: true, value: snapshots[index] },
          )
        : [],
    })),
  }
}
