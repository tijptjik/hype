// @vitest-environment node
import { readFileSync } from 'node:fs'
import { sql } from 'drizzle-orm'
import { expect, it } from 'vitest'
import {
  appendBuildingPlacement,
  effectivePlacementHead,
} from '#lib/db/services/buildingPlacement.js'
import type { BuildingPlacement } from '#lib/locations/buildingPlacement.js'
import type { Database } from '#lib/types.js'
import { publicationSqlite } from './fixtures/publicationSqlite'

it('saves scoped per-floor and slice revisions and fences membership, releases and competing edits', async () => {
  const { sqlite, db } = publicationSqlite({}, 100)
  try {
    sqlite.exec(`
      CREATE TABLE location(id TEXT PRIMARY KEY, redirectTargetId TEXT);
      CREATE TABLE locationCanonical(aliasId TEXT, locationId TEXT);
      CREATE TABLE locationExteriorModel(locationId TEXT, assetId TEXT);
      CREATE TABLE locationMembership(id TEXT, provenance TEXT);
      CREATE TABLE locationMembershipHead(parentLocationId TEXT, childLocationId TEXT, relationshipId TEXT, scopeOrganisationId TEXT, assertionState TEXT, membershipState TEXT, effectiveFrom TEXT, effectiveTo TEXT, provenance TEXT);
      CREATE TABLE locationRevision(id TEXT,version INTEGER,rawSource TEXT);
      CREATE TABLE locationRevisionI18n(revisionId TEXT,locale TEXT,name TEXT);
      INSERT INTO location VALUES('parent',NULL),('tower',NULL);
      INSERT INTO locationExteriorModel VALUES('parent','asset');
      INSERT INTO locationMembership VALUES('membership','{"parentRevisionId":"rev","childRevisionId":"child"}');
      INSERT INTO locationMembershipHead VALUES('parent','tower','membership','org','asserted','current',NULL,NULL,'{}');
      INSERT INTO locationRevision VALUES('rev',1,'{"member":{"source":{"id":"source","release":"release"}}}');
    `)
    sqlite.exec(readFileSync('migrations/0280_location_building_placement.sql', 'utf8'))
    const floor: BuildingPlacement = {
      kind: 'floor',
      levelId: 'one',
      mapId: 'map',
      hash: 'a'.repeat(64),
      coverage: { whole: false, members: ['tower'] },
      calibration: { rotation: 90, heightMetres: null, registration: null },
      elevation: 12,
      storeyHeight: 3.4,
      boundaries: null,
    }
    const input = {
      locationId: 'parent',
      organisationId: 'org',
      assetId: 'asset',
      expectedRevision: 0,
      placement: floor,
    }
    const save = (
      args: Parameters<typeof appendBuildingPlacement>[2],
      fence = sql`1`,
    ) => appendBuildingPlacement(db as unknown as Database, 'editor', args, fence)
    expect(await save(input)).toEqual({ revision: 1 })
    expect(await save(input)).toBeUndefined()
    expect(await save({ ...input, organisationId: 'other' })).toBeUndefined()
    expect(
      await save({ ...input, assetId: 'old', expectedRevision: 1 }),
    ).toBeUndefined()
    expect(await save({ ...input, expectedRevision: 1 }, sql`0`)).toBeUndefined()
    expect(
      await save({
        ...input,
        placement: { ...floor, levelId: 'two', elevation: 15.4 },
      }),
    ).toEqual({ revision: 1 })
    expect(
      await save({
        ...input,
        placement: {
          kind: 'slice',
          sheet: 'sheet',
          modelId: 'B1',
          coverage: floor.coverage,
        },
      }),
    ).toEqual({ revision: 1 })
    const shared = {
      ...input,
      organisationId: null,
      placement: {
        ...floor,
        levelId: 'shared',
        coverage: { whole: true, members: [] },
      },
    }
    expect(await save(shared)).toEqual({ revision: 1 })
    expect(await save({ ...shared, organisationId: 'org' })).toBeUndefined()
    expect(
      await save({ ...shared, organisationId: 'org', inheritedRevision: 1 }),
    ).toEqual({ revision: 1 })
    const effective = await db.all(
      sql`SELECT p.scope FROM locationBuildingPlacement p WHERE p.placement->>'$.levelId'='shared' AND ${effectivePlacementHead('org')}`,
    )
    expect(effective).toEqual([{ scope: 'org' }])
    sqlite.exec("UPDATE locationMembershipHead SET assertionState='withdrawn'")
    expect(await save({ ...input, expectedRevision: 1 })).toBeUndefined()
    expect(
      await save({
        ...input,
        expectedRevision: 1,
        placement: { ...floor, coverage: { whole: true, members: [] } },
      }),
    ).toEqual({ revision: 2 })
    expect(
      sqlite.prepare('SELECT count(*) n FROM locationBuildingPlacement').get()?.n,
    ).toBe(6)
  } finally {
    sqlite.close()
  }
})
