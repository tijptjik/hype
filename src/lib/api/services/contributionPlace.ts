// SVELTE
import { error } from '@sveltejs/kit'
// DRIZZLE
import { sql, type SQL } from 'drizzle-orm'
// SERVICES
import { requireLocationOrganisationManager } from './locationOwnership'
import { importPinnedLocationCandidate } from './importPinnedLocation'
import { resolveLocationCandidate } from '#lib/db/services/locationCandidate.js'
import { readPlacementAssociation } from '#lib/db/services/recorderAssociation.js'
import { readFeatureIntentPolicy } from '#lib/db/services/featureIntentPolicy.js'
// DOMAIN
import { requireFeatureType } from '#lib/features/intents.js'
import { PlaceReferenceSchema } from '#lib/locations/placeReference.js'
// TYPES
import type { GuardedBaseContext } from '#lib/api/guarded.types.js'
import type { CreationTaskDraft } from '#lib/db/services/featureLifecycleCreationTask.js'

/**
 * Resolve an establishment only after the reviewer is authorized to create this Feature.
 * @param ctx Authenticated reviewer and request database.
 * @param proposal Server-loaded task with its frozen source identity.
 * @returns Accepted evidence and a guard against concurrent identity changes.
 * @remarks Only a Location manager can import a missing publication. A stale release
 * cannot be substituted with a newer one, a nearby point or a similar name.
 */
export async function resolveContributionPlace(
  ctx: GuardedBaseContext,
  proposal: CreationTaskDraft,
): Promise<{
  association: Awaited<ReturnType<typeof readPlacementAssociation>>
  guard: SQL
}> {
  const { scope, content } = proposal
  const ref = PlaceReferenceSchema.parse(scope.placeRef)
  let candidate = await resolveLocationCandidate(ctx.db, {
    projectId: scope.projectId,
    ...ref,
  })
  if (candidate.status !== 'ready') {
    await requireLocationOrganisationManager(ctx, scope.organisationId)
    candidate = await importPinnedLocationCandidate(ref, scope.projectId, ctx)
  }
  // Apply the same configured intent and snapshot rules as a placed capture.
  const type = content.profile.featureType
    ? requireFeatureType(
        (await readFeatureIntentPolicy(ctx.db, { type: 'layer', id: scope.layerId }))
          .types,
        content.profile.featureType,
        true,
      )
    : null
  const association = await readPlacementAssociation(
    ctx.db,
    scope.organisationId,
    candidate.locationId,
    content.placement.geometry,
    type,
    content.profile.targetContext,
  )
  if (association.locationRevisionId !== candidate.revisionId)
    error(409, 'LOCATION_SOURCE_CHANGED')
  const guard = sql`EXISTS(SELECT 1 FROM location l
    JOIN locationRevision r ON r.locationId=l.id AND r.id=${candidate.revisionId}
    WHERE l.id=${candidate.locationId} AND l.state='linked' AND l.sourceAvailability='current'
      AND l.ssId=${ref.ssId} AND r.ssId=l.ssId AND r.releaseId=${ref.resourceReleaseId}
      AND l.matchingType='establishment' AND r.origin='saanseoi'
      AND NOT EXISTS(SELECT 1 FROM locationRevision newer WHERE newer.locationId=l.id AND newer.origin='saanseoi' AND newer.version>r.version))`
  return { association, guard }
}
