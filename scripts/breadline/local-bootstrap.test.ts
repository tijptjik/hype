// NODE
import { resolve } from 'node:path'
import { readdirSync, readFileSync } from 'node:fs'
// TESTS
import { describe, expect, it } from 'bun:test'
import { Database } from 'bun:sqlite'
// PIPELINE
import { bootstrapLocalDatabase, seedLocalApplication } from './lib/local-bootstrap'

describe('clean local source and migration bootstrap', () => {
  it('builds an empty local database and records only applied migrations in the ledger', () => {
    const db = new Database(':memory:')
    try {
      const receipt = bootstrapLocalDatabase(db, resolve('.'))
      seedLocalApplication(db)
      const migrationNames = readdirSync(resolve('migrations'))
        .filter(name => name.endsWith('.sql'))
        .sort()
      expect(receipt.deferred.map(migration => migration.name)).toContain(
        '0028_seed_breadline_layers.sql',
      )
      expect(receipt.deferred.map(migration => migration.name)).toContain(
        '0270_unison_building_exterior.sql',
      )
      expect(receipt.deferred.map(migration => migration.name)).toContain(
        '0296_publish_eln_2027.sql',
      )
      expect(receipt.migrations.map(migration => migration.name)).toContain(
        '0281_field_research_location_geometry.sql',
      )
      const appliedNames = migrationNames.filter(
        name => !receipt.deferred.some(m => m.name === name),
      )
      expect(receipt.migrations.map(migration => migration.name)).toEqual(appliedNames)
      expect(db.query('SELECT name FROM d1_migrations ORDER BY id').all()).toEqual(
        appliedNames.map(name => ({ name })),
      )
      expect(db.query('SELECT count(*) AS n FROM d1_migrations').get()).toEqual({
        n: receipt.migrations.length,
      })
      expect(db.query('SELECT count(*) AS n FROM user').get()).toEqual({ n: 2 })
      expect(db.query('SELECT count(*) AS n FROM account').get()).toEqual({ n: 0 })
      expect(
        db.query("SELECT component FROM property WHERE id='gPropPhNum01'").get(),
      ).toEqual({
        component: 'PhoneField',
      })
      expect(
        db
          .query(
            "SELECT count(*) AS n FROM mapStyles WHERE code IN ('breadline-light','breadline-dark','midnight')",
          )
          .get(),
      ).toEqual({ n: 3 })
      expect(
        db.query("SELECT code FROM project WHERE id='breadlinePrj'").get(),
      ).toEqual({ code: 'breadline' })
      expect(db.query('PRAGMA foreign_key_check').all()).toEqual([])
      expect(db.query('PRAGMA integrity_check').get()).toEqual({
        integrity_check: 'ok',
      })
      expect(() => bootstrapLocalDatabase(db, resolve('.'))).toThrow('empty disposable')
    } finally {
      db.close()
    }
  }, 30000)
  it('repairs public and private capture geometry from their accepted revisions', () => {
    const db = new Database(':memory:')
    try {
      bootstrapLocalDatabase(db, resolve('.'))
      const migration = readFileSync(
        'migrations/0281_field_research_location_geometry.sql',
        'utf8',
      )
      const empty = { type: 'GeometryCollection', geometries: [] }
      const point = { type: 'Point', coordinates: [114, 22] }
      db.exec(`INSERT INTO layer(id,projectId,organisationId,isPublished) VALUES ('layer','breadlinePrj','hkfoodworks1',1);
        INSERT INTO fieldResearchSession(id,name,organisationId,projectId,createdBy,createdAt,updatedAt)
          SELECT 'session','Test','hkfoodworks1','breadlinePrj',id,'now','now' FROM user LIMIT 1;
        INSERT INTO location(id,kind,class,state,ownerOrganisationId) VALUES('building','built','building','manual','hkfoodworks1');
        INSERT INTO revisionChangeSet(id,actorId,origin,createdAt) VALUES('seed','test','system','now');`)
      db.query(`INSERT INTO locationRevisionContent(id,locationId,version,origin,contentHash,rawSource,facts)
        VALUES('lr','building',1,'local','hash','{}',?)`).run(
        JSON.stringify({
          schemaVersion: 1,
          kind: 'building',
          details: {},
          i18n: {},
          common: { location: { geometry: point } },
        }),
      )
      for (const id of ['public', 'private']) {
        const published = id === 'public'
        db.query(`INSERT INTO feature(id,organisationId,projectId,layerId,geometry,isPublished)
          VALUES (?,'hkfoodworks1','breadlinePrj','layer',?,?)`).run(
          id,
          JSON.stringify(empty),
          Number(published),
        )
        db.query(
          `INSERT INTO featureRevision(id,featureId,changeSetId,content) VALUES (?,?,'seed',?)`,
        ).run(id, id, JSON.stringify({ placement: { geometry: empty } }))
        db.query(
          'INSERT INTO featureRevisionHead(featureId,publishedRevisionId) VALUES (?,?)',
        ).run(id, published ? id : null)
        if (!published)
          db.query(
            'INSERT INTO featurePrivateCapture(featureId,revisionId,generation) VALUES (?,?,0)',
          ).run(id, id)
        db.query(
          "INSERT INTO fieldResearchRecord(id,sessionId,featureId,locationId) VALUES (?,'session',?,'building')",
        ).run(id, id)
      }
      // Replaying the repair must retain both predecessor links and the private publication state.
      for (let run = 0; run < 2; run++) db.transaction(() => db.exec(migration))()
      expect(
        db
          .query(`SELECT f.id,f.isPublished,h.publishedRevisionId,h.generation,f.geometry
        FROM feature f JOIN featureRevisionHead h ON h.featureId=f.id WHERE f.id IN ('public','private') ORDER BY f.id`)
          .values(),
      ).toEqual([
        ['private', 0, null, 0, JSON.stringify(point)],
        ['public', 1, '0281:public', 1, JSON.stringify(point)],
      ])
      expect(
        db
          .query(`SELECT previousRevisionId,json_extract(content,'$.placement.geometry') FROM featureRevision
        WHERE changeSetId='0281-field-research-location-geometry' ORDER BY featureId`)
          .values(),
      ).toEqual([
        ['private', JSON.stringify(point)],
        ['public', JSON.stringify(point)],
      ])
      expect(
        db
          .query(
            "SELECT revisionId FROM featurePrivateCapture WHERE featureId='private' ORDER BY sequence DESC LIMIT 1",
          )
          .values(),
      ).toEqual([['0281:private']])
      expect(
        db
          .query(
            "SELECT revisionId FROM featureRevisionPublication WHERE changeSetId='0281-field-research-location-geometry'",
          )
          .values(),
      ).toEqual([['0281:public']])
      expect(db.query('PRAGMA foreign_key_check').all()).toEqual([])
    } finally {
      db.close()
    }
  }, 30000)
})
