// SVELTE
import { error, fail, redirect } from '@sveltejs/kit'
// INVITATIONS
import client from '#lib/db/index.js'
import { claimInvitation } from '#lib/invitations/claim.server.js'
import { invitationTokenHash } from '#lib/invitations/service.server.js'
// TYPES
import type { Actions, PageServerLoad } from './$types'

const cookieName = 'hype-invitation'
const tokenFormat = /^[0-9a-f-]{72}$/

/**
 * Move the email secret into a path-scoped cookie before starting authentication.
 * @param event - Request, active account and invitation-specific cookie jar.
 * @returns Public invitation context and the account that would receive the grant.
 * @remarks Email scanners may follow GET links. Only an authenticated POST can redeem the token.
 */
export const load: PageServerLoad = async ({
  params,
  url,
  cookies,
  locals,
  setHeaders,
}) => {
  setHeaders({ 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer' })
  const token = url.searchParams.get('token')
  if (token !== null) {
    if (!tokenFormat.test(token)) error(404, 'Invitation unavailable.')
    cookies.set(cookieName, token, {
      path: url.pathname,
      httpOnly: true,
      sameSite: 'lax',
      secure: url.protocol === 'https:',
      maxAge: 604800,
    })
    redirect(303, url.pathname)
  }
  const secret = cookies.get(cookieName)
  if (!secret) error(404, 'Open the private link in your invitation email.')
  const db = locals.platform.env.DB
  const record = await db
    .prepare(`SELECT i.inviterName,i.targetName,i.role,i.scope,i.claimedBy,coalesce(i.projectId,i.organisationId,i.hubId) AS resourceId,
    EXISTS(SELECT 1 FROM claimablePlatformInvitation c WHERE c.id=i.id) AS available
    FROM platformInvitation i WHERE i.id=? AND i.tokenHash=?`)
    .bind(params.id, await invitationTokenHash(secret))
    .first<{
      inviterName: string
      targetName: string
      role: string
      resourceId: string | null
      scope: string
      claimedBy: string | null
      available: number
    }>()
  const account =
    locals.session && locals.user && !locals.user.isAnonymous ? locals.user : null
  const accepted = !!account && record?.claimedBy === account.id
  if (!record || (!record.available && !accepted))
    error(410, 'This invitation is unavailable. Ask the sender for a new link.')
  return {
    inviter: record.inviterName,
    target: record.targetName,
    role: record.role,
    scope: record.scope,
    accepted,
    destination:
      record.resourceId && record.role !== 'user'
        ? `/admin/${record.scope}s/${encodeURIComponent(record.resourceId)}`
        : '/',
    path: url.pathname,
    account: account
      ? {
          id: account.id,
          label: account.email || account.displayUsername || account.name || account.id,
        }
      : null,
  }
}

/** Atomically accept the displayed assignment for the confirmed account.
 * @param event - Authenticated form submission carrying the private invitation cookie.
 * @returns A fresh receipt page or a recoverable form error.
 */
export const actions = {
  default: async ({ params, locals, cookies, request, url }) => {
    const { user, session } = locals
    const data = await request.formData()
    if (!session || !user || user.isAnonymous || data.get('accountId') !== user.id)
      return fail(409, {
        message: 'Your signed-in account changed. Reload to confirm it.',
      })
    const token = cookies.get(cookieName)
    if (!token)
      return fail(410, { message: 'Open the private link in your invitation email.' })
    // Recheck the durable identity, token, resource state and expiry in the same write as the grant.
    const claimed = await claimInvitation(
      client(locals.platform.env.DB),
      user.id,
      params.id,
      await invitationTokenHash(token),
    )
    if (!claimed)
      return fail(410, {
        message:
          'This invitation has expired, was withdrawn, or has already been accepted.',
      })
    redirect(303, url.pathname)
  },
} satisfies Actions
