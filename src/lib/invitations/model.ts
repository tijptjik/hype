// VALIDATION
import { z } from 'zod'

export const InvitationScope = z.enum(['platform', 'project', 'organisation', 'hub'])
export const InvitationTarget = z.object({
  scope: InvitationScope,
  id: z.string().min(1).max(128),
})
export type InvitationTarget = z.infer<typeof InvitationTarget>
export const InvitationEmail = z.string().trim().toLowerCase().max(254).pipe(z.email())
