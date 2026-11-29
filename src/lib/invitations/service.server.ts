// SVELTE
import { error } from '@sveltejs/kit'
// AUTH
import { buildInvitationEmail } from '#lib/auth/email.js'
import {
  authorizeProjectManageRolesForSubmission,
  authorizeProjectAssignCapabilitiesForSubmission,
} from '#lib/api/services/authz/project.js'
import { authorizeOrganisationManageRolesForSubmission } from '#lib/api/services/authz/organisation.js'
import {
  authorizeHubManageRolesForSubmission,
  isCoreHubAdmin,
} from '#lib/api/services/authz/hubPolicy.js'
import { canBrowseUsers } from '#lib/api/services/authz/userDirectory.js'
// DOMAIN
import { CAPABILITY_KEYS } from '#lib/capabilities.js'
import { ProjectRoleType } from '#lib/enums.js'
// TYPES
import type { GuardedBaseContext } from '#lib/api/guarded.types.js'
import type { CapabilityKey } from '#lib/capabilities.types.js'
import type { InvitationTarget } from './model'

// TABLE OF CONTENTS
// 1. Resource authorization and available assignments
// 2. Token handling and email dispatch

interface Assignment {
  name: string
  roles: string[]
  capabilities: CapabilityKey[]
}

/**
 * Resolve role-management authority and available grants from the current resource.
 * @param target - Schema-validated scope and persisted ID.
 * @param ctx - Signed-in actor and fresh role assignments.
 * @returns Server-resolved resource name and grant options.
 */
export async function invitationAssignment(
  target: InvitationTarget,
  ctx: GuardedBaseContext,
): Promise<Assignment> {
  const { userRoles } = ctx
  const user = { ...ctx.user, superAdmin: isCoreHubAdmin(userRoles) }
  if (user.isAnonymous) error(403, 'Sign in to manage invitations.')
  if (target.scope === 'platform') {
    if (
      target.id !== 'platform' ||
      !canBrowseUsers({ ...user, userRoles, hubId: ctx.event.locals.hub.id })
    )
      error(403, 'Insufficient role.')
    return { name: 'Hype', roles: ['user'], capabilities: [] }
  }
  // Only the validated scope enum selects table names. Bind every user-controlled value.
  const scope = target.scope
  const isProject = scope === 'project'
  const resource = await ctx.event.locals.platform.env.DB.prepare(`
    SELECT r.id,coalesce(nullif(t.name,''),r.code) AS name,
      ${isProject ? 'r.organisationId,o.hubId,r.capabilities' : scope === 'organisation' ? 'r.hubId' : 'r.id AS hubId'}
    FROM ${scope} r LEFT JOIN ${scope}I18n t ON t.${scope}Id=r.id AND t.locale='en'
    ${isProject ? 'JOIN organisation o ON o.id=r.organisationId AND o.isArchived=0' : ''}
    WHERE r.id=? AND r.isArchived=0`)
    .bind(target.id)
    .first<{
      id: string
      name: string
      organisationId: string
      hubId: string | null
      capabilities?: string
    }>()
  if (!resource) error(404, 'Resource unavailable.')
  const params = { user, userRoles, resource }
  const decision = isProject
    ? authorizeProjectManageRolesForSubmission(params)
    : scope === 'organisation'
      ? authorizeOrganisationManageRolesForSubmission(params)
      : authorizeHubManageRolesForSubmission(params)
  if (!decision.allowed) error(403, 'Insufficient role.')
  if (isProject) {
    const enabled = JSON.parse(resource.capabilities || '{}')
    const canAssign = authorizeProjectAssignCapabilitiesForSubmission(params).allowed
    return {
      name: resource.name,
      roles: Object.values(ProjectRoleType),
      capabilities: canAssign
        ? CAPABILITY_KEYS.filter(key => enabled?.[key] === true)
        : [],
    }
  }
  return scope === 'organisation'
    ? {
        name: resource.name,
        roles: ['member', 'owner'],
        capabilities: ['viewAnalytics'],
      }
    : { name: resource.name, roles: ['admin'], capabilities: [] }
}

/**
 * Hash the private email token before any database lookup or storage.
 * @param token - Random secret carried only by the email and recipient browser.
 * @returns SHA-256 hex digest.
 */
export async function invitationTokenHash(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return Array.from(new Uint8Array(digest), byte =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
}

/**
 * Reserve one assignment and activate it after the configured mail transport accepts it.
 * @param params - Validated destination, resource, role and explicit capability keys.
 * @param ctx - Authenticated request and Cloudflare bindings.
 * @returns Completion after provider acknowledgement has been persisted.
 */
export async function deliverInvitation(
  params: {
    target: InvitationTarget
    email: string
    role: string
    capabilities: string[]
  },
  ctx: GuardedBaseContext,
): Promise<void> {
  const { target, email, role, capabilities } = params
  const assignment = await invitationAssignment(target, ctx)
  if (
    !assignment.roles.includes(role) ||
    capabilities.some(
      key =>
        role === 'user' || !assignment.capabilities.some(allowed => allowed === key),
    )
  )
    error(403, 'Assignment unavailable.')
  const { DB, EMAIL, AUTH_EMAIL_FROM, PUBLIC_ORIGIN } = ctx.event.locals.platform.env
  if (!EMAIL || !AUTH_EMAIL_FROM) error(503, 'Invitation email is unavailable.')
  const id = crypto.randomUUID()
  const token = crypto.randomUUID() + crypto.randomUUID()
  const hash = await invitationTokenHash(token)
  const inviter = (
    ctx.user.name ||
    ctx.user.displayUsername ||
    ctx.user.username ||
    'A Hype administrator'
  )
    .replace(/[\r\n]+/g, ' ')
    .trim()
  const scopeId = target.scope === 'platform' ? '' : target.id
  // Remove expired reservations and reserve only while the mailbox still has no account.
  const [, reserved] = await DB.batch([
    DB.prepare(`DELETE FROM platformInvitation WHERE email=? AND scope=? AND coalesce(projectId,organisationId,hubId,'')=?
      AND claimedBy IS NULL AND expiresAt<=unixepoch()`).bind(
      email,
      target.scope,
      scopeId,
    ),
    DB.prepare(`INSERT INTO platformInvitation(id,tokenHash,email,inviterId,inviterName,targetName,scope,projectId,organisationId,hubId,role,capabilities,expiresAt)
      SELECT ?,?,?,?,?,?,?,?,?,?,?,?,unixepoch()+300 WHERE NOT EXISTS(SELECT 1 FROM user WHERE lower(trim(email))=?)
      ON CONFLICT DO NOTHING`).bind(
      id,
      hash,
      email,
      ctx.user.id,
      inviter,
      assignment.name,
      target.scope,
      target.scope === 'project' ? target.id : null,
      target.scope === 'organisation' ? target.id : null,
      target.scope === 'hub' ? target.id : null,
      role,
      JSON.stringify(Object.fromEntries(capabilities.map(key => [key, true]))),
      email,
    ),
  ])
  if (!reserved.meta.changes)
    error(409, 'An account or pending invitation already exists for this address.')
  const baseURL =
    ctx.event.locals.platform.env.ENVIRONMENT === 'local'
      ? ctx.event.url.origin
      : PUBLIC_ORIGIN
  const action = new URL(`/invite/${id}`, baseURL)
  action.searchParams.set('token', token)
  const { fromName, ...message } = buildInvitationEmail({
    inviter,
    target:
      target.scope === 'platform' ? null : assignment.name.replace(/[\r\n]+/g, ' '),
    actionUrl: action.href,
    baseURL,
    hub: ctx.event.locals.hub,
  })
  let messageId: string
  try {
    const sent = await EMAIL.send({
      to: email,
      from: { name: fromName, email: AUTH_EMAIL_FROM },
      ...(ctx.user.emailVerified && ctx.user.email ? { replyTo: ctx.user.email } : {}),
      ...message,
    })
    if (!sent?.messageId) throw new Error('Missing delivery acknowledgement')
    messageId = sent.messageId
  } catch {
    await DB.prepare('DELETE FROM platformInvitation WHERE id=? AND messageId IS NULL')
      .bind(id)
      .run()
    error(502, 'The mail service could not confirm sending. Please try again.')
  }
  const active = await DB.prepare(
    'UPDATE platformInvitation SET messageId=?, expiresAt=unixepoch()+604800 WHERE id=?',
  )
    .bind(messageId, id)
    .run()
  if (!active.meta.changes) error(409, 'The invitation was withdrawn while sending.')
}
