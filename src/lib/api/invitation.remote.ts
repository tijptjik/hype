// VALIDATION
import { z } from 'zod'
// API
import { guardedCommand, guardedQuery } from '#lib/api/server/guarded.js'
import { isCoreHubAdmin } from '#lib/api/services/authz/hubPolicy.js'
// INVITATIONS
import { InvitationEmail, InvitationTarget } from '#lib/invitations/model.js'
import {
  deliverInvitation,
  invitationAssignment,
} from '#lib/invitations/service.server.js'

const address = z.object({ target: InvitationTarget, email: InvitationEmail })

/**
 * Check whether a completed address can receive an invitation in this resource.
 * @param params - Email and resource selected by an administrator.
 * @returns Grant choices and any outstanding invitation visible to this manager.
 */
export const getInvitationOptions = guardedQuery(
  address,
  async ({ target, email }, ctx) => {
    const assignment = await invitationAssignment(target, ctx)
    const db = ctx.event.locals.platform.env.DB
    const pending = await db
      .prepare(
        `SELECT id,role,(scope!='platform' OR inviterId=? OR ?=1) AS canWithdraw
         FROM platformInvitation WHERE scope=? AND email=? AND coalesce(projectId,organisationId,hubId,'')=? AND claimedBy IS NULL AND expiresAt>unixepoch()`,
      )
      .bind(
        ctx.user.id,
        Number(isCoreHubAdmin(ctx.userRoles)),
        target.scope,
        email,
        target.scope === 'platform' ? '' : target.id,
      )
      .first<{ id: string; role: string; canWithdraw: number }>()
    const existing = await db
      .prepare('SELECT 1 FROM user WHERE lower(trim(email))=? LIMIT 1')
      .bind(email)
      .first()
    if (!pending && existing) return null
    return { ...assignment, pending }
  },
)

/**
 * Send one branded invitation with authorized resource access.
 * @param params - Completed address and selected grants.
 * @returns Completion after mail acceptance.
 */
export const sendInvitation = guardedCommand(
  address.extend({ role: z.string(), capabilities: z.array(z.string()).max(5) }),
  deliverInvitation,
)

/**
 * Withdraw an outstanding invitation within the manager's authorized scope.
 * @param params - Resource and opaque invitation identifier.
 * @returns Whether the invitation was still outstanding.
 */
export const revokeInvitation = guardedCommand(
  z.object({ target: InvitationTarget, id: z.uuid() }),
  async ({ target, id }, ctx) => {
    await invitationAssignment(target, ctx)
    const result = await ctx.event.locals.platform.env.DB.prepare(
      `DELETE FROM platformInvitation WHERE id=? AND scope=? AND coalesce(projectId,organisationId,hubId,'')=? AND claimedBy IS NULL
         AND (scope!='platform' OR inviterId=? OR ?=1)`,
    )
      .bind(
        id,
        target.scope,
        target.scope === 'platform' ? '' : target.id,
        ctx.user.id,
        Number(isCoreHubAdmin(ctx.userRoles)),
      )
      .run()
    return Boolean(result.meta.changes)
  },
)
