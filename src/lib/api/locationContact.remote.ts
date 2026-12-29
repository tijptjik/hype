// VALIDATION
import { z } from 'zod'
// REMOTE
import { guardedQuery } from '#lib/api/server/guarded.js'
// DOMAIN
import { facebookTitle } from '#lib/locations/facebookTitle.server.js'

/** Look up a public account label for a signed-in admin editor.
 * @param input Account identifier only. @returns Public title when available.
 */
export const getFacebookTitle = guardedQuery(
  z.strictObject({
    account: z.string().regex(/^[a-z0-9][a-z0-9._-]{0,99}$/i),
    meta: z.object({ isAdminRequest: z.literal(true) }),
  }),
  async (input, ctx) => {
    if (!ctx.isAdminRequest || ctx.user.isAnonymous) return null
    return facebookTitle(input.account)
  },
)
