// VALIDATION
import { z } from 'zod'
// DOMAIN
import { day, eventContent, resourceId } from './model'

export const eventFilters = z.strictObject({
  q: z.string().max(240).optional(),
  type: eventContent.shape.type.optional(),
  purpose: eventContent.shape.purpose.removeDefault().unwrap().optional(),
  status: eventContent.shape.status.optional(),
  from: day.optional(),
  to: day.optional(),
  scheduled: z.boolean().optional(),
  limited: z.boolean().optional(),
  sortBy: z.enum(['start', 'end', 'title', 'createdAt', 'modifiedAt']).optional(),
  descending: z.boolean().optional(),
})
export type EventFilters = z.output<typeof eventFilters>
const ids = z.array(z.string().min(1).max(100))
export const eventIndexQuery = z.strictObject({
  meta: z.object({ isAdminRequest: z.boolean() }).optional(),
  prisms: z.strictObject({ organisation: ids, project: ids, layer: ids }),
  featureId: resourceId.optional(),
  locationId: resourceId.optional(),
  filters: eventFilters,
  offset: z.int().nonnegative().nullable(),
})
export type EventIndexQuery = z.output<typeof eventIndexQuery>
export const eventPageSize = 50
export const eventLabels = {
  event: 'Event',
  programme: 'Programme',
} satisfies Record<NonNullable<EventFilters['type']>, string>
export const purposeLabels = {
  pickupWindow: 'Pickup window',
  dropoffWindow: 'Drop-off window',
} satisfies Record<NonNullable<EventFilters['purpose']>, string>
