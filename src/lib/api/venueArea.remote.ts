// SVELTE
import { error } from '@sveltejs/kit'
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
  const { venue, areas, occupancies, levels, levelVersion } = await venueContext(
    ctx.db,
    input,
  )
  return {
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
