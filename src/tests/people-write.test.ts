// @vitest-environment node
// NODE
import { readFileSync } from 'node:fs'
// TESTS
import { expect, it, vi } from 'vitest'
import { publicationSqlite } from './fixtures/publicationSqlite'
// SERVICES
import { writeSharedProfile } from '#lib/api/services/sharedProfile.js'
import { profile } from '#lib/people/model.js'

// No upload or translation submission is involved in these authorization checks.
vi.mock('#lib/db/services/appearancePortrait.js', () => ({
  preparePersonImages: async () => [],
}))
vi.mock('#lib/api/services/appearanceReview.js', () => ({ reviewText: async () => {} }))

it('enforces current custody on global saves and preserves private data and history', async () => {
  const { sqlite, db } = publicationSqlite({})
  try {
    sqlite.exec(`CREATE TABLE project(id TEXT PRIMARY KEY,organisationId TEXT,isArchived INTEGER);
      CREATE TABLE organisation(id TEXT PRIMARY KEY,settings TEXT);
      CREATE TABLE feature(id TEXT PRIMARY KEY,projectId TEXT);
      CREATE TABLE image(id TEXT PRIMARY KEY,isArchived INTEGER);
      CREATE TABLE imageRevision(id TEXT PRIMARY KEY,imageId TEXT);
      CREATE TABLE personImagePublication(projectId TEXT,personId TEXT,imageRevisionId TEXT);
      CREATE TABLE personCustody(personId TEXT PRIMARY KEY,organisationId TEXT);
      INSERT INTO project VALUES('origin','home',0),('guest','away',0);
      INSERT INTO organisation VALUES('home','{}'),('away','{}');`)
    sqlite.exec(readFileSync('migrations/0300_people.sql', 'utf8'))
    const migration = readFileSync('migrations/0330_global_people.sql', 'utf8')
    sqlite.exec(migration.slice(migration.indexOf('CREATE VIEW personPolicy')))
    const source = profile.parse({
      name: { en: 'Before' },
      bio: {},
      portrait: 'private',
      email: 'hidden@example.org',
      images: ['private'],
      socials: {},
      published: true,
    })
    sqlite
      .prepare("INSERT INTO person VALUES('id','origin',1,?,'seed')")
      .run(JSON.stringify(source))
    sqlite.exec("INSERT INTO personCustody VALUES('id','home')")
    const actor = { platform: false, manages: true, custodians: new Set(['away']) }
    const scope = {
      actor,
      projects: [{ id: 'guest', organisationId: 'away' }],
      db: {
        prepare: (query: string) => ({
          bind: (...args: string[]) => ({
            first: async () => sqlite.prepare(query).get(...args),
          }),
        }),
      },
    }
    const ctx = { db, event: { locals: {} }, userId: 'editor' }
    const save = (version: number) =>
      writeSharedProfile(ctx as never, scope as never, {
        id: 'id',
        projectId: 'guest',
        version,
        profile: {
          ...source,
          name: { en: 'After' },
          portrait: '',
          email: '',
          images: [],
        },
      })
    await expect(save(1)).resolves.toBe('id')
    await expect(save(1)).rejects.toMatchObject({ status: 409 })
    sqlite.exec(
      `UPDATE organisation SET settings='{"permitPeopleEdit":false}' WHERE id='home'`,
    )
    await expect(save(2)).rejects.toMatchObject({ status: 403 })
    actor.custodians.add('home')
    await expect(save(2)).resolves.toBe('id')
    expect(
      sqlite
        .prepare(`SELECT projectId,actorId,version,
      json_extract(profile,'$.email') email,json_extract(profile,'$.portrait') portrait,
      json_extract(profile,'$.images[0]') attachment FROM person`)
        .get(),
    ).toMatchObject({
      projectId: 'origin',
      actorId: 'editor',
      version: 3,
      email: source.email,
      portrait: 'private',
      attachment: 'private',
    })
    expect(sqlite.prepare('SELECT * FROM personHistory').all()).toHaveLength(3)
  } finally {
    sqlite.close()
  }
})
