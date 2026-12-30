// DRIZZLE
import { sql, type SQL } from 'drizzle-orm'
// DOMAIN
import { equalLocationValue } from '#lib/locations/baseline.js'
import { periodLabels } from '#lib/locations/operatingPeriod.js'
import { LocalLocationAddressSchema } from '#lib/addresses/localLocationAddress.js'
import { LocationFactsSchema } from '#lib/locations/validation.js'
// SERVICES
import { canonicalLocationSQL } from './locationRedirect'
import { relationshipScopeSql } from './locationRelationships'
// TYPES
import type { Database } from '#lib/types.js'
import type { LocationFacts } from '#lib/locations/model.js'

// TABLE OF CONTENTS
// 1. Scoped period evidence
// 2. Existing and new link defaults

/** Resolve asserted tenancies through the same scope as relationship review.
 * @param locationId Canonical establishment. @param scope Authorized organisation.
 * @returns Visible periods with immutable addresses. A container alone is not historical address evidence.
 */
function periodsSQL(locationId: string, scope: string): SQL {
  return sql`SELECT r.id, r.relationshipId, r.occupancyState AS state,
    r.addressRevisionId, r.effectiveFrom, r.effectiveTo, a.addressId, a.components, a.geometry
    FROM locationOccupancyHead r
    LEFT JOIN addressRevision a ON a.id=r.addressRevisionId
    WHERE ${canonicalLocationSQL(sql`r.establishmentLocationId`)}=${locationId}
    AND r.assertionState='asserted' AND r.occupancyState IN ('current','former')
    AND ${relationshipScopeSql('locationOccupancy', scope)}
    AND EXISTS(SELECT 1 FROM location l WHERE l.id=${locationId}
      AND (l.state!='manual' OR l.ownerOrganisationId=${scope}))
    AND (r.containerLocationId IS NULL OR EXISTS(SELECT 1 FROM location l
      WHERE l.id=${canonicalLocationSQL(sql`r.containerLocationId`)}
      AND (l.state!='manual' OR l.ownerOrganisationId=${scope})))`
}

/** Read selectable periods without attaching the establishment's latest marker to an old address.
 * @param db Request database. @param locationId Canonical establishment. @param scope Authorized organisation.
 * @returns Periods with usable address and point evidence plus a write fence.
 */
export async function operatingPeriods(
  db: Database,
  locationId: string,
  scope: string,
) {
  const query = periodsSQL(locationId, scope)
  const rows = await db.all<{
    id: string
    relationshipId: string
    state: 'current' | 'former'
    effectiveFrom: string | null
    effectiveTo: string | null
    addressRevisionId: string | null
    addressId: string | null
    components: string | null
    geometry: string | null
  }>(sql`${query} ORDER BY state, r.recordedAt DESC, r.id`)
  const today = new Date().toISOString().slice(0, 10)
  const choices = rows.flatMap(row => {
    if (!row.addressId || !row.addressRevisionId || !row.components || !row.geometry)
      return []
    if (
      row.state === 'current' &&
      (row.effectiveTo ||
        (row.effectiveFrom &&
          row.effectiveFrom > today.slice(0, row.effectiveFrom.length)))
    )
      return []
    const address = LocalLocationAddressSchema.safeParse(JSON.parse(row.components))
    const point = LocationFactsSchema.shape.location.shape.geometry.safeParse(
      JSON.parse(row.geometry),
    )
    if (!address.success || !point.success) return []
    const labels = address.data.i18n
    const label =
      labels.en?.formattedAddress.trim() ||
      Object.values(labels).find(value => value.formattedAddress.trim())
        ?.formattedAddress
    if (!label) return []
    return [
      {
        id: row.id,
        relationshipId: row.relationshipId,
        state: row.state,
        label,
        geometry: point.data,
        canonical: {
          addressId: row.addressId,
          revisionId: row.addressRevisionId,
          content: address.data,
        },
      },
    ]
  })
  // Fence competing current assertions as well as replacements and organisation suppressions.
  const guard = sql`(SELECT json_group_array(id) FROM (SELECT id FROM (${query}) ORDER BY id))=${JSON.stringify(rows.map(row => row.id).sort())}`
  return {
    choices,
    guard,
    currentCount: rows.filter(row => row.state === 'current').length,
  }
}

type Period = Awaited<ReturnType<typeof operatingPeriods>>['choices'][number]

/** Match an accepted revision across a current-to-former change without guessing among prior sites.
 * @param db Request database. @param choices Scoped periods. @param link Accepted Feature evidence.
 * @returns Matched period, or undefined when the evidence is ambiguous.
 */
export async function selectedPeriod(
  db: Database,
  choices: Period[],
  link: {
    occupancyRevisionId?: string | null
    addressRevisionId?: string | null
    geometry: unknown
  },
): Promise<Period | undefined> {
  if (link.occupancyRevisionId) {
    const accepted = await db.get<{ relationshipId: string }>(
      sql`SELECT relationshipId FROM locationOccupancy WHERE id=${link.occupancyRevisionId}`,
    )
    return choices.find(row => row.relationshipId === accepted?.relationshipId)
  }
  const matches = choices.filter(row =>
    link.addressRevisionId
      ? row.canonical.revisionId === link.addressRevisionId
      : equalLocationValue(row.geometry, link.geometry),
  )
  if (matches.length === 1) return matches[0]
  if (link.addressRevisionId || matches.length) return undefined
  const former = choices.filter(row => row.state === 'former')
  return former.length === 1 ? former[0] : undefined
}

/** Select only a unique current period for a new establishment association.
 * @param db Request database. @param locationId Selected Location. @param scope Authorized owner.
 * @param facts Effective Location facts.
 * @returns Immutable binding and matching projection for a new link, if available.
 */
export async function currentPeriod(
  db: Database,
  locationId: string,
  scope: string,
  facts: LocationFacts,
) {
  const { choices, guard, currentCount } = await operatingPeriods(db, locationId, scope)
  const period = choices.find(row => row.state === 'current')
  if (!period || currentCount !== 1) return null
  return {
    guard,
    binding: {
      occupancyRevisionId: period.id,
      addressRevisionId: period.canonical.revisionId,
      acceptedGeometry: period.geometry,
    },
    facts: {
      ...facts,
      location: {
        geometry: period.geometry,
        address: {
          status: 'unresolved' as const,
          canonical: period.canonical,
          rawSource: {},
          displayOverrides: periodLabels(period.canonical),
          fallbackDisplay: {},
          address2dId: null,
          address3dId: null,
          address3dUnitId: null,
          snapshotId: null,
        },
      },
    },
  }
}
