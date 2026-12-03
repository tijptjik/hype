// SVELTEKIT
import { error } from '@sveltejs/kit'
// VALIDATION
import { z } from 'zod'
// DRIZZLE
import { sql } from 'drizzle-orm'
// API
import { guardedCommand, guardedQuery } from './server/guarded'
import { requireLocationOrganisationManager } from './services/locationOwnership'
// DB
import {
  appendBuildingPlacement,
  effectivePlacementHead,
} from '#lib/db/services/buildingPlacement.js'
import { physicalBuildingMembers } from '#lib/db/services/physicalBuilding.js'
import { readMapBundle } from '#lib/db/services/premisesMap.js'
// DOMAIN
import { authorizeExteriorLocation } from '#lib/locations/exterior/authorize.server.js'
import { buildingPlacement } from '#lib/locations/buildingPlacement.js'
import { premisesMapStorage } from '#lib/indoor/server/storage.js'
// TYPES
import type { GuardedBaseContext } from './guarded.types'
import type { ExteriorSource } from '#lib/locations/exterior/assembly.js'
import type { FloorLine } from '#lib/locations/exterior/floorAlignment.js'

// TOC: Scope authorization | Current revisions | Source-fenced writes
const scopeSchema = z.object({
  locationId: z.string().min(1).max(200),
  organisationId: z.string().min(1).max(200).nullable(),
})

/** Check building and organisation access together. @param ctx Authenticated context. @param input Editor scope. @returns Completion. */
async function authorize(
  ctx: GuardedBaseContext,
  input: z.infer<typeof scopeSchema>,
): Promise<void> {
  await authorizeExteriorLocation(ctx, input.locationId)
  if (input.organisationId)
    await requireLocationOrganisationManager(ctx, input.organisationId)
}

/** Load current placement revisions in this editor scope. @param input Building and organisation. @returns Latest revision of each source. */
export const getBuildingPlacements = guardedQuery(scopeSchema, async (input, ctx) => {
  await authorize(ctx, input)
  const rows = await ctx.db.all<{
    scope: string
    revision: number
    placement: string
  }>(sql`
    SELECT p.scope,p.revision,p.placement FROM locationBuildingPlacement p
    WHERE p.locationId=${input.locationId} AND ${effectivePlacementHead(input.organisationId)}
    AND (p.placement->>'$.kind'!='floor' OR EXISTS(SELECT 1 FROM locationPremisesMap l JOIN premisesMap m ON m.id=l.mapId
      WHERE l.locationId=p.locationId AND m.id=p.placement->>'$.mapId' AND m.publishedHash=p.placement->>'$.hash'))
`)
  return rows.map(row => ({
    revision: row.scope === (input.organisationId ?? '') ? row.revision : 0,
    inheritedRevision: row.scope === (input.organisationId ?? '') ? 0 : row.revision,
    placement: buildingPlacement.parse(JSON.parse(row.placement)),
  }))
})

/** Append a reviewed placement for a current floor or model slice.
 * @param input Exact source, scope, expected revision and placement. @returns New revision.
 * @remarks Membership, source replacement and concurrent edits are fenced in the insertion.
 */
export const saveBuildingPlacement = guardedCommand(
  scopeSchema.extend({
    inheritedRevision: z.number().int().nonnegative().optional(),
    expectedRevision: z.number().int().nonnegative(),
    assetId: z.string().max(200),
    placement: buildingPlacement,
  }),
  async (input, ctx) => {
    if (!ctx.user.superAdmin) error(403, 'SUPER_ADMIN_REQUIRED')
    await authorize(ctx, input)
    const { placement: p, locationId, assetId } = input
    const bucket = premisesMapStorage(ctx.event.locals.platform)
    let sourceFence = sql`1`
    if (p.kind === 'floor') {
      sourceFence = sql`EXISTS(SELECT 1 FROM locationPremisesMap l JOIN premisesMap m ON m.id=l.mapId WHERE l.locationId=${locationId} AND l.mapId=${p.mapId} AND m.publishedHash=${p.hash})`
      if (!(await ctx.db.get(sql`SELECT 1 WHERE ${sourceFence}`)))
        error(409, 'Published drawing changed.')
      const bundle = await readMapBundle(bucket, p.mapId, p.hash)
      const floor = bundle.data.level_polygon.features.find(
        f => String(f.properties.level_id) === p.levelId,
      )
      if (!floor) error(400, 'Unknown drawing level.')
      p.floorLabel = String(floor.properties.level_name_en ?? p.levelId)
      if (bundle.data.coordinateSpace !== 'image-pixels' && p.calibration.registration)
        error(400, 'Geographic floors already have map coordinates.')
      if (p.calibration.registration)
        p.calibration.registration.rotation = p.calibration.rotation
      if (p.boundaries) {
        const b = p.boundaries
        if (b.assetId !== assetId) error(409, 'Exterior boundary source changed.')
        const row = await ctx.db.get<{ alignment: string }>(
          sql`SELECT alignment FROM locationExteriorAlignment WHERE locationId=${locationId} AND assetId=${assetId} AND geometryId=${b.geometryId} AND revision=${b.revision}`,
        )
        const lines: FloorLine[] = row ? JSON.parse(row.alignment).lines : []
        const base = lines.find(line => line.id === b.baseId),
          top = lines.find(line => line.id === b.topId)
        if (!base || !top || top.elevation <= base.elevation)
          error(400, 'Choose valid ordered exterior boundaries.')
        p.elevation = base.elevation
        p.storeyHeight = top.elevation - base.elevation
      }
    } else {
      const model = await ctx.db.get<{ sourceModelId: string; sourceSheet: string }>(
        sql`SELECT sourceModelId,sourceSheet FROM locationExteriorModel WHERE locationId=${locationId} AND assetId=${assetId}`,
      )
      if (!model) error(409, 'Exterior model changed.')
      if (model.sourceModelId === 'assembly') {
        const object = await bucket.get(`location-exteriors/${assetId}/assembly.json`)
        const manifest = await object?.json<{ sources: ExteriorSource[] }>()
        if (
          !manifest?.sources.some(
            ({ slice }) => slice.sheet === p.sheet && slice.modelId === p.modelId,
          )
        )
          error(409, 'Slice unavailable in this assembly.')
      } else if (model.sourceModelId !== p.modelId || model.sourceSheet !== p.sheet)
        error(409, 'Slice unavailable.')
    }
    const saved = await appendBuildingPlacement(ctx.db, ctx.user.id, input, sourceFence)
    if (!saved)
      error(
        409,
        'The placement, building membership or source changed. Reload to review it.',
      )
    return { revision: saved.revision, placement: p }
  },
)

/** Find current parent assemblies with source slices covering this constituent.
 * @param input Constituent Location and organisation scope.
 * @returns Authorized model URLs filtered to the constituent's current source slices.
 */
export const getConstituentModels = guardedQuery(scopeSchema, async (input, ctx) => {
  await authorize(ctx, input)
  const { locationId, organisationId } = input
  // Inspect only effective membership in a visible parent and the latest assignment of each slice.
  const rows = await ctx.db.all<{
    parentId: string
    assetId: string
    sourceModelId: string
    sourceSheet: string
    modelId: string
    sheet: string
  }>(sql`
    SELECT p.locationId parentId,e.assetId,e.sourceModelId,e.sourceSheet,
      p.placement->>'$.modelId' modelId,p.placement->>'$.sheet' sheet
    FROM locationBuildingPlacement p JOIN locationExteriorModel e ON e.locationId=p.locationId
    JOIN location l ON l.id=p.locationId
    WHERE ${effectivePlacementHead(organisationId)} AND p.placement->>'$.kind'='slice'
      AND l.state!='redirect' AND (l.state!='manual' OR l.ownerOrganisationId IS ${organisationId})
      AND (p.placement->>'$.coverage.whole'=1 OR EXISTS(SELECT 1 FROM json_each(p.placement,'$.coverage.members') WHERE value=${locationId}))
      AND EXISTS(SELECT 1 FROM json_each(${physicalBuildingMembers(sql`p.locationId`, organisationId)}) m WHERE m.value->>'$.childLocationId'=${locationId})
    ORDER BY p.locationId,sheet,modelId`)
  const parents = Map.groupBy(rows, row => row.parentId)
  const models = []
  for (const [parentId, slices] of parents) {
    await authorizeExteriorLocation(ctx, parentId)
    const { assetId, sourceModelId, sourceSheet } = slices[0]
    let valid = slices.filter(
      slice => slice.modelId === sourceModelId && slice.sheet === sourceSheet,
    )
    if (sourceModelId === 'assembly') {
      const object = await premisesMapStorage(ctx.event.locals.platform).get(
        `location-exteriors/${assetId}/assembly.json`,
      )
      const manifest = await object?.json<{ sources: ExteriorSource[] }>()
      valid = slices.filter(slice =>
        manifest?.sources.some(
          source =>
            source.slice.sheet === slice.sheet &&
            source.slice.modelId === slice.modelId,
        ),
      )
    }
    if (!valid.length) continue
    const search = new URLSearchParams()
    for (const slice of valid) search.append('slice', slice.modelId)
    const base = `/api/location-exterior/${encodeURIComponent(parentId)}/${assetId}/${sourceModelId}.gltf`
    models.push({
      parentId,
      modelIds: valid.map(slice => slice.modelId),
      url: sourceModelId === 'assembly' ? base + '?' + search : base,
    })
  }
  return models
})

/** Find published floors covering this constituent in its reviewed physical buildings.
 * @param input Constituent and organisation scope.
 * @returns Parent locations and level labels for navigation to their indoor maps.
 */
export const getConstituentFloors = guardedQuery(scopeSchema, async (input, ctx) => {
  await authorize(ctx, input)
  const { locationId, organisationId } = input
  // Match effective assignments against active membership and the current publication.
  const floors = await ctx.db.all<{
    parentId: string
    levelId: string
    label: string
  }>(sql`
    SELECT p.locationId parentId, p.placement->>'$.levelId' levelId,
      COALESCE(p.placement->>'$.floorLabel',p.placement->>'$.levelId') label
    FROM locationBuildingPlacement p JOIN location l ON l.id=p.locationId
    JOIN locationPremisesMap link ON link.locationId=l.id AND link.mapId=p.placement->>'$.mapId'
    JOIN premisesMap m ON m.id=link.mapId AND m.publishedHash=p.placement->>'$.hash'
    WHERE ${effectivePlacementHead(organisationId)} AND p.placement->>'$.kind'='floor'
      AND l.state!='redirect' AND (l.state!='manual' OR l.ownerOrganisationId IS ${organisationId})
      AND (p.placement->>'$.coverage.whole'=1 OR EXISTS(SELECT 1 FROM json_each(p.placement,'$.coverage.members') WHERE value=${locationId}))
      AND EXISTS(SELECT 1 FROM json_each(${physicalBuildingMembers(sql`p.locationId`, organisationId)}) m WHERE m.value->>'$.childLocationId'=${locationId})
    ORDER BY parentId,label`)
  for (const parentId of new Set(floors.map(floor => floor.parentId))) {
    await authorizeExteriorLocation(ctx, parentId)
  }
  return floors
})
