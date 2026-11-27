// @vitest-environment node
// NODE
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
// TESTS
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createAuthDatabase } from './fixtures/authDatabase.js'
// INVITATIONS
import client from '#lib/db/index.js'
import { claimInvitationsOnSignIn } from '#lib/invitations/claim.server.js'
import { deliverInvitation } from '#lib/invitations/service.server.js'
import { actions, load } from '../routes/invite/[id]/+page.server'
// TYPES
import type { GuardedBaseContext } from '#lib/api/guarded.types.js'

let db: DatabaseSync
const email = 'invited@example.test'
const origin = 'https://hype.example'
const send = vi.fn(async (_mail: { text: string; html: string }) => ({
  messageId: 'test-receipt',
}))
const params = {
  target: { scope: 'project' as const, id: 'p' },
  email,
  role: 'maintainer',
  capabilities: ['viewAnalytics'],
}

/** Build an isolated production-shaped invitation context with captured mail. */
function context(): GuardedBaseContext {
  return {
    user: {
      id: 'sender',
      name: 'Sarah',
      email: 'sarah@example.test',
      emailVerified: true,
    },
    userRoles: [{ type: 'hub', role: 'admin', hub: { code: 'core' } }],
    event: {
      url: new URL(origin),
      locals: {
        hub: {},
        platform: {
          env: {
            DB: createAuthDatabase(db),
            EMAIL: { send },
            AUTH_EMAIL_FROM: 'accounts@example.test',
            PUBLIC_ORIGIN: origin,
          },
        },
      },
    },
  } as unknown as GuardedBaseContext
}

beforeEach(() => {
  send.mockClear()
  db = new DatabaseSync(':memory:')
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE user(id TEXT PRIMARY KEY,email TEXT,emailVerified INTEGER,isAnonymous INTEGER DEFAULT 0,isArchived INTEGER DEFAULT 0,username TEXT,displayUsername TEXT,name TEXT);
    CREATE TABLE project(id TEXT PRIMARY KEY,code TEXT,organisationId TEXT,isArchived INTEGER DEFAULT 0,capabilities TEXT,modifiedAt TEXT);
    CREATE TABLE projectI18n(projectId TEXT,locale TEXT,name TEXT);
    CREATE TABLE organisation(id TEXT PRIMARY KEY,code TEXT,hubId TEXT,isArchived INTEGER DEFAULT 0,modifiedAt TEXT);
    CREATE TABLE organisationI18n(organisationId TEXT,locale TEXT,name TEXT);
    CREATE TABLE hub(id TEXT PRIMARY KEY,code TEXT,isArchived INTEGER DEFAULT 0,modifiedAt TEXT);
    CREATE TABLE hubRole(hubId TEXT,userId TEXT,role TEXT, PRIMARY KEY(hubId,userId));
    CREATE TABLE projectRole(projectId TEXT,userId TEXT,role TEXT,capabilities TEXT, PRIMARY KEY(projectId,userId));
    CREATE TABLE organisationRole(organisationId TEXT,userId TEXT,role TEXT,grant TEXT,viewAnalytics INTEGER, PRIMARY KEY(organisationId,userId));
    INSERT INTO user(id,email,emailVerified) VALUES ('sender','sarah@example.test',1),('other','other@example.test',1);
    INSERT INTO project(id,organisationId,code,capabilities) VALUES ('p','o','test','{"viewAnalytics":true}');
    INSERT INTO projectI18n VALUES('p','en','Project <X>');
    INSERT INTO organisation(id,code) VALUES ('o','Organisation Y');`)
  db.exec(readFileSync('migrations/0248_staff_role_history.sql', 'utf8'))
  db.exec(readFileSync('migrations/0278_platform_invitation.sql', 'utf8'))
})
afterEach(() => db.close())

it('delivers branded contextual mail, preserves the token across auth and claims once with another account', async () => {
  const ctx = context()
  await deliverInvitation(params, ctx)
  expect(send).toHaveBeenCalledWith(
    expect.objectContaining({
      to: email,
      replyTo: 'sarah@example.test',
      from: { name: 'Sarah via HYPE', email: 'accounts@example.test' },
      subject: 'Sarah is inviting you to join Project <X> on HYPE',
      html: expect.stringContaining('Project &lt;X&gt;'),
    }),
  )
  const text = send.mock.calls[0][0].text
  const link = text.match(/View invitation: (\S+)/)?.[1]
  assert(link, 'Missing invitation URL in email')
  const url = new URL(link)
  let cookie: string | undefined
  const event = {
    params: { id: url.pathname.slice('/invite/'.length) },
    url,
    locals: { ...ctx.event.locals },
    cookies: {
      set: (_name: string, v: string) => {
        cookie = v
      },
      get: () => cookie,
    },
    setHeaders: vi.fn(),
    request: new Request(url, {
      method: 'POST',
      body: new URLSearchParams({ accountId: 'other' }),
    }),
  }
  const record = db.prepare('SELECT tokenHash,claimedBy FROM platformInvitation').get()
  assert(record)
  expect(record.tokenHash).not.toBe(url.searchParams.get('token'))
  await expect(load(event as never)).rejects.toMatchObject({
    status: 303,
    location: url.pathname,
  })
  url.search = ''
  expect(await load(event as never)).toMatchObject({
    target: 'Project <X>',
    account: null,
  })
  const claim = () =>
    actions.default({ ...event, request: event.request.clone() } as never)
  expect(await claim()).toMatchObject({ status: 409 })
  Object.assign(event.locals, {
    session: { id: 's' },
    user: { id: 'other', email: 'other@example.test' },
  })
  expect(db.prepare('SELECT * FROM projectRole').all()).toEqual([])
  await expect(claim()).rejects.toMatchObject({ status: 303 })
  expect(await claim()).toMatchObject({ status: 410 })
  expect(await load(event as never)).toMatchObject({ accepted: true })
  expect(
    db.prepare('SELECT userId,role,capabilities FROM projectRole').get(),
  ).toMatchObject({
    userId: 'other',
    role: 'maintainer',
    capabilities: '{"viewAnalytics":true}',
  })
  expect(
    db.prepare('SELECT grant FROM organisationRole WHERE userId=?').get('other')?.grant,
  ).toBe('{"project:p":"member"}')
  expect(db.prepare('SELECT actorId FROM staffRoleHistory').get()?.actorId).toBe(
    'sender',
  )
})

it('matches only a verified durable account on sign-in, retaining unrelated grants', async () => {
  await deliverInvitation(
    { ...params, target: { scope: 'organisation', id: 'o' }, role: 'member' },
    context(),
  )
  db.exec(`INSERT INTO user(id,email,emailVerified) VALUES ('match','INVITED@example.test',0);
    INSERT INTO organisationRole VALUES ('o','match','user','{"onboarding":"user"}',0);`)
  await claimInvitationsOnSignIn(client(createAuthDatabase(db)), 'match')
  expect(
    db.prepare('SELECT claimedBy FROM platformInvitation').get()?.claimedBy,
  ).toBeNull()
  db.exec("UPDATE user SET emailVerified=1,isAnonymous=1 WHERE id='match'")
  await claimInvitationsOnSignIn(client(createAuthDatabase(db)), 'match')
  expect(
    db.prepare('SELECT claimedBy FROM platformInvitation').get()?.claimedBy,
  ).toBeNull()
  db.exec("UPDATE user SET isAnonymous=0 WHERE id='match'")
  await claimInvitationsOnSignIn(client(createAuthDatabase(db)), 'match')
  expect(
    db.prepare('SELECT grant,viewAnalytics FROM organisationRole').get(),
  ).toMatchObject({
    grant: '{"onboarding":"user","manual":"member"}',
    viewAnalytics: 1,
  })
  expect(db.prepare('SELECT claimedBy FROM platformInvitation').get()?.claimedBy).toBe(
    'match',
  )
})

it('does not activate a rejected send and can retry without duplicate delivery', async () => {
  send.mockRejectedValueOnce(new Error('provider unavailable'))
  await expect(deliverInvitation(params, context())).rejects.toMatchObject({
    status: 502,
  })
  expect(db.prepare('SELECT * FROM platformInvitation').all()).toEqual([])
  await deliverInvitation(params, context())
  await expect(deliverInvitation(params, context())).rejects.toMatchObject({
    status: 409,
  })
  expect(send).toHaveBeenCalledTimes(2)
})

it('rejects unauthorized roles, unavailable capabilities and existing accounts before delivery', async () => {
  await expect(
    deliverInvitation(params, { ...context(), userRoles: [] }),
  ).rejects.toMatchObject({ status: 403 })
  await expect(
    deliverInvitation({ ...params, capabilities: ['manageBakeries'] }, context()),
  ).rejects.toMatchObject({ status: 403 })
  await expect(
    deliverInvitation({ ...params, email: 'other@example.test' }, context()),
  ).rejects.toMatchObject({ status: 409 })
  expect(send).not.toHaveBeenCalled()
})

it('keeps expired and withdrawn invitations from granting access', async () => {
  await deliverInvitation(params, context())
  db.exec(
    "UPDATE platformInvitation SET expiresAt=unixepoch()-1; INSERT INTO user(id,email,emailVerified) VALUES ('match','invited@example.test',1)",
  )
  await claimInvitationsOnSignIn(client(createAuthDatabase(db)), 'match')
  expect(
    db.prepare('SELECT claimedBy FROM platformInvitation').get()?.claimedBy,
  ).toBeNull()
  db.exec('DELETE FROM platformInvitation')
  await claimInvitationsOnSignIn(client(createAuthDatabase(db)), 'match')
  expect(db.prepare('SELECT * FROM projectRole').all()).toEqual([])
})
