// @vitest-environment node
// NODE
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
// TESTS
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
// DB
import { getTableConfig } from 'drizzle-orm/sqlite-core'
import { runWithEndpointContext } from '@better-auth/core/context'
import {
  breadlineImportUser,
  breadlineImportIdentity,
  user,
  session,
  verification,
} from '#lib/db/schema/user.js'
// AUTH
import { getAuthForRequest } from '#lib/auth.js'
import { recorderDigest, recorderNonce } from '#lib/auth/recorder-pkce.js'
import { toLinkedAccountSelector } from '#lib/auth/account-selector.js'
import { generateDisplayUsernameFromId } from '#lib/utils/username-generator.server.js'
// FIXTURES
import { createAuthDatabase, createAuthHookTables } from './fixtures/authDatabase'

// Signup coverage needs the real seeded generator, not the shared constant stub.
vi.unmock('unique-names-generator')

// Role enrichment is unrelated to account storage; all auth persistence uses Drizzle/D1.
vi.mock('#lib/db/services/user.js', () => ({
  getUserRoles: vi.fn(async (): Promise<unknown[]> => []),
}))

const previousMigration = readFileSync(
  'migrations/0076_better_auth_1_7_account_issuer.sql',
  'utf8',
)
const migration = readFileSync(
  'migrations/0077_better_auth_1_7_3_account_identity.sql',
  'utf8',
)
let sqlite: DatabaseSync
let serial = 0

beforeEach(() => {
  sqlite = new DatabaseSync(':memory:')
  sqlite.exec('PRAGMA foreign_keys = ON')
  // Use application column types and required constraints for the surrounding auth tables.
  for (const table of [
    user,
    session,
    verification,
    breadlineImportUser,
    breadlineImportIdentity,
  ]) {
    const config = getTableConfig(table)
    const columns = config.columns.map(
      column =>
        `"${column.name}" ${column.getSQLType()}${column.primary ? ' PRIMARY KEY' : ''}${column.notNull ? ' NOT NULL' : ''}`,
    )
    sqlite.exec(`CREATE TABLE "${config.name}" (${columns.join(', ')})`)
  }
  createAuthHookTables(sqlite)
  sqlite.exec('CREATE UNIQUE INDEX user_username_nocase_uidx ON user(lower(username))')
  // Start from the actual account DDL in the deployed migration, not a permissive mock.
  const accountDDL = previousMigration.match(
    /CREATE TABLE "account_new" \([\s\S]*?\n\);/,
  )?.[0]
  if (!accountDDL) throw new Error('Missing 0076 account DDL')
  sqlite.exec(accountDDL.replace('"account_new"', '"account"'))
  sqlite.exec(
    'CREATE UNIQUE INDEX account_issuer_accountId_uidx ON account(issuer, accountId)',
  )
})
afterEach(() => sqlite.close())

/**
 * Runs the production auth factory against SQLite through the D1 prepared-statement interface.
 * @returns The real Better Auth instance with its configured Drizzle adapter.
 */
function createAuth(): ReturnType<typeof getAuthForRequest> {
  const DB = createAuthDatabase(sqlite)
  return getAuthForRequest(
    new Headers({ host: `adapter-${++serial}.example`, 'x-forwarded-proto': 'https' }),
    {
      DB: DB as never,
      AUTH_SECRET: 'integration-test-only-secret-longer-than-thirty-two-characters',
      AUTH_GOOGLE_ID: '',
      AUTH_GOOGLE_SECRET: '',
      AUTH_FACEBOOK_ID: '',
      AUTH_FACEBOOK_SECRET: '',
      AUTH_EMAIL_FROM: 'test@example.com',
      EMAIL: { send: vi.fn(async () => ({})) } as never,
    },
  )
}

describe('Better Auth production Drizzle adapter', () => {
  it('connects Recorder to the browser account with a separately revocable session', async () => {
    sqlite.exec(migration)
    sqlite.exec(readFileSync('migrations/0260_recorder_device_code.sql', 'utf8'))
    const auth = createAuth()
    const credentials = {
      email: 'recorder@example.com',
      password: 'valid-recorder-password',
    }
    const { user } = await auth.api.signUpEmail({
      body: { ...credentials, name: 'Contributor' },
    })
    sqlite.prepare('UPDATE user SET emailVerified = 1 WHERE id = ?').run(user.id)
    const browser = await auth.api.signInEmail({ body: credentials, asResponse: true })
    const sessionHeaders = (response: Response) =>
      new Headers({
        cookie: response.headers
          .getSetCookie()
          .map(value => value.split(';')[0])
          .join('; '),
      })
    const headers = sessionHeaders(browser)
    const client_id = 'hk.hype.recorder'
    const grant = await auth.api.deviceCode({ body: { client_id } })
    const query = { user_code: grant.user_code }
    expect((await auth.api.deviceVerify({ headers, query })).client_id).toBe(client_id)
    await auth.api.deviceApprove({ headers, body: { userCode: grant.user_code } })
    const request = {
      headers: new Headers({ 'x-hype-recorder': '1' }),
      body: {
        client_id,
        device_code: grant.device_code,
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code' as const,
      },
      asResponse: true as const,
    }
    const redeemed = await auth.api.deviceToken(request)
    expect(redeemed.status).toBe(200)
    const device = await auth.api.getSession({ headers: sessionHeaders(redeemed) })
    const web = await auth.api.getSession({ headers })
    expect(device?.user.id).toBe(user.id)
    expect(device?.session.id).not.toBe(web?.session.id)
    expect((await auth.api.deviceToken(request)).ok).toBe(false)
    await auth.api.signOut({ headers: sessionHeaders(redeemed) })
    expect(sqlite.prepare('SELECT userId FROM session').all()).toEqual([
      { userId: user.id },
    ])
    expect((await auth.api.getSession({ headers }))?.user.id).toBe(user.id)
  })

  it('binds a single-use Recorder authorization to the approving account and PKCE verifier', async () => {
    sqlite.exec(migration)
    const auth = createAuth()
    const origin = new URL((await auth.$context).baseURL).origin
    const credentials = {
      email: 'field@example.com',
      password: 'valid-recorder-password',
    }
    const { user } = await auth.api.signUpEmail({
      body: { ...credentials, name: 'Field' },
    })
    sqlite.prepare('UPDATE user SET emailVerified = 1 WHERE id = ?').run(user.id)
    const browser = await auth.api.signInEmail({ body: credentials, asResponse: true })
    const cookie = (response: Response) =>
      response.headers
        .getSetCookie()
        .map(value => value.split(';')[0])
        .join('; ')
    const headers = new Headers({ cookie: cookie(browser), origin })
    const account = (await auth.api.getSession({ headers }))!.user.id
    const verifier = recorderNonce()
    const state = recorderNonce()
    const body = { account, state, challenge: await recorderDigest(verifier) }
    const approve = () => auth.api.authorizeRecorder({ headers, body })
    const exchange = (code: string, secret = verifier, expectedState = state) =>
      auth.api.exchangeRecorder({
        headers: new Headers({ origin, 'x-hype-recorder': '1' }),
        body: { code, verifier: secret, state: expectedState },
        asResponse: true,
      })
    await expect(
      auth.api.authorizeRecorder({ headers: new Headers({ origin }), body }),
    ).rejects.toThrow()
    await expect(
      auth.api.authorizeRecorder({ headers, body: { ...body, account: 'changed' } }),
    ).rejects.toThrow()
    const { code } = await approve()
    expect((await exchange(code, recorderNonce())).status).toBe(401)
    expect((await exchange(code, verifier, recorderNonce())).status).toBe(401)
    const responses = await Promise.all([exchange(code), exchange(code)])
    expect(responses.map(r => r.status).sort()).toEqual([200, 401])
    const device = new Headers({ cookie: cookie(responses.find(r => r.ok)!) })
    const nativeSession = await auth.api.getSession({ headers: device })
    const browserSession = await auth.api.getSession({ headers })
    expect(nativeSession?.user.id).toBe(account)
    expect(nativeSession?.session.id).not.toBe(browserSession?.session.id)
    await auth.api.signOut({ headers: device })
    expect((await auth.api.getSession({ headers }))?.user.id).toBe(account)
    const expired = await approve()
    sqlite.prepare('UPDATE verification SET expiresAt = 0').run()
    expect((await exchange(expired.code)).status).toBe(401)
  })

  it('registers consecutive accounts without a client-supplied username', async () => {
    sqlite.exec(migration)
    const auth = createAuth()
    const users = []
    for (const name of ['First', 'Second']) {
      const result = await auth.api.signUpEmail({
        body: {
          name,
          email: `${name.toLowerCase()}@example.com`,
          password: 'integration-password-123',
        },
      })
      users.push(result.user)
      const displayUsername = generateDisplayUsernameFromId(result.user.id)
      expect(result.user).toMatchObject({
        username: displayUsername.toLowerCase(),
        displayUsername,
      })
      expect(
        sqlite.prepare('SELECT username FROM user WHERE id = ?').get(result.user.id),
      ).toMatchObject({ username: displayUsername.toLowerCase() })
    }
    expect(users[0].id).not.toBe(users[1].id)
    expect(users[0].username).not.toBe(users[1].username)
  })

  it('reproduces issuer failure before migration and persists credentials after migration', async () => {
    const auth = createAuth()
    const context = await auth.$context
    const created = await runWithEndpointContext({ context: context as never }, () =>
      context.internalAdapter.createUser(
        {
          name: 'User',
          email: 'user@example.com',
          emailVerified: true,
        },
        { method: 'email-password' },
      ),
    )
    const credential = {
      userId: created.id,
      accountId: created.id,
      providerId: 'credential',
      password: 'stored-hash',
    }
    await expect(context.internalAdapter.createAccount(credential)).rejects.toThrow()
    expect(sqlite.prepare('SELECT * FROM account').all()).toEqual([])
    sqlite.exec(migration)
    const saved = await context.internalAdapter.createAccount(credential)
    expect(
      sqlite.prepare('SELECT * FROM account WHERE id = ?').get(saved.id),
    ).toMatchObject({
      userId: created.id,
      providerId: 'credential',
      password: 'stored-hash',
      issuer: null,
    })
  })

  it('registers, signs in and resolves a persisted session through the real adapter', async () => {
    sqlite.exec(migration)
    const auth = createAuth()
    const body = {
      name: 'User',
      username: 'MixedCaseUser',
      email: 'signup@example.com',
      password: 'integration-password-123',
    }
    const registered = await auth.api.signUpEmail({ body })
    expect(registered.user.email).toBe(body.email)
    // Preserve chosen spelling alongside the canonical lookup value.
    expect(registered.user.username).toBe('mixedcaseuser')
    expect(registered.user).toMatchObject({ displayUsername: 'MixedCaseUser' })
    expect(
      sqlite.prepare('SELECT username FROM user WHERE id = ?').get(registered.user.id),
    ).toMatchObject({ username: 'mixedcaseuser' })
    await expect(
      auth.api.signUpEmail({
        body: { ...body, email: 'duplicate@example.com', username: 'MIXEDCASEUSER' },
      }),
    ).rejects.toThrow()
    await expect(
      auth.api.signUpEmail({
        body: {
          ...{
            ...body,
            email: 'mismatch@example.com',
            username: 'Different',
            displayUsername: 'Impersonated',
          },
        },
      }),
    ).rejects.toThrow()
    const account = sqlite
      .prepare('SELECT * FROM account WHERE userId = ?')
      .get(registered.user.id)
    expect(account).toMatchObject({
      accountId: registered.user.id,
      providerId: 'credential',
      issuer: null,
    })
    expect(account?.password).not.toBe(body.password)
    // Email delivery is mocked; mark this fixture verified before exercising password verification.
    sqlite
      .prepare('UPDATE user SET emailVerified = 1 WHERE id = ?')
      .run(registered.user.id)
    const signedIn = await auth.api.signInEmail({ body, asResponse: true })
    expect(signedIn.status).toBe(200)
    const headers = new Headers({
      cookie: signedIn.headers
        .getSetCookie()
        .map(value => value.split(';')[0])
        .join('; '),
    })
    await auth.api.updateUser({ headers, body: { username: 'MiXeDcAsEuSeR' } })
    expect(
      sqlite
        .prepare('SELECT username, displayUsername FROM user WHERE id = ?')
        .get(registered.user.id),
    ).toMatchObject({ username: 'mixedcaseuser', displayUsername: 'MiXeDcAsEuSeR' })
    const current = await auth.api.getSession({ headers })
    expect(current?.user.id).toBe(registered.user.id)
    expect(sqlite.prepare('SELECT userId FROM session').all()).toEqual([
      expect.objectContaining({ userId: registered.user.id }),
    ])
  })

  it('unlinks only the selected local account and rejects another user’s row', async () => {
    sqlite.exec(migration)
    const auth = createAuth()
    const context = await auth.$context
    const owner = await runWithEndpointContext({ context: context as never }, () =>
      context.internalAdapter.createUser(
        {
          name: 'Owner',
          username: 'owner',
          email: 'owner@example.com',
          emailVerified: true,
        },
        { method: 'email-password' },
      ),
    )
    const other = await runWithEndpointContext({ context: context as never }, () =>
      context.internalAdapter.createUser(
        {
          name: 'Other',
          username: 'other',
          email: 'other@example.com',
          emailVerified: true,
        },
        { method: 'email-password' },
      ),
    )
    const first = await context.internalAdapter.createAccount({
      userId: owner.id,
      providerId: 'google',
      accountId: 'shared-external-id',
    })
    const second = await context.internalAdapter.createAccount({
      userId: owner.id,
      providerId: 'facebook',
      accountId: 'shared-external-id',
    })
    const foreign = await context.internalAdapter.createAccount({
      userId: other.id,
      providerId: 'google',
      accountId: 'foreign-id',
    })
    const password = 'integration-password-123'
    const credential = await context.internalAdapter.createAccount({
      userId: owner.id,
      providerId: 'credential',
      accountId: owner.id,
      password: await context.password.hash(password),
    })
    // Obtain a real signed session through the public sign-in API.
    const signedIn = await auth.api.signInEmail({
      body: { email: owner.email, password },
      asResponse: true,
    })
    expect(signedIn.status).toBe(200)
    const headers = new Headers({
      cookie: signedIn.headers
        .getSetCookie()
        .map(value => value.split(';')[0])
        .join('; '),
    })
    await expect(
      auth.api.unlinkAccount({ headers, body: toLinkedAccountSelector(foreign) }),
    ).rejects.toThrow()
    await expect(
      auth.api.unlinkAccount({ headers, body: { accountId: first.accountId } }),
    ).rejects.toThrow()
    // With no external provider configured, the local selector must still resolve
    // the account before reaching provider lookup (rather than ACCOUNT_NOT_FOUND).
    await expect(
      auth.api.accountInfo({ headers, query: toLinkedAccountSelector(first) }),
    ).rejects.toMatchObject({ body: { code: 'PROVIDER_NOT_CONFIGURED' } })
    await auth.api.unlinkAccount({ headers, body: toLinkedAccountSelector(first) })
    expect(
      sqlite
        .prepare('SELECT id FROM account WHERE userId = ? ORDER BY id')
        .all(owner.id)
        .map(row => row.id),
    ).toEqual([second.id, credential.id].sort())
    expect(
      sqlite.prepare('SELECT id FROM account WHERE id = ?').get(foreign.id),
    ).toBeTruthy()
  })
})
