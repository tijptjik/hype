// @vitest-environment node
// NODE
import { readFileSync } from 'node:fs'
// TESTS
import { it, expect } from 'vitest'
import { sql } from 'drizzle-orm'
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'
// SERVICES
import { prepareFeaturePeople } from '#lib/db/services/featurePeople.js'
import { executeRevisionBatch } from '#lib/db/services/revisionBatch.js'
import { publicationSqlite } from './fixtures/publicationSqlite'
// TYPES
import type { Database } from '#lib/types.js'

it('rolls back feature edits and earlier People roles on a stale or private assignment and accepts global profiles', async () => {
  const connection = publicationSqlite({}, 100)
  const { sqlite } = connection
  const db = connection.db as unknown as Database
  try {
    sqlite.exec(`CREATE TABLE project(id TEXT PRIMARY KEY);
 CREATE TABLE layer(id TEXT PRIMARY KEY,projectId TEXT);
 CREATE TABLE feature(id TEXT PRIMARY KEY,projectId TEXT,layerId TEXT,isArchived INTEGER,token INTEGER);
 CREATE TABLE event(id TEXT,parentId TEXT,projectId TEXT,status TEXT);
 CREATE TABLE eventFeature(eventId TEXT,featureId TEXT);
 CREATE TABLE eventSchedule(programmeId TEXT,content TEXT);
 INSERT INTO project VALUES('p'),('other');
 INSERT INTO layer VALUES('l','p');
 INSERT INTO feature VALUES('f','p','l',0,0);`)
    sqlite.exec(readFileSync('migrations/0300_people.sql', 'utf8'))
    sqlite.exec(readFileSync('migrations/0329_people_fields.sql', 'utf8'))
    sqlite.exec(`INSERT INTO person VALUES('a','p',1,'{}','test'),('b','other',1,'{}','test');
 INSERT INTO peopleField VALUES('p','author','Author',1,'test'),('p','reader','Reader',0,'test');
 INSERT INTO layerPeopleField VALUES('p','l','author','test'),('p','l','reader','test');`)
    const record = sqliteTable('feature', { id: text(), token: integer() })
    const save = (personId: string, version: number) =>
      executeRevisionBatch(db, sql`1`, [
        db.update(record).set({ token: 1 }),
        ...prepareFeaturePeople(db, 'f', 'p', 'test', [
          { edition: 'layer-l', role: 'author', version: 0, members: [] },
          {
            edition: 'layer-l',
            role: 'reader',
            version,
            members: [{ personId, overrides: { published: false, socials: {} } }],
          },
        ]),
      ])
    expect(await save('b', 0)).toBeNull()
    expect(await save('a', 1)).toBeNull()
    expect(sqlite.prepare('SELECT token FROM feature').get()).toMatchObject({
      token: 0,
    })
    expect(sqlite.prepare('SELECT * FROM peopleLineup').all()).toHaveLength(0)
    sqlite.exec(`UPDATE person SET profile='{"published":true}',version=2 WHERE id='b'`)
    expect(await save('b', 0)).not.toBeNull()
    expect(sqlite.prepare('SELECT token FROM feature').get()).toMatchObject({
      token: 1,
    })
    expect(sqlite.prepare('SELECT * FROM peopleLineup').all()).toHaveLength(2)
  } finally {
    sqlite.close()
  }
})
