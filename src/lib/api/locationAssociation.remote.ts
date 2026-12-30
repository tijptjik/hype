// SVELTE
import { error } from '@sveltejs/kit'
// VALIDATION
import { z } from 'zod'
// REMOTE
import { guardedQuery } from '#lib/api/server/guarded.js'
// AUTHORIZATION
import { requireLocationOrganisationManager } from '#lib/api/services/locationOwnership.js'
// DB
import { venueAreas } from '#lib/db/services/venueArea.js'
import { probeProjectQuery } from '#lib/db/services/project.js'
import { nearbyAssociationLocations } from '#lib/db/services/locationAssociationCandidates.js'
// DOMAIN
import { NearbyPlacesInputSchema } from '#lib/locations/discovery.js'
import { matchesPlaceSearchFilters } from '#lib/locations/placeSearchFilters.js'
import { locationDistance } from '#lib/locations/searchPresentation.js'
import { AssociationKindSchema } from '#lib/locations/association.js'

/** Search matching-kind Locations from an Address or another discovery family.
 * @param input Persisted project scope, chosen kind and original address coordinates.
 * @returns Accessible candidate identities without creating or linking records.
 * @remarks Ownership is resolved and authorized before private Location facts are loaded.
 */
export const searchDraftAssociationLocations = guardedQuery(
  z.strictObject({
    projectId: z.string().min(1),
    kind: AssociationKindSchema,
    coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
  }),
  async (input, ctx) => {
    if (ctx.user.isAnonymous) error(403, 'ACCOUNT_REQUIRED')
    const project = await probeProjectQuery(ctx.db, {
      ref: input.projectId,
      refKey: 'id',
    })
    if (!project) error(404, 'PROJECT_NOT_FOUND')
    await requireLocationOrganisationManager(ctx, project.organisationId)
    return nearbyAssociationLocations(ctx.db, input)
  },
)

/** Discover local and imported records of the intended kind before falling back to source evidence.
 * @param input Authorized project, intended kind and literal search text.
 * @returns Bounded readable records and explicit coverage information.
 */
export const searchTargetLocations = guardedQuery(
  z
    .strictObject({
      projectId: z.string().min(1),
      kind: AssociationKindSchema,
      q: z.string().trim().max(200),
      near: NearbyPlacesInputSchema.optional(),
      sourceIds: z.array(z.string().min(1).max(200)).min(1).max(20).optional(),
    })
    .refine(value =>
      value.sourceIds
        ? !value.near && !value.q && value.kind === 'establishment'
        : value.near
          ? value.kind === 'establishment'
          : Boolean(value.q),
    ),
  async (input, ctx) => {
    const project = await probeProjectQuery(ctx.db, {
      ref: input.projectId,
      refKey: 'id',
    })
    if (!project) error(404, 'PROJECT_NOT_FOUND')
    await requireLocationOrganisationManager(ctx, project.organisationId)
    const { listLocationResources } = await import(
      '#lib/db/services/locationDirectory.js'
    )
    // Apply the radius to effective local markers before merging with upstream results.
    const near = input.near
    const nearby = near
      ? await nearbyAssociationLocations(ctx.db, {
          projectId: input.projectId,
          kind: 'establishment',
          coordinates: near.coordinates,
          discovery: { radius: near.radius, q: input.q },
        })
      : null
    const found =
      near && nearby
        ? {
            data: nearby.rows
              .filter(row =>
                matchesPlaceSearchFilters(near.filters, {
                  operatingStatus: row.facts.operatingStatus,
                }),
              )
              .sort(
                (a, b) =>
                  locationDistance(
                    near.coordinates,
                    a.facts.location.geometry.coordinates,
                  ) -
                  locationDistance(
                    near.coordinates,
                    b.facts.location.geometry.coordinates,
                  ),
              )
              .map(row => ({
                ...row,
                placeCategory: null,
                id: row.locationId,
                state:
                  row.recordMode === 'manual'
                    ? ('manual' as const)
                    : ('unresolved' as const),
              })),
            nextCursor: null,
            totalCount: null,
          }
        : await listLocationResources(ctx.db, {
            kind: input.kind,
            q: input.q,
            sourceIds: input.sourceIds,
            sharedMatch: true,
            organisationId: project.organisationId,
            includeCount: false,
            searchEstablishmentAliases: input.kind === 'establishment',
            linkedBuildingAddresses: input.kind === 'building',
          })
    const children =
      input.kind === 'establishment'
        ? await venueAreas(
            ctx.db,
            found.data.map(r => r.id),
            project.organisationId,
          )
        : []
    return {
      ...found,
      limited: nearby?.limited ?? Boolean(found.nextCursor),
      data: found.data.map(row => ({
        ...row,
        areas: children
          .filter(a => a.venueId === row.id && !a.expired)
          .map(({ id, names, level }) => ({ id, names, level })),
      })),
    }
  },
)

/** Suggest multilingual complex names from the shared directory.
 * @param query Name fragment. @returns Shared labels only.
 */
export const searchComplexNames = guardedQuery(
  z.string().trim().min(1).max(160),
  async (query, ctx) => {
    if (ctx.user.isAnonymous) error(403, 'ACCOUNT_REQUIRED')
    const { findComplexNames } = await import('#lib/db/services/complexNames.js')
    return findComplexNames(ctx.db, query)
  },
)
