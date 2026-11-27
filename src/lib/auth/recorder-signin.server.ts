// AUTH
import {
  APIError,
  createAuthEndpoint,
  sensitiveSessionMiddleware,
} from 'better-auth/api'
import { setSessionCookie } from 'better-auth/cookies'
// VALIDATION
import { z } from 'zod'
import { recorderDigest, recorderNonce, recorderParameter } from './recorder-pkce'

const parameter = z.string().regex(recorderParameter)

/** Bind a browser-issued code to the original app challenge and state.
 * @param code Short-lived authorization code. @param challenge S256 verifier digest.
 * @param state App-generated correlation value. @returns A namespaced lookup key.
 */
async function grantKey(
  code: string,
  challenge: string,
  state: string,
): Promise<string> {
  return 'recorder-pkce:' + (await recorderDigest(code + '.' + challenge + '.' + state))
}

/** @returns Better Auth endpoints for same-phone consent and single-use native session exchange. */
export function recorderSignIn() {
  return {
    id: 'recorder-sign-in',
    endpoints: {
      authorizeRecorder: createAuthEndpoint(
        '/recorder/authorize',
        {
          method: 'POST',
          use: [sensitiveSessionMiddleware],
          body: z.object({
            challenge: parameter,
            state: parameter,
            account: z.string(),
          }),
        },
        async ctx => {
          const user = ctx.context.session.user
          if (
            ctx.headers?.get('origin') !== new URL(ctx.context.baseURL).origin ||
            ('isAnonymous' in user && user.isAnonymous) ||
            user.id !== ctx.body.account
          )
            throw new APIError('FORBIDDEN')
          const code = recorderNonce()
          // Persist only the bound digest. The callback never carries a session cookie.
          await ctx.context.internalAdapter.createVerificationValue({
            identifier: await grantKey(code, ctx.body.challenge, ctx.body.state),
            value: user.id,
            expiresAt: new Date(Date.now() + 120_000),
          })
          ctx.setHeader('cache-control', 'no-store')
          return ctx.json({ code })
        },
      ),
      exchangeRecorder: createAuthEndpoint(
        '/recorder/exchange',
        {
          method: 'POST',
          body: z.object({ code: parameter, verifier: parameter, state: parameter }),
        },
        async ctx => {
          if (
            ctx.headers?.get('x-hype-recorder') !== '1' ||
            ctx.headers.get('origin') !== new URL(ctx.context.baseURL).origin
          )
            throw new APIError('FORBIDDEN')
          const { code, verifier, state } = ctx.body
          const adapter = ctx.context.internalAdapter
          // A wrong verifier cannot redeem or burn another phone's grant.
          const key = await grantKey(code, await recorderDigest(verifier), state)
          const grant = await adapter.consumeVerificationValue(key)
          if (!grant) throw new APIError('UNAUTHORIZED')
          const user = await adapter.findUserById(grant.value)
          if (!user) throw new APIError('UNAUTHORIZED')
          const session = await adapter.createSession(user.id)
          await setSessionCookie(ctx, { user, session })
          ctx.setHeader('cache-control', 'no-store')
          return ctx.json({ connected: true })
        },
      ),
    },
  }
}
