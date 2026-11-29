// VALIDATION
import { z } from 'zod'
// DOMAIN
import { mapIdSchema, releaseHashSchema } from '../indoor/releases'

const sessionId = z.string().min(1).max(100)
const percent = z.tuple([z.number().min(0).max(100), z.number().min(0).max(100)])
export const recorderPlacementSchema = z.object({
  spatialRealm: z.enum(['interior', 'exterior']).nullable(),
  locationId: sessionId.nullable(),
  pin: z
    .union([
      z.object({
        realm: z.literal('exterior'),
        surface: z.literal('facade'),
        assetId: z.uuid(),
        geometryId: z.union([
          z.uuid(),
          z.string().regex(/^comparison-[a-f0-9]{64}\.glb$/),
        ]),
        facadeId: z.string().regex(/^view-\d{1,5}$/),
        direction: z.enum([
          'North',
          'Northeast',
          'East',
          'Southeast',
          'South',
          'Southwest',
          'West',
          'Northwest',
        ]),
        percent: percent.nullable(),
        depth: z.number().optional(),
        blend: z.number().min(0).max(2),
        alignmentRevision: z.number().int().nonnegative(),
        floorId: sessionId.optional(),
        floorLabel: z.string().max(1000).optional(),
      }),
      z.object({
        realm: z.literal('exterior'),
        point: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
      }),
      z.object({
        realm: z.literal('interior'),
        mapId: mapIdSchema,
        hash: releaseHashSchema,
        floorId: z.string().min(1).max(200),
        point: z.tuple([z.number(), z.number()]).nullable(),
        percent: percent.optional(),
        unitId: z.string().min(1).max(200).optional(),
        unitLabel: z.string().max(1000).optional(),
        unitAddress: z.string().max(2000).optional(),
        unitLocationId: sessionId.optional(),
        unitCategory: z.string().max(200).optional(),
      }),
    ])
    .nullable(),
})
