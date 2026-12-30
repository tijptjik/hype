// VALIDATION
import { z } from 'zod'

// A contribution may nominate only a public source identity, never an internal Location ID.
export const PlaceReferenceSchema = z.strictObject({
  ssId: z.string().trim().min(1).max(200),
  resourceReleaseId: z.string().trim().min(1).max(200),
})
export type PlaceReference = z.infer<typeof PlaceReferenceSchema>
