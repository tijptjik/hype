// VALIDATION
import { z } from 'zod'
const point = z.tuple([z.number().finite(), z.number().finite()])
const ring = z.array(point).min(4).max(10000)
const polygon = z.array(ring).min(1).max(100)
export const planCalibrationSchema = z.object({
  rotation: z.number().finite().min(0).max(360),
  heightMetres: z.number().finite().positive().max(1000).nullable(),
  registration: z
    .object({
      origin: z.tuple([z.number().min(-180).max(180), z.number().min(-85).max(85)]),
      sourceCentre: point,
      metresPerPixel: z.number().finite().positive().max(1000),
      offset: point,
      rotation: z.number().finite().min(0).max(360),
      footprintId: z.string().min(1).max(200),
      footprintIds: z
        .array(z.string().min(1).max(200))
        .min(1)
        .max(100)
        .refine(ids => new Set(ids).size === ids.length, 'Choose each footprint once')
        .optional(),
      footprint: z.discriminatedUnion('type', [
        z.object({ type: z.literal('Polygon'), coordinates: polygon }),
        z.object({
          type: z.literal('MultiPolygon'),
          coordinates: z.array(polygon).min(1).max(100),
        }),
      ]),
    })
    .nullable(),
})
