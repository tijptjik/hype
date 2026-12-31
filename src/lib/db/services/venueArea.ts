// DRIZZLE
import { sql } from 'drizzle-orm'
// ADDRESS
import { parseUnitReference } from '#lib/addresses/address3d.js'
import { areaAddress, VenueLevel, VenueLevelEdits } from '#lib/locations/venueLevel.js'
// IDENTITY
import { nanoid } from 'nanoid'
// VALIDATION
import { z } from 'zod'
import { LocationNamesEditSchema } from '#lib/locations/validation.js'
import { LocationFootprintGeometrySchema } from '#lib/locations/footprint.js'
import { serializeLocationFacts } from '#lib/locations/factsSnapshot.js'
// DB
import { location, locationRevisionInput } from '#lib/db/schema/location.js'
import { locationMembership } from '#lib/db/schema/locationRelationships.js'
import { mappedParts, tenancy } from './tenancy'
import { listLocationResources } from './locationDirectory'
// TYPES
import type { Database } from '#lib/types.js'

// TABLE OF CONTENTS
// 1. Scoped area discovery
// 2. Atomic area creation and revision
// ---

export const VenueScope = z.strictObject({
  venueId: z.string().min(1).max(200),
  organisationId: z.string().min(1).max(200).nullable(),
})
export const VenueAreaInput = VenueScope.extend({
  existing: z
    .strictObject({ id: z.string().min(1), version: z.number().int().positive() })
    .nullable(),
  names: LocationNamesEditSchema,
  level: VenueLevel.nullable().optional(),
  description: z.string().trim().max(4000),
  unitOverride: z.string().trim().max(100).optional(),
  partId: z.string().min(1).nullable().optional(),
  partVersion: z.number().int().positive().optional(),
  occupancyId: z.string().min(1).nullable(),
  geometry: z
    .union([
      LocationFootprintGeometrySchema,
      z.strictObject({
        type: z.literal('Point'),
        coordinates: z.tuple([
          z.number().min(-180).max(180),
          z.number().min(-90).max(90),
        ]),
      }),
    ])
    .nullable(),
})
  .refine(
    v => !v.partId || (!!v.occupancyId && !v.geometry && !!v.partVersion),
    'Choose a current physical part',
  )
  .refine(v => !v.geometry || v.occupancyId, 'Choose a current occupancy for geometry')

type AreaRow = {
  areaId: string
  venueId: string
  organisationId: string | null
  version: number
  occupancyId: string | null
  placed: number
  rawSource: string
  facts: string
}

/** Resolve visible Area identities without projecting an expired physical placement.
 * @param db Request database.
 * @param venueIds Authorized establishment identities.
 * @param organisationId Authorized scope, or shared content only.
 * @returns Distinct operational children and their current placement metadata.
 */
export async function venueAreas(
  db: Database,
  venueIds: string[],
  organisationId: string | null,
) {
  if (!venueIds.length) return []
  const rows = await db.all<AreaRow>(sql`SELECT a.* FROM venueArea a
    WHERE a.venueId IN (SELECT value FROM json_each(${JSON.stringify(venueIds)}))
      AND (a.organisationId IS NULL OR a.organisationId=${organisationId})
    ORDER BY a.areaId`)
  return Promise.all(
    rows.map(async row => {
      const source = JSON.parse(row.rawSource) as z.infer<typeof VenueAreaInput>
      const part =
        source.partId && row.placed && row.occupancyId
          ? (await mappedParts(db, row.occupancyId, organisationId, source.partId))[0]
          : undefined
      const expired = Boolean(
        row.occupancyId && (!row.placed || (source.partId && !part)),
      )
      const physicalUnit =
        part?.position.address.authored?.unit ??
        part?.position.address.canonical?.content.unit
      const override =
        part && source.unitOverride
          ? parseUnitReference(source.unitOverride, 'X')
          : null
      const translations = JSON.parse(row.facts).i18n as Record<
        string,
        { name: string }
      >
      const names = Object.fromEntries(
        Object.entries(translations)
          .filter(([, t]) => Boolean(t.name))
          .map(([tag, t]) => [tag, t.name]),
      )
      return {
        id: row.areaId,
        venueId: row.venueId,
        organisationId: row.organisationId,
        version: row.version,
        names,
        description: source.description,
        partId: source.partId ?? null,
        partVersion: part?.version,
        unitId: part?.unitId,
        unitOverride: source.unitOverride ?? '',
        unit: override
          ? {
              floorType: physicalUnit?.floorType ?? ('X' as const),
              floorRef: physicalUnit?.floorRef ?? '',
              unitType: override.unitType,
              unitRef: override.unitRef,
              unitPortion: null,
            }
          : physicalUnit,
        levelOverride: source.level ?? null,
        level: expired ? null : (source.level ?? part?.level ?? null),
        occupancyId: row.occupancyId,
        expired,
        geometry: part?.position.geometry ?? (row.placed ? source.geometry : null),
      }
    }),
  )
}

/** Read the venue and available physical occupancy choices in the same scope.
 * @param db Request database.
 * @param scope Authorized visibility.
 * @returns Venue, scoped areas and current occupancy choices.
 */
export async function venueContext(db: Database, scope: z.infer<typeof VenueScope>) {
  const { venueId, organisationId } = scope
  const venue = (
    await listLocationResources(db, {
      id: venueId,
      organisationId: organisationId ?? undefined,
    })
  ).data[0]
  if (
    !venue?.facts ||
    !['establishment', 'service_point'].includes(venue.kind) ||
    venue.state === 'redirect'
  )
    throw new Error('Venue unavailable')
  const occupancies = await db.all<{
    id: string
    label: string
  }>(sql`SELECT o.id,coalesce(
    (SELECT t.name FROM locationRevisionI18n t JOIN locationRevision r ON r.id=t.revisionId
      WHERE r.locationId=o.containerLocationId AND t.name IS NOT NULL ORDER BY r.version DESC,t.locale='en' DESC LIMIT 1),
    o.containerLocationId,o.addressRevisionId) label FROM locationOccupancyHead o
    WHERE o.establishmentLocationId=${venueId} AND o.assertionState='asserted' AND o.occupancyState='current'
    AND (o.effectiveFrom IS NULL OR o.effectiveFrom<=date('now')) AND (o.effectiveTo IS NULL OR o.effectiveTo>date('now'))
    AND (o.scopeOrganisationId=${organisationId} OR (o.scopeOrganisationId IS NULL AND NOT EXISTS(
      SELECT 1 FROM locationOccupancyHead x WHERE x.relationshipId=o.relationshipId AND x.scopeOrganisationId=${organisationId})))`)
  const host = await tenancy(db, venueId, organisationId)
  const parts = host ? await mappedParts(db, host.lease, organisationId) : []
  // Prefer a scoped list, falling back to the shared venue when there is no local edit.
  const head = await db.get<{
    levels: string
    version: number
    organisationId: string | null
  }>(
    sql`SELECT levels,version,organisationId FROM venueLevelRevision WHERE venueId=${venueId} AND (organisationId IS NULL OR organisationId=${organisationId}) ORDER BY organisationId IS NOT NULL DESC,version DESC LIMIT 1`,
  )
  return {
    levels: head ? z.array(VenueLevel).parse(JSON.parse(head.levels)) : [],
    levelVersion: head?.organisationId === organisationId ? head.version : 0,
    host,
    parts,
    venue: {
      ...venue,
      facts: {
        ...venue.facts,
        location: host && !host.custom ? host.position : venue.facts.location,
      },
    },
    occupancies,
    areas: await venueAreas(db, [venueId], organisationId),
  }
}

/** Append a child revision, retaining the original operator and occupancy.
 * @param db Request database.
 * @param input Validated area form and optimistic revision.
 * @param actorId Authenticated author.
 * @returns Stable independent Area identity.
 */
export async function saveArea(
  db: Database,
  input: z.infer<typeof VenueAreaInput>,
  actorId: string,
): Promise<string> {
  const {
    venueId,
    organisationId,
    existing,
    names,
    occupancyId,
    description,
    geometry,
  } = input
  const { venue, areas, occupancies, parts, host } = await venueContext(db, input)
  if (venue.kind !== 'establishment') throw new Error('Areas require an establishment')
  if (
    input.partId &&
    (!host ||
      host.lease !== occupancyId ||
      !parts.some(p => p.id === input.partId && p.version === input.partVersion))
  )
    throw new Error('Mapped part changed or unavailable')
  const prior = areas.find(a => a.id === existing?.id)
  if (
    existing &&
    (!prior ||
      prior.organisationId !== organisationId ||
      prior.version !== existing.version ||
      (prior.expired && !prior.partId))
  )
    throw new Error('Area changed or unavailable')
  if (occupancyId && !occupancies.some(o => o.id === occupancyId))
    throw new Error('Occupancy unavailable')
  if (
    areas.some(
      a =>
        a.id !== prior?.id &&
        !a.expired &&
        Object.entries(names).some(
          ([tag, name]) => a.names[tag]?.toLowerCase() === name.toLowerCase(),
        ),
    )
  )
    throw new Error('Area already exists')
  const id = existing?.id ?? nanoid(12)
  const edge = nanoid(12)
  const level = input.level === undefined ? (prior?.levelOverride ?? null) : input.level
  const rawSource = {
    level,
    partId: input.partId ?? null,
    previousPartId: prior?.partId ?? null,
    unitOverride: input.unitOverride ?? prior?.unitOverride,
    partVersion: input.partVersion,
    kind: 'venue-area',
    actorId,
    venueId,
    description,
    geometry,
    occupancyId,
  }
  // Keep the accepted address and marker as historical evidence. Live Area views use the parent.
  const position = venue.facts.location
  const address = areaAddress(
    {
      version: 1,
      source: position.address,
      coordinates: position.geometry.coordinates,
      matchStatus: position.address.status,
      overrides: {},
    },
    level,
  ).source
  const facts = serializeLocationFacts(
    { names, phoneNumber: [], brands: [], location: { ...position, address } },
    'area',
  )
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(JSON.stringify([rawSource, facts])),
  )
  const hash = Array.from(new Uint8Array(digest), b =>
    b.toString(16).padStart(2, '0'),
  ).join('')
  const revision = db
    .insert(locationRevisionInput)
    .select(
      sql`SELECT ${nanoid(12)},${id},${(existing?.version ?? 0) + 1},'local',NULL,NULL,NULL,NULL,${hash},${JSON.stringify(rawSource)},${facts},strftime('%Y-%m-%dT%H:%M:%fZ','now')`,
    )
  // The unique revision number and membership guards fence concurrent edits in this batch.
  if (existing) await revision
  else
    await db.batch([
      db.insert(location).values({
        id,
        entityKind: 'operational',
        class: 'area',
        state: organisationId ? 'manual' : 'unresolved',
        ownerOrganisationId: organisationId,
      }),
      db.insert(locationMembership).values({
        id: edge,
        relationshipId: edge,
        scopeOrganisationId: organisationId,
        assertionState: 'asserted',
        membershipState: 'current',
        childLocationId: id,
        parentLocationId: venueId,
        actorId,
        evidence: [],
        provenance: { process: 'venue-area' },
      }),
      revision,
    ])
  return id
}

export const VenueLevelsInput = VenueScope.extend({
  version: z.number().int().nonnegative(),
  levels: VenueLevelEdits,
})

/** Append a scoped list of discrete levels under the same authority as Area editing.
 * @param db Request database. @param input Validated levels and current version.
 * @param actorId Authorized editor. @returns Completion after the version fence succeeds.
 */
export async function saveVenueLevels(
  db: Database,
  input: z.infer<typeof VenueLevelsInput>,
  actorId: string,
): Promise<void> {
  await venueContext(db, input)
  await db.run(sql`INSERT INTO venueLevelRevision(venueId,organisationId,version,levels,actorId) VALUES(
 ${input.venueId},${input.organisationId},${input.version + 1},${JSON.stringify(input.levels)},${actorId})`)
}
