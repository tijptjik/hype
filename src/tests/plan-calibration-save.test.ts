// @vitest-environment node
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { publicationSqlite } from './fixtures/publicationSqlite'
import { appendPlanCalibration } from '#lib/db/services/planCalibration.js'
import type { Database } from '#lib/types.js'

it('appends history and atomically rejects stale versions and replaced sources', async () => {
  const store = publicationSqlite({}, 100)
  try {
    store.sqlite.exec(`CREATE TABLE location(id TEXT PRIMARY KEY); INSERT INTO location VALUES('building');
      CREATE TABLE premisesMap(id TEXT PRIMARY KEY,publishedHash TEXT); INSERT INTO premisesMap VALUES('map','hash');
      CREATE TABLE locationPremisesMap(locationId TEXT,mapId TEXT); INSERT INTO locationPremisesMap VALUES('building','map');
      CREATE TABLE locationExteriorModel(locationId TEXT,assetId TEXT); INSERT INTO locationExteriorModel VALUES('building','asset');`)
    store.sqlite.exec(
      readFileSync('migrations/0279_location_plan_calibration.sql', 'utf8'),
    )
    const db = store.db as unknown as Database
    const input = {
      locationId: 'building',
      mapId: 'map',
      hash: 'hash',
      assetId: 'asset',
      expectedRevision: 0,
      calibration: { rotation: 90, registration: null, heightMetres: null },
    }
    expect(await appendPlanCalibration(db, 'admin', input)).toEqual({ revision: 1 })
    expect(await appendPlanCalibration(db, 'admin', input)).toBeUndefined()
    expect(
      await appendPlanCalibration(db, 'admin', { ...input, expectedRevision: 1 }),
    ).toEqual({ revision: 2 })
    store.sqlite.exec("UPDATE locationExteriorModel SET assetId='new'")
    expect(
      await appendPlanCalibration(db, 'admin', { ...input, expectedRevision: 2 }),
    ).toBeUndefined()
    store.sqlite.exec(
      "UPDATE locationExteriorModel SET assetId='asset'; UPDATE premisesMap SET publishedHash='new'",
    )
    expect(
      await appendPlanCalibration(db, 'admin', { ...input, expectedRevision: 2 }),
    ).toBeUndefined()
    expect(
      store.sqlite
        .prepare(
          'SELECT revision,actorId FROM locationPlanCalibration ORDER BY revision',
        )
        .all(),
    ).toEqual([
      { revision: 1, actorId: 'admin' },
      { revision: 2, actorId: 'admin' },
    ])
  } finally {
    store.sqlite.close()
  }
})
