// DRIZZLE
import { and, eq, sql } from 'drizzle-orm'
// DB
import { platformInvitation } from '#lib/db/schema/platformInvitation.js'
import { executeRevisionBatch } from '#lib/db/services/revisionBatch.js'
import { prepareAdminResourceRevisionCapture } from '#lib/db/services/adminResourceRevision.js'
import { prepareOrganisationRevisionCapture } from '#lib/db/services/organisationRevision.js'
// TYPES
import type { Database } from '#lib/types.js'

/**
 * Claim a pending assignment for the session owner using mailbox verification or the emailed secret.
 * @param db - Database for the active account.
 * @param userId - Server-resolved session owner.
 * @param id - Invitation identifier.
 * @param tokenHash - Digest of the emailed token, omitted only for verified-email sign-in.
 * @returns Whether this request committed the grant.
 * @remarks The transaction rechecks proof and captures the parent revision before the role trigger runs.
 */
export async function claimInvitation(
  db: Database,
  userId: string,
  id: string,
  tokenHash?: string,
): Promise<boolean> {
  const proof =
    tokenHash === undefined
      ? sql`u.emailVerified=1 AND i.email=lower(trim(u.email))`
      : sql`i.tokenHash=${tokenHash}`
  const eligible = sql`EXISTS (SELECT 1 FROM claimablePlatformInvitation i JOIN user u ON u.id=${userId}
    WHERE i.id=${id} AND u.isArchived=0 AND coalesce(u.isAnonymous,0)=0 AND ${proof})`
  const invite = await db
    .select()
    .from(platformInvitation)
    .where(and(eq(platformInvitation.id, id), eligible))
    .get()
  if (!invite) return false
  const actor = { actorId: invite.inviterId, reason: 'Invitation accepted' }
  const target = sql`SELECT ${invite.projectId ?? invite.organisationId ?? invite.hubId} AS id`
  // Manage the same capture scopes and attribution as ordinary membership saves.
  const capture =
    invite.scope === 'platform'
      ? { before: [], after: [] }
      : invite.scope === 'organisation'
        ? await prepareOrganisationRevisionCapture(db, target, actor)
        : await prepareAdminResourceRevisionCapture(db, invite.scope, target, actor)
  const result = await executeRevisionBatch(db, eligible, [
    ...capture.before,
    db
      .update(platformInvitation)
      .set({ claimedBy: userId })
      .where(eq(platformInvitation.id, id)),
    ...capture.after,
  ])
  return result !== null
}

/**
 * Apply unexpired invitations to a durable account after verified sign-in.
 * @param db - Active authentication database.
 * @param userId - Account recognized by Better Auth.
 * @returns Completion after the eligible assignments have been applied.
 * @remarks The additive rollout check keeps existing sign-in usable before migration.
 */
export async function claimInvitationsOnSignIn(
  db: Database,
  userId: string,
): Promise<void> {
  const installed = await db
    .select({ exists: sql<number>`1` })
    .from(sql`sqlite_master`)
    .where(sql`type='view' AND name='claimablePlatformInvitation'`)
    .get()
  if (!installed) return
  const rows = await db
    .select({ id: sql<string>`i.id` })
    .from(
      sql`claimablePlatformInvitation i JOIN user u ON i.email=lower(trim(u.email))`,
    )
    .where(
      sql`u.id=${userId} AND u.emailVerified=1 AND u.isArchived=0 AND coalesce(u.isAnonymous,0)=0`,
    )
  // Each invitation is independently revocable and has its own resource history batch.
  for (const row of rows) await claimInvitation(db, userId, row.id)
}
