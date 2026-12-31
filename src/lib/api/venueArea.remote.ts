// SVELTE
import { error } from '@sveltejs/kit'
// VALIDATION
import { z } from 'zod'
// DRIZZLE
import { sql } from 'drizzle-orm'
// SERVICES
import { listLocationResources } from '#lib/db/services/locationDirectory.js'
// REMOTE
import { guardedCommand, guardedQuery } from '#lib/api/server/guarded.js'
// AUTHORIZATION
import { canManageSharedLocationIdentity } from '#lib/api/services/authz/location.js'
import { requireLocationOrganisationManager } from '#lib/api/services/locationOwnership.js'
// DOMAIN
import { areaAddress } from '#lib/locations/venueLevel.js'
import { addressLocationNames } from '#lib/locations/addressIdentity.js'
// DB
import { probeLocationIdentityScope } from '#lib/db/services/locationIdentityReview.js'
import { isCanonicalLocationDraft } from '#lib/locations/canonicalDraft.js'
import type { GuardedBaseContext } from '#lib/api/guarded.types.js'
import {
  VenueLevelsInput,
  saveVenueLevels,
  VenueAreaInput,
  VenueScope,
  saveArea,
  venueContext,
} from '#lib/db/services/venueArea.js'

/** Apply the same private ownership and unpublished draft boundary as the Location editor.
 * @param ctx Request context with current roles.
 * @param input Scoped parent identity.
 * @returns Whether the actor can manage children in this scope.
 */
async function authorizeVenue(
  ctx: GuardedBaseContext,
  input: { venueId: string; organisationId: string | null },
): Promise<boolean> {
  if (ctx.user.isAnonymous) error(403, 'ACCOUNT_REQUIRED')
  const parent = await probeLocationIdentityScope(ctx.db, input.venueId)
  if (
    !parent ||
    parent.state === 'redirect' ||
    (parent.state === 'manual' && parent.ownerOrganisationId !== input.organisationId)
  )
    error(404, 'LOCATION_NOT_FOUND')
  if (isCanonicalLocationDraft(parent) && !ctx.user.superAdmin)
    error(403, 'SUPER_ADMIN_REQUIRED')
  if (input.organisationId)
    await requireLocationOrganisationManager(ctx, input.organisationId)
  return Boolean(
    input.organisationId ||
      ctx.user.superAdmin ||
      canManageSharedLocationIdentity({ ...ctx.user, userRoles: ctx.userRoles }),
  )
}

/** Read venue children in the authorized scope.
 * @param input Establishment identity and optional private scope.
 * @returns Visible Areas and physical occupancy options.
 */
export const getVenueAreas = guardedQuery(VenueScope, async (input, ctx) => {
  const canEdit = await authorizeVenue(ctx, input)
  const { venue, areas, occupancies, levels, levelVersion, host, parts } =
    await venueContext(ctx.db, input)
  return {
    host: host
      ? {
          ...host,
          position: {
            ...host.position,
            address: { ...host.position.address, rawSource: {} },
          },
        }
      : null,
    parts: parts.map(({ id, version, name, unitId, level }) => ({
      id,
      version,
      name,
      unitId,
      level,
    })),
    levels,
    levelVersion,
    areas: areas.map(area => ({
      ...area,
      address: addressLocationNames(
        areaAddress(
          {
            version: 1,
            source: venue.facts.location.address,
            coordinates: venue.facts.location.geometry.coordinates,
            matchStatus: venue.facts.location.address.status,
            overrides: {},
          },
          area.level,
          area.unit,
        ),
      ),
    })),
    occupancies,
    canEdit,
    address: addressLocationNames({
      version: 1,
      source: venue.facts.location.address,
      coordinates: venue.facts.location.geometry.coordinates,
      matchStatus: venue.facts.location.address.status,
      overrides: {},
    }),
  }
})

/** Create or revise a venue-owned Area.
 * @param input Parent, scoped identity, expected version, translated names and placement.
 * @returns The persisted child Location ID.
 */
export const saveVenueArea = guardedCommand(VenueAreaInput, async (input, ctx) => {
  if (!(await authorizeVenue(ctx, input))) error(403, 'INSUFFICIENT_ROLE')
  return saveArea(ctx.db, input, ctx.user.id)
})

/** Revise the venue's discrete operational levels.
 * @param input Authorized venue, version and levels. @returns Success after persistence.
 */
export const updateVenueLevels = guardedCommand(
  VenueLevelsInput,
  async (input, ctx) => {
    if (!(await authorizeVenue(ctx, input))) error(403, 'INSUFFICIENT_ROLE')
    await saveVenueLevels(ctx.db, input, ctx.user.id)
    return true
  },
)

/** Search physical hosts visible to this editor.
 * @param input Operational identity, scope and search text. @returns Building choices.
 */
export const findVenueBuildings = guardedQuery(
  VenueScope.extend({ q: z.string().trim().min(2).max(120) }),
  async (input, ctx) => {
    if (!(await authorizeVenue(ctx, input))) error(403, 'INSUFFICIENT_ROLE')
    const results = await listLocationResources(ctx.db, {
      organisationId: input.organisationId ?? undefined,
      kind: 'building',
      excludeCanonicalDrafts: !ctx.user.superAdmin,
      q: input.q,
      searchAddress: true,
    })
    return results.data
      .filter(b => b.id !== input.venueId && b.state !== 'redirect' && b.facts)
      .map(b => ({
        id: b.id,
        name: b.facts?.names.en || Object.values(b.facts?.names ?? {})[0] || b.id,
      }))
  },
)

/** Append a tenancy under the exact selected scope and predecessor.
 * @param input Tenant, expected occupancy and building. @returns New revision identity.
 */
export const linkVenueBuilding = guardedCommand(
  VenueScope.extend({ expected: z.string().nullable(), buildingId: z.string().min(1) }),
  async (input, ctx) => {
    if (!(await authorizeVenue(ctx, input))) error(403, 'INSUFFICIENT_ROLE')
    const { host, occupancies } = await venueContext(ctx.db, input)
    const { buildingId, venueId, organisationId } = input
    const building = await probeLocationIdentityScope(ctx.db, buildingId)
    if (
      !building ||
      buildingId === venueId ||
      buildingId === host?.id ||
      building.state === 'redirect' ||
      (isCanonicalLocationDraft(building) && !ctx.user.superAdmin)
    )
      error(404, 'BUILDING_UNAVAILABLE')
    if (
      (host?.lease ?? null) !== input.expected ||
      (host && (host.owner !== organisationId || occupancies.length !== 1)) ||
      (!host && occupancies.length)
    )
      error(409, 'OCCUPANCY_CHANGED')
    const id = crypto.randomUUID()
    // Check both endpoints and the current scoped head in the write statement.
    const saved = await ctx.db.get<{
      id: string
    }>(sql`INSERT INTO locationOccupancy(id,relationshipId,previousRevisionId,scopeOrganisationId,establishmentLocationId,containerLocationId,assertionState,occupancyState,actorId,evidence,provenance)
 SELECT ${id},${host?.root ?? id},${input.expected},${organisationId},v.id,b.id,'asserted','current',${ctx.user.id},'[]','{"process":"building-tenancy"}'
 FROM location v,location b WHERE v.id=${venueId} AND b.id=${buildingId} AND b.class='building' AND b.state!='redirect' AND v.state!='redirect'
 AND (b.ownerOrganisationId IS NULL OR b.ownerOrganisationId=${organisationId})
 AND (v.ownerOrganisationId IS NULL OR v.ownerOrganisationId=${organisationId})
 AND ${host ? sql`EXISTS(SELECT 1 FROM locationOccupancyHead WHERE id=${host.lease})` : sql`NOT EXISTS(SELECT 1 FROM locationOccupancyHead WHERE establishmentLocationId=v.id AND (scopeOrganisationId IS NULL OR scopeOrganisationId=${organisationId}) AND assertionState='asserted' AND occupancyState='current')`}
 RETURNING id`)
    if (!saved) error(409, 'OCCUPANCY_CHANGED')
    return saved.id
  },
)
