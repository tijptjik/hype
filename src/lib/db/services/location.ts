import { originalPosition } from '#lib/addresses/originalPosition.js'
import { sharedLocationFacts } from './locationShared'
// REVISIONS
import { prepareAdminResourceRevisionCapture } from './adminResourceRevision.js'
import { executeRevisionBatch, prepareRevisionCheck } from './revisionBatch.js'
import type { OrganisationRevisionActor } from './organisationRevision.js'
import { addressRevision } from '../schema/locationRelationships'
import { LocalLocationAddressSchema } from '#lib/addresses/localLocationAddress.js'
import {
  acceptedAddressOverrides,
  type AddressOverrideFields,
} from '#lib/addresses/overviewOverrides.js'
// DRIZZLE
import { and, eq, or, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/sqlite-core'
// SCHEMA
import {
  featureLocation,
  location as locationTable,
  locationRevision,
} from '../schema/location'
import { feature } from '../schema/feature'
import { project } from '../schema/project'
import { organisation } from '../schema/organisation'
// DOMAIN
import {
  locationSourceReference,
  type LocationKind,
  type LocationSourceReference,
} from '#lib/locations/kinds.js'
import {
  DEFAULT_PROJECT_LOCATION_POLICY,
  ProjectLocationPolicySchema,
} from '#lib/locations/model.js'
import { resolveFeatureLocation } from '#lib/locations/resolve.js'
import {
  FeatureLocationOverridesSchema,
  LocationFactsSchema,
} from '#lib/locations/validation.js'
import {
  BuildingSourceSchema,
  type BuildingSource,
} from '#lib/locations/buildingSource.js'
// OWNERSHIP
import { type AreaTarget, areaAddress, commonLevel } from '#lib/locations/venueLevel.js'
import { tenancy } from './tenancy'
import { venueAreas } from '#lib/db/services/venueArea.js'
import { locationOwnerForProject, readProjectLocationOwner } from './locationScope'
// TYPES
import type { Database } from '#lib/types.js'
import type { ProjectLocationPolicy } from '#lib/locations/model.js'
import type { EffectiveLocationFacts } from '#lib/locations/resolve.js'

// ═══════════════════════
// TABLE OF CONTENTS
// ═══════════════════════
// 1. PROJECT ADOPTION SETTINGS
// 2. ACCEPTED FEATURE VALUES
// ---

export type ProjectLocationSettings = {
  policy: ProjectLocationPolicy
  revision: number
}

/**
 * Read Project or Organisation rules, falling back to Hype defaults for each source.
 * @param db Request-local database.
 * @param projectId Authorized project identity.
 * @returns Validated policy and concurrency revision.
 * @remarks Caller must authorize the project before reading these settings.
 */
export async function getProjectLocationSettings(
  db: Database,
  projectId: string,
): Promise<ProjectLocationSettings> {
  const row = await db
    .select({
      inheritedSettings: organisation.settings,
      policy: project.locationPolicy,
      revision: project.locationPolicyRevision,
    })
    .from(project)
    .leftJoin(organisation, eq(organisation.id, project.organisationId))
    .where(eq(project.id, projectId))
    .get()
  return {
    policy: ProjectLocationPolicySchema.parse(
      row?.policy ??
        row?.inheritedSettings?.locationPolicy ??
        DEFAULT_PROJECT_LOCATION_POLICY,
    ),
    revision: row?.revision ?? 0,
  }
}

/**
 * Save a policy only if its persisted revision still matches the editor's revision.
 * @param db Request-local database.
 * @param projectId Authorized project identity.
 * @param input Policy to validate before persistence.
 * @param expectedRevision Zero for first creation, otherwise the last read revision.
 * @param actor Authenticated editor for project history.
 * @param expectedScope Persisted ancestry captured before authorization.
 * @returns Saved settings, or null if another editor won the race.
 * @remarks Updating settings does not replay rejected or pending source decisions.
 */
export async function saveProjectLocationSettings(
  db: Database,
  projectId: string,
  input: unknown,
  expectedRevision: number,
  actor?: OrganisationRevisionActor,
  expectedScope?: { organisationId: string; hubId: string | null },
): Promise<ProjectLocationSettings | null> {
  const policy = ProjectLocationPolicySchema.parse(input)
  if (
    !Number.isSafeInteger(expectedRevision) ||
    expectedRevision < 0 ||
    expectedRevision >= Number.MAX_SAFE_INTEGER
  )
    throw new Error('Invalid policy revision')
  // Policy and revision live on their Project and change under one compare-and-swap.
  const updateCore = db
    .update(project)
    .set({ locationPolicy: policy, locationPolicyRevision: expectedRevision + 1 })
    .where(
      and(
        eq(project.id, projectId),
        eq(project.locationPolicyRevision, expectedRevision),
      ),
    )
    .returning({
      policy: project.locationPolicy,
      revision: project.locationPolicyRevision,
    })
  const capture = await prepareAdminResourceRevisionCapture(
    db,
    'project',
    sql`SELECT ${projectId} AS id`,
    actor,
  )
  const scopeGuard = expectedScope
    ? sql`EXISTS(SELECT 1 FROM project p JOIN organisation o ON o.id=p.organisationId WHERE p.id=${projectId} AND p.organisationId=${expectedScope.organisationId} AND o.hubId IS ${expectedScope.hubId})`
    : sql`1`
  const results = await executeRevisionBatch(
    db,
    sql`(${scopeGuard}) AND EXISTS(SELECT 1 FROM project WHERE id=${projectId} AND locationPolicyRevision=${expectedRevision})`,
    [
      ...capture.before,
      updateCore,
      prepareRevisionCheck(db, sql`changes()=1`),
      ...capture.after,
    ],
  )
  if (!results) return null
  const rows = results[capture.before.length] as { policy: unknown; revision: number }[]
  return rows[0]
    ? {
        policy: ProjectLocationPolicySchema.parse(rows[0].policy),
        revision: rows[0].revision,
      }
    : null
}

export type AcceptedFeatureLocation = {
  areaIds?: string[]
  areas?: AreaTarget[]
  fieldEditModes?: Partial<
    Record<
      | 'names'
      | 'phoneNumber'
      | 'emails'
      | 'websites'
      | 'socials'
      | 'brands'
      | 'location'
      | 'geometry',
      'community' | 'internal'
    >
  >
  nameMode?: 'inherit' | 'independent'
  version: string
  locationId: string
  ssId: string | null
  kind: LocationKind
  sourceReference: LocationSourceReference | null
  state: 'linked' | 'unresolved' | 'manual'
  buildingSource?: BuildingSource
  factsRevisionId: string
  locationRevisionId: string
  factsOrganisationRevision: string | null
  locationOrganisationRevision: string | null
  occupancyRevisionId: string | null
  addressRevisionId: string | null
  membershipRevisionIds: string[]
  placementOverrides: { accessHints?: Record<string, string | null> }
  defaultSaveDestination?: 'internal' | 'community'
  sharedPosition?: ReturnType<typeof originalPosition>
  sharedBrands?: import('#lib/locations/model.js').LocationBrand[]
  sharedContacts?: import('#lib/locations/profileEdit.js').LocationProfileEdit['values']
  sharedNames?: Record<string, string | null>
  overrideNameLocales?: string[]
  overrideFields?: string[]
  addressOverrideFields?: AddressOverrideFields
  brandMode: 'inherit' | 'override' | 'clear'
  effective: EffectiveLocationFacts
}

/**
 * Resolve only the accepted Location revisions of a Feature the caller can read.
 * @param db Request-local database.
 * @param featureId Authorized Feature identity.
 * @param projectId Persisted project scope from the authorization probe.
 * @returns Accepted projected values, or null for unlinked/private-incompatible Locations.
 * @remarks Only the validated building catalogue reference is projected from source
 * provenance; raw payloads and other Features are never returned.
 */
export async function getAcceptedFeatureLocation(
  db: Database,
  featureId: string,
  projectId: string,
): Promise<AcceptedFeatureLocation | null> {
  const acceptedFacts = alias(locationRevision, 'acceptedFacts')
  const acceptedLocation = alias(locationRevision, 'acceptedLocation')
  // Scope private baselines even if an invalid cross-project link was inserted out of band.
  const row = await db
    .select({
      defaultSaveDestination: sql<
        string | null
      >`(SELECT json_extract(${project.locationPolicy},'$.defaultSaveDestination') FROM ${project} WHERE ${project.id}=${feature.projectId})`,
      acceptancePolicy: featureLocation.acceptancePolicy,
      version: featureLocation.version,
      locationId: locationTable.id,
      ssId: locationTable.ssId,
      kind: sql<
        import('#lib/locations/kinds.js').LocationKind
      >`COALESCE(json_extract(${acceptedFacts.facts},'$.kind'),${locationTable.kind})`,
      state: locationTable.state,
      factsRevisionId: featureLocation.factsRevisionId,
      locationRevisionId: featureLocation.locationRevisionId,
      factsOrganisationRevision: featureLocation.factsOrganisationRevision,
      locationOrganisationRevision: featureLocation.locationOrganisationRevision,
      occupancyRevisionId: featureLocation.occupancyRevisionId,
      addressRevisionId: featureLocation.addressRevisionId,
      membershipRevisionIds: featureLocation.membershipRevisionIds,
      placementOverrides: featureLocation.placementOverrides,
      acceptedGeometry: featureLocation.acceptedGeometry,
      buildingSourceId: sql<
        string | null
      >`json_extract(${acceptedLocation.rawSource}, '$.buildingSource.id')`,
      buildingSourceRelease: sql<
        string | null
      >`json_extract(${acceptedLocation.rawSource}, '$.buildingSource.release')`,
      buildingSourceAddressId: sql<
        string | null
      >`json_extract(${acceptedLocation.rawSource}, '$.buildingSource.addressId')`,
      facts: acceptedFacts.facts,
      location: acceptedLocation.facts,
      overrides: featureLocation.overrides,
    })
    .from(featureLocation)
    .innerJoin(
      feature,
      and(
        eq(feature.id, featureLocation.featureId),
        eq(feature.projectId, projectId),
        or(
          eq(feature.isDraft, false),
          sql`${featureLocation.version} GLOB 'recorder:*'`,
        ),
      ),
    )
    .innerJoin(locationTable, eq(locationTable.id, featureLocation.locationId))
    .innerJoin(
      acceptedFacts,
      and(
        eq(acceptedFacts.locationId, locationTable.id),
        eq(acceptedFacts.id, featureLocation.factsRevisionId),
      ),
    )
    .innerJoin(
      acceptedLocation,
      and(
        eq(acceptedLocation.locationId, locationTable.id),
        eq(acceptedLocation.id, featureLocation.locationRevisionId),
      ),
    )
    .where(
      and(
        eq(featureLocation.featureId, featureId),
        or(
          sql`${locationTable.state} != 'manual'`,
          eq(locationTable.ownerOrganisationId, locationOwnerForProject(projectId)),
        ),
      ),
    )
    .get()
  if (!row || row.state === 'redirect') return null
  const {
    facts,
    location,
    overrides,
    acceptancePolicy,
    buildingSourceId,
    buildingSourceRelease,
    buildingSourceAddressId,
    ...identity
  } = row
  const buildingSource = BuildingSourceSchema.safeParse({
    id: buildingSourceId,
    release: buildingSourceRelease,
    ...(buildingSourceAddressId ? { addressId: buildingSourceAddressId } : {}),
  })
  const sharedFacts = await sharedLocationFacts(
    db,
    row.locationId,
    LocationFactsSchema.parse(facts),
    typeof acceptancePolicy?.factsSharedRevision === 'string'
      ? acceptancePolicy.factsSharedRevision
      : null,
    acceptancePolicy?.factsSharedFields,
    undefined,
    acceptancePolicy?.retainedFacts,
  )
  const sharedPosition = await sharedLocationFacts(
    db,
    row.locationId,
    LocationFactsSchema.parse(location),
    typeof acceptancePolicy?.locationSharedRevision === 'string'
      ? acceptancePolicy.locationSharedRevision
      : null,
    undefined,
    undefined,
    acceptancePolicy?.retainedPosition,
  )
  const acceptedOverrides = FeatureLocationOverridesSchema.parse(overrides)
  const effective = resolveFeatureLocation(
    sharedFacts.facts,
    // Attaching accepted geometry or canonical evidence must not mutate the reset target.
    structuredClone(sharedPosition.facts.location),
    acceptedOverrides,
  )
  if (row.acceptedGeometry && effective.location)
    effective.location.geometry =
      LocationFactsSchema.shape.location.shape.geometry.parse(row.acceptedGeometry)
  if (row.addressRevisionId && effective.location) {
    const canonical = await db
      .select()
      .from(addressRevision)
      .where(eq(addressRevision.id, row.addressRevisionId))
      .get()
    if (canonical)
      effective.location.address.canonical = {
        addressId: canonical.addressId,
        revisionId: canonical.id,
        content: LocalLocationAddressSchema.parse(canonical.components),
      }
  }
  // Use only the selected Areas for the effective floor, preserving the accepted venue evidence.
  const areaIds: string[] = Array.isArray(acceptancePolicy?.areaIds)
    ? acceptancePolicy.areaIds
    : []
  const targets = areaIds?.length
    ? (
        await venueAreas(
          db,
          [row.locationId],
          await readProjectLocationOwner(db, projectId),
        )
      ).filter(a => areaIds?.includes(a.id))
    : []
  const position = effective.location
  const override = acceptedOverrides.location
  const inheritAddress =
    !row.addressRevisionId &&
    !acceptedOverrides.address &&
    (!override ||
      override.mode === 'inherit' ||
      (override.mode === 'override' && override.scope === 'geometry'))
  const inheritPin =
    !row.acceptedGeometry &&
    (!override ||
      override.mode === 'inherit' ||
      (override.mode === 'override' && override.scope === 'address'))
  if (
    position &&
    (row.kind === 'establishment' || row.kind === 'service_point') &&
    !row.occupancyRevisionId
  ) {
    const host = await tenancy(
      db,
      row.locationId,
      await readProjectLocationOwner(db, projectId),
    )
    if (host && !host.custom && inheritAddress) position.address = host.position.address
    if (host && inheritPin) position.geometry = host.position.geometry
  }
  const target = areaIds.length === 1 ? targets[0] : undefined
  if (position && inheritPin && target?.partId && target.geometry?.type === 'Point')
    position.geometry = target.geometry
  if (position && areaIds?.length && (!target?.partId || inheritAddress))
    position.address = areaAddress(
      {
        version: 1,
        source: position.address,
        coordinates: position.geometry.coordinates,
        matchStatus: position.address.status,
        overrides: {},
      },
      commonLevel(targets, areaIds),
      target?.unit,
    ).source
  return {
    ...identity,
    areas: targets.map(({ id, names, level }) => ({ id, names, level })),
    ...(buildingSource.success ? { buildingSource: buildingSource.data } : {}),
    fieldEditModes:
      acceptancePolicy?.fieldEditModes as AcceptedFeatureLocation['fieldEditModes'],
    areaIds,
    nameMode: acceptancePolicy?.nameMode === 'independent' ? 'independent' : 'inherit',
    sourceReference: locationSourceReference(row.ssId),
    state: row.state,
    defaultSaveDestination:
      row.state === 'manual' || row.defaultSaveDestination === 'internal'
        ? 'internal'
        : 'community',
    sharedPosition: originalPosition(sharedPosition.facts.location),
    sharedBrands: sharedFacts.facts.brands,
    sharedContacts: {
      phoneNumber: sharedFacts.facts.phoneNumber,
      emails: sharedFacts.facts.emails,
      websites: sharedFacts.facts.websites,
      socials: sharedFacts.facts.socials,
      accessibility: sharedFacts.facts.accessibility ?? undefined,
    },
    sharedNames: sharedFacts.facts.names,
    overrideNameLocales: Object.keys(acceptedOverrides.names ?? {}).filter(
      tag => acceptedOverrides.names?.[tag]?.mode !== 'inherit',
    ),
    overrideFields: [
      ...(
        [
          'brands',
          'phoneNumber',
          'emails',
          'websites',
          'socials',
          'accessibility',
        ] as const
      ).filter(
        field =>
          acceptedOverrides[field] && acceptedOverrides[field]?.mode !== 'inherit',
      ),
      ...(Object.values(acceptedOverrides.names ?? {}).some(
        choice => choice.mode !== 'inherit',
      )
        ? ['names']
        : []),
      ...(acceptedOverrides.location?.mode === 'override' &&
      acceptedOverrides.location.scope !== 'geometry'
        ? ['location']
        : []),
      ...(acceptedOverrides.location?.mode === 'override' &&
      acceptedOverrides.location.scope !== 'address'
        ? ['geometry']
        : []),
    ],
    addressOverrideFields: acceptedAddressOverrides(
      acceptedOverrides,
      sharedPosition.facts.location.address,
      effective.location?.address,
    ),
    brandMode: acceptedOverrides.brands?.mode ?? 'inherit',
    effective,
  }
}
