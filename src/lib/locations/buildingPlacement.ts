// VALIDATION
import { z } from 'zod'
// DOMAIN
import { planCalibrationSchema } from '#lib/indoor/planCalibrationSchema.js'

const id = z.string().min(1).max(200)
const coverage = z
  .object({
    whole: z.boolean(),
    members: z
      .array(id)
      .max(200)
      .refine(ids => ids.length === new Set(ids).size),
  })
  .refine(value => !value.whole || !value.members.length)
export const boundarySource = z.object({
  assetId: id,
  geometryId: id,
  revision: z.number().int().positive(),
  baseId: id,
  topId: id,
})
export const buildingPlacement = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('floor'),
    mapId: id,
    hash: z.string().regex(/^[a-f0-9]{64}$/),
    levelId: id,
    coverage,
    calibration: planCalibrationSchema,
    geographicReference: planCalibrationSchema.shape.registration
      .unwrap()
      .pick({ footprint: true, footprintId: true, footprintIds: true })
      .optional(),
    floorLabel: z.string().max(500).optional(),
    elevation: z.number().finite().nullable(),
    storeyHeight: z.number().finite().positive().nullable(),
    boundaries: boundarySource.nullable(),
  }),
  z.object({ kind: z.literal('slice'), sheet: id, modelId: id, coverage }),
])
export type BuildingPlacement = z.infer<typeof buildingPlacement>
export type FloorPlacement = Extract<BuildingPlacement, { kind: 'floor' }>
export type Coverage = BuildingPlacement['coverage']
export type PlacementRevision = {
  inheritedRevision?: number
  revision: number
  placement: BuildingPlacement
}

/** Identify the reviewed source independently of editable geometry and coverage.
 * @param placement Floor release or source slice. @returns Stable database key.
 */
export function placementKey(placement: BuildingPlacement): string {
  return JSON.stringify(
    placement.kind === 'floor'
      ? ['floor', placement.mapId, placement.hash, placement.levelId]
      : ['slice', placement.sheet, placement.modelId],
  )
}
