// SVELTEKIT
import { error } from '@sveltejs/kit'
// DRIZZLE
import { sql } from 'drizzle-orm'
// DOMAIN
import { expandLocationMatchingTypes } from '#lib/locations/taxonomy.js'
import { targetLocationKinds } from '#lib/features/locationPolicy.js'
// TYPES
import type { Database } from '#lib/types.js'
import type { FeatureType } from '#lib/features/intents.js'
import type { RecorderPlacement } from '#lib/fieldResearch/recorder.js'
import type { FeatureRevisionContent } from '#lib/revisions/featureContent.js'

type Placement = FeatureRevisionContent['placement']

/**
 * Check the configured Feature intent before linking or reclassifying a placed capture.
 * @param kind Persisted Location kind. @param type Configured intent. @param context Feature target context.
 * @returns Normally when the selected kind is permitted.
 */
export function assertRecorderLocationKind(
  kind: string | undefined,
  type: FeatureType,
  context: FeatureRevisionContent['profile']['targetContext'],
): void {
  if (
    !expandLocationMatchingTypes(
      context ? targetLocationKinds(context) : type.locationKinds,
    ).some(allowed => allowed === kind)
  )
    error(400, 'This Location kind is unavailable for the configured Feature type.')
}

/** Pin the scoped evidence for the Location selected by an already validated Recorder placement.
 * @param db Request database. @param organisationId Session owner. @param placement Verified device selection.
 * @param geometry Accepted capture geometry. @param type Configured Feature intent. @param context Feature target context.
 * @returns Accepted association, or null when the capture has no selected Location.
 */
export async function recorderAssociation(
  db: Database,
  organisationId: string,
  placement: RecorderPlacement | undefined,
  geometry: Placement['geometry'],
  type: FeatureType,
  context: FeatureRevisionContent['profile']['targetContext'],
): Promise<Placement['location']> {
  if (!placement?.locationId) return null
  const id =
    (placement.pin?.realm === 'interior' && placement.pin.unitId
      ? placement.pin.unitLocationId
      : null) ?? placement.locationId
  return readPlacementAssociation(db, organisationId, id, geometry, type, context, true)
}

/**
 * Pin current shared and Organisation evidence for an authorized placement.
 * @param db Request database.
 * @param organisationId Organization owning this Feature.
 * @param id Server-resolved Location identity.
 * @param geometry Exact contributed point.
 * @param type Configured intent, when one is required.
 * @param context Feature target context.
 * @param recorder Whether this binding belongs to a Recorder session.
 * @returns A snapshot for the atomic Feature projection.
 */
export async function readPlacementAssociation(
  db: Database,
  organisationId: string,
  id: string,
  geometry: Placement['geometry'],
  type: FeatureType | null,
  context: FeatureRevisionContent['profile']['targetContext'],
  recorder = false,
): Promise<NonNullable<Placement['location']>> {
  const row = await db.get<{
    locationId: string
    kind: string
    revisionId: string
    shared: string | null
    organisation: string | null
    overrides: string | null
  }>(sql`SELECT l.id locationId,l.matchingType kind,r.id revisionId,sh.id shared,
    org.id organisation,org.overrides FROM location l
    JOIN locationRevision r ON r.id=(SELECT id FROM locationRevision WHERE locationId=l.id
      AND (l.state!='linked' OR origin='saanseoi') ORDER BY version DESC LIMIT 1)
    LEFT JOIN locationSharedHead sh ON sh.locationId=l.id
    LEFT JOIN organisationLocationHead org ON org.locationId=l.id AND org.organisationId=${organisationId}
    WHERE l.id=${id} AND l.state!='redirect' AND (l.ownerOrganisationId IS NULL OR l.ownerOrganisationId=${organisationId})`)
  if (!row) error(409, 'Reopen the selected Location before recording.')
  if (type) assertRecorderLocationKind(row.kind, type, context)
  const version = (recorder ? 'recorder:' : '') + crypto.randomUUID()
  return {
    locationId: row.locationId,
    associationVersion: version,
    factsRevisionId: row.revisionId,
    locationRevisionId: row.revisionId,
    acceptedOverrides: JSON.parse(row.overrides ?? '{}'),
    factsOrganisationRevision: row.organisation,
    locationOrganisationRevision: row.organisation,
    occupancyRevisionId: null,
    addressRevisionId: null,
    membershipRevisionIds: [],
    placementOverrides: {},
    acceptedGeometry: geometry.type === 'Point' ? geometry : null,
    acceptancePolicy: {
      nameMode: 'independent',
      factsSharedRevision: row.shared,
      locationSharedRevision: row.shared,
    },
    acceptanceProposalId: null,
    memberships:
      row.kind === 'building' || row.kind === 'premises'
        ? [
            {
              containerLocationId: row.locationId,
              role: row.kind,
              bindingVersion: version,
              occupancyRevisionId: null,
              membershipRevisionId: null,
            },
          ]
        : [],
  }
}
