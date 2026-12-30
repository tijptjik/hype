import { sharedLocationFacts } from './locationShared'
// DRIZZLE
import { and, eq, sql } from 'drizzle-orm'
// SCHEMA
import { feature } from '../schema/feature'
import {
  featureLocation,
  locationRevision,
  location as locationTable,
} from '../schema/location'
// DOMAIN
import { locationRulesForOrigin } from '#lib/locations/model.js'
import { equalLocationValue } from '#lib/locations/baseline.js'
import {
  projectIncoming,
  adoptionPolicy,
  linkPolicy,
  incomingOverrides,
  customizedSections,
} from '#lib/locations/linkPolicy.js'
import { planLocationAdoption } from '#lib/locations/adoption.js'
// SERVICES
import { getAcceptedFeatureLocation, getProjectLocationSettings } from './location'
import { readOrganisationLocation } from './organisationLocation'
// TYPES
import type { Database } from '#lib/types.js'
import type { LocationAdoptionPlan } from '#lib/locations/adoption.js'
import type { ProjectLocationSettings } from './location'

/**
 * Preview policy-based adoption from stored evidence for one authorized Feature.
 * @param db Request-local database.
 * @param input Persisted Feature scope and explicit target revision identity.
 * @returns Plan and concurrency inputs, or null for unavailable/mismatched source scope.
 * @remarks Read-only: does not adopt, enqueue, or reopen previously rejected decisions.
 * The applying workflow must recheck every token and the durable rejection ledger.
 */
export async function previewFeatureLocationAdoption(
  db: Database,
  input: {
    featureId: string
    projectId: string
    candidateRevisionId: string
    organisationRevision?: string
  },
): Promise<{
  retainedFacts: Record<string, unknown>
  retainedPosition: Record<string, unknown>
  plan: LocationAdoptionPlan
  candidateOverrides: import('#lib/locations/model.js').FeatureLocationOverrides
  sharedRevision: string | null
  expectedRevision: string
  expectedFeatureModifiedAt: string
  settings: ProjectLocationSettings
} | null> {
  const accepted = await getAcceptedFeatureLocation(
    db,
    input.featureId,
    input.projectId,
  )
  if (!accepted) return null
  const association = await db
    .select({
      overrides: featureLocation.overrides,
      factsPin: featureLocation.factsOrganisationRevision,
      positionPin: featureLocation.locationOrganisationRevision,
      acceptancePolicy: featureLocation.acceptancePolicy,
      modifiedAt: feature.modifiedAt,
    })
    .from(featureLocation)
    .innerJoin(feature, eq(feature.id, featureLocation.featureId))
    .innerJoin(locationTable, eq(locationTable.id, featureLocation.locationId))
    .where(
      and(
        eq(featureLocation.featureId, input.featureId),
        eq(featureLocation.version, accepted.version),
        eq(feature.projectId, input.projectId),
        eq(locationTable.sourceAvailability, 'current'),
      ),
    )
    .get()
  if (!association) return null
  // Fixed-size reads preserve the independent accepted facts/location revisions.
  /** Read one revision of this Location only. @param id Stored revision ID. @returns Scoped revision. */
  const read = async (id: string) =>
    db
      .select()
      .from(locationRevision)
      .where(
        and(
          eq(locationRevision.id, id),
          eq(locationRevision.locationId, accepted.locationId),
        ),
      )
      .get()
  const [facts, location, candidate, settings] = await Promise.all([
    read(accepted.factsRevisionId),
    read(accepted.locationRevisionId),
    read(input.candidateRevisionId),
    getProjectLocationSettings(db, input.projectId),
  ])
  if (!facts || !location || !candidate) return null
  const organisation = await db.get<{ organisationId: string }>(
    sql`SELECT organisationId FROM project WHERE id=${input.projectId}`,
  )
  const correction =
    input.organisationRevision && organisation
      ? await readOrganisationLocation(
          db,
          organisation.organisationId,
          accepted.locationId,
          input.organisationRevision,
        )
      : null
  if (input.organisationRevision && !correction) return null
  const shared = await sharedLocationFacts(db, accepted.locationId, candidate.facts)
  candidate.facts = shared.facts
  const policy = association.acceptancePolicy ?? {}
  facts.facts = (
    await sharedLocationFacts(
      db,
      accepted.locationId,
      facts.facts,
      typeof policy.factsSharedRevision === 'string'
        ? policy.factsSharedRevision
        : null,
      policy.factsSharedFields,
      undefined,
      policy.retainedFacts,
    )
  ).facts
  location.facts = (
    await sharedLocationFacts(
      db,
      accepted.locationId,
      location.facts,
      typeof policy.locationSharedRevision === 'string'
        ? policy.locationSharedRevision
        : null,
      undefined,
      undefined,
      policy.retainedPosition,
    )
  ).facts
  const origin =
    (candidate.id === facts.id && candidate.id === location.id) ||
    candidate.origin === 'local'
      ? 'community'
      : 'saanseoi'
  const custom = linkPolicy(policy.linkRules)
  settings.policy = adoptionPolicy(settings.policy, custom)
  // Keep the accepted customization unless the source and section have explicit consent.
  const rules = locationRulesForOrigin(settings.policy, origin)
  const projected = projectIncoming(
    { ...facts.facts, location: location.facts.location },
    candidate.facts,
    rules,
  )
  const projection = incomingOverrides(
    association.overrides,
    { ...facts.facts, location: location.facts.location },
    projected.facts,
    rules,
  )
  const candidateOverrides = projection.overrides
  // Apply only newly authored Organisation fields. Unchanged head values may have been retired on this link.
  const protectedGroups = new Set<'facts' | 'location'>()
  if (correction && organisation) {
    for (const position of [false, true]) {
      const pin = position ? association.positionPin : association.factsPin
      if (pin === correction.revision) continue
      const prior = pin
        ? await readOrganisationLocation(
            db,
            organisation.organisationId,
            accepted.locationId,
            pin,
          )
        : null
      if (pin && !prior) return null
      const old = prior?.overrides ?? {}
      for (const key of new Set([
        ...Object.keys(old),
        ...Object.keys(correction.overrides),
      ])) {
        if (
          key === 'freshness' ||
          position !== (key === 'location' || key === 'address')
        )
          continue
        const field = key as keyof typeof candidateOverrides
        if (equalLocationValue(old[field], correction.overrides[field])) continue
        // A per-link rule requires review before an Organisation edit can displace a protected value.
        if (
          association.overrides[field] &&
          !equalLocationValue(
            association.overrides[field],
            correction.overrides[field],
          ) &&
          policy.linkRules &&
          projection.overrides[field]
        ) {
          protectedGroups.add(position ? 'location' : 'facts')
        }
        delete candidateOverrides[field]
        if (correction.overrides[field])
          Object.assign(candidateOverrides, { [field]: correction.overrides[field] })
      }
    }
  }
  if (projection.incompatible) protectedGroups.add('location')
  const plan = planLocationAdoption({
    heldGroups: protectedGroups,
    origin,
    locked: customizedSections(association.overrides, location.facts.location),
    facts,
    location,
    candidate,
    overrides: association.overrides,
    candidateOverrides,
    policy: settings.policy,
  })
  if (projection.incompatible && !plan.decision.reasons.includes('unit')) {
    plan.decision.reasons.push('unit')
  }
  return {
    retainedFacts: projected.retainedFacts,
    retainedPosition: projected.retainedPosition,
    sharedRevision: shared.revision,
    candidateOverrides,
    plan,
    expectedRevision: accepted.version,
    expectedFeatureModifiedAt: association.modifiedAt,
    settings,
  }
}
