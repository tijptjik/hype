// FEATURE INTENT
import { assertFeatureIntentLocation } from './featureIntentPolicy'
import { sharedLocationFacts } from './locationShared'
// DRIZZLE
import { and, eq, isNull, ne, or, sql } from 'drizzle-orm'
// SCHEMA
import {
  location as locationTable,
  locationRevision,
  featureLocation,
} from '../schema/location'
// DOMAIN
import { preserveFeatureLocationBaseline } from '#lib/locations/baseline.js'
import { LocationFactsSchema } from '#lib/locations/validation.js'
// SERVICES
import { currentPeriod } from './operatingPeriods'
import { readFeatureLocationBaseline } from './locationBaseline'
import { prepareFeatureLocationAssociationWrite } from './locationAssociation'
// OWNERSHIP
import { locationOwnerForProject } from './locationScope'
import {
  readOrganisationLocation,
  prepareOrganisationLocationWrite,
} from './organisationLocation'
import { readProjectLocationOwner } from './locationScope'
import { prepareLinkedLocationProjection } from './locationLinkProjection'
import { prepareFeatureLocationAssociationCapture } from './featureLocationAssociationRevision'
import { executeRevisionBatch } from './revisionBatch'
// TYPES
import type { Database } from '#lib/types.js'
import type { LocationBaselineResult } from './locationBaseline'

export type InitialLocationLinkResult =
  | { status: 'linked'; revision: string }
  | { status: 'conflict' | 'place-unavailable' }
  | Exclude<LocationBaselineResult, { status: 'ready' }>

/**
 * Link an existing Feature to a verified Location revision, preserving persisted values.
 * @param db Request-local database.
 * @param input Authorized persisted Feature/project scope and an explicitly selected revision.
 * @returns New association token or a conflict/exclusion/review result without partial writes.
 * @remarks Internal migration/linking service; caller must authorize full Feature editing
 * and verify the selected establishment identity. No client-supplied baseline is accepted.
 * Existing effective columns and timestamps remain untouched. Normal forms use atomic
 * linked/unlinked saves so association cannot interleave with relation replacement.
 */
export async function linkInitialFeatureLocation(
  db: Database,
  input: {
    featureId: string
    projectId: string
    locationId: string
    areaIds?: string[]
    sharedMatch?: boolean
    revisionId: string
    expectedFeatureModifiedAt: string
    actorId: string
    nameMode?: 'independent' | 'inherit'
    authorizeLocationCorrection?: () => Promise<void>
  },
): Promise<InitialLocationLinkResult> {
  await assertFeatureIntentLocation(db, input.featureId, input.locationId)
  // Historical presentation does not prevent an explicitly reviewed Location association.
  const baseline = await readFeatureLocationBaseline(
    db,
    input.featureId,
    input.projectId,
    undefined,
    'explicit',
  )
  if (baseline.status !== 'ready') return baseline
  if (baseline.baseline.modifiedAt !== input.expectedFeatureModifiedAt)
    return { status: 'conflict' }
  if (
    await db
      .select({ id: featureLocation.featureId })
      .from(featureLocation)
      .where(eq(featureLocation.featureId, input.featureId))
      .get()
  )
    return { status: 'conflict' }
  // Private source evidence is scoped before loading any revision facts.
  const selected = await db
    .select({ facts: locationRevision.facts, state: locationTable.state })
    .from(locationRevision)
    .innerJoin(locationTable, eq(locationTable.id, locationRevision.locationId))
    .where(
      and(
        eq(locationTable.id, input.locationId),
        ne(locationTable.state, 'redirect'),
        eq(locationRevision.id, input.revisionId),
        or(
          sql`${locationTable.state} != 'manual'`,
          eq(
            locationTable.ownerOrganisationId,
            locationOwnerForProject(input.projectId),
          ),
        ),
      ),
    )
    .get()
  if (!selected) return { status: 'place-unavailable' }
  const shared = await sharedLocationFacts(
    db,
    input.locationId,
    LocationFactsSchema.parse(selected.facts),
  )
  const facts = shared.facts
  const sharedMatch = input.sharedMatch && selected.state !== 'manual'
  const organisationId = await readProjectLocationOwner(db, input.projectId)
  const corrections = sharedMatch
    ? null
    : await readOrganisationLocation(db, organisationId, input.locationId)
  const overrides = sharedMatch
    ? {}
    : (corrections?.overrides ??
      preserveFeatureLocationBaseline(
        baseline.baseline.effective,
        facts,
        facts.location,
      ))
  // Empty legacy controls carry no suppression intent. Detached brands can record an explicit removal.
  if (!corrections) {
    if (baseline.baseline.effective.phoneNumber?.length === 0)
      delete overrides.phoneNumber
    if (
      !baseline.baseline.detachedBrands &&
      baseline.baseline.effective.brands?.length === 0
    )
      delete overrides.brands
  }
  // Reviewed association addresses belong to this Feature, never the shared Location.
  const independentPlacement = Boolean(baseline.baseline.address.association)
  if (independentPlacement && !corrections) delete overrides.location
  // Explicit name choices belong to this Feature, never to Organisation corrections.
  if (!corrections && input.nameMode) delete overrides.names
  // A new link accepts the current tenancy. Keep explicit local placement and Area choices independent.
  const period =
    input.areaIds?.length ||
    corrections?.overrides.location ||
    (independentPlacement && baseline.baseline.address.association?.mode !== 'linked')
      ? null
      : await currentPeriod(db, input.locationId, organisationId, facts)
  if (period && !corrections) delete overrides.location
  if (!corrections && Object.keys(overrides).length)
    await input.authorizeLocationCorrection?.()
  // Legacy preservation seeds the Organisation head. A shared match leaves that head untouched.
  const fence = sql`EXISTS(SELECT 1 FROM feature WHERE id=${input.featureId} AND projectId=${input.projectId} AND modifiedAt=${input.expectedFeatureModifiedAt}) AND NOT EXISTS(SELECT 1 FROM featureLocation WHERE featureId=${input.featureId})`
  const correction = sharedMatch
    ? { revision: null, queries: [], guard: sql`1` }
    : await prepareOrganisationLocationWrite(db, {
        organisationId,
        locationId: input.locationId,
        actorId: input.actorId,
        overrides,
        guard: fence,
      })
  const write = prepareFeatureLocationAssociationWrite(db, {
    ...input,
    expectedRevision: null,
    ...(input.areaIds || input.nameMode || independentPlacement || shared.revision
      ? {
          acceptancePolicy: {
            ...(input.areaIds ? { areaIds: input.areaIds } : {}),
            factsSharedRevision: shared.revision,
            locationSharedRevision: shared.revision,
            nameMode: input.nameMode ?? 'independent',
            ...(independentPlacement ? { locationMode: 'independent' } : {}),
          },
        }
      : {}),
    ...(independentPlacement && baseline.baseline.address.coordinates
      ? {
          acceptedGeometry: {
            type: 'Point' as const,
            coordinates: baseline.baseline.address.coordinates,
          },
        }
      : {}),
    factsRevisionId: input.revisionId,
    locationRevisionId: input.revisionId,
    overrides,
    factsOrganisationRevision: correction.revision,
    locationOrganisationRevision: correction.revision,
    ...(period && {
      occupancyRevisionId: period.binding.occupancyRevisionId,
      addressRevisionId: period.binding.addressRevisionId,
      acceptedGeometry: independentPlacement
        ? baseline.baseline.effective.location?.geometry
        : period.binding.acceptedGeometry,
    }),
    additionalGuard: sql`(${correction.guard}) AND (${period?.guard ?? sql`1`})`,
  })
  const projections =
    period || sharedMatch || corrections || input.nameMode || shared.revision
      ? await prepareLinkedLocationProjection(db, {
          ...input,
          revision: write.version,
          facts: period?.facts ?? facts,
          overrides,
        })
      : undefined
  const capture = await prepareFeatureLocationAssociationCapture(db, {
    association: write.input,
    version: write.version,
    projection: projections?.projection,
    guard: fence,
  })
  const results = await executeRevisionBatch(db, fence, [
    ...capture.before,
    ...correction.queries,
    write.query,
    ...(projections?.queries ?? []),
    ...capture.after,
  ])
  const rows = results?.[capture.before.length + correction.queries.length] as
    | Array<{ version: string }>
    | undefined
  return rows?.length
    ? { status: 'linked', revision: write.version }
    : { status: 'conflict' }
}
