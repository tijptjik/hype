// @vitest-environment node
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import {
  listRecorderLocations,
  listRecorderRecords,
  listRecorderSessions,
} from '#lib/db/services/recorderSessions.js'
import { resolveRecorderPlacement } from '#lib/db/services/recorderPlacement.js'
import { recorderIdentifierTags } from '#lib/fieldResearch/recorderIdentifier.js'
import { mapHash } from '#lib/indoor/releases.js'
import type { FacadePin, InteriorPin } from '#lib/fieldResearch/recorder.js'
import { publicationSqlite } from './fixtures/publicationSqlite'
import type { Database, UserRoleDisco } from '#lib/types.js'

async function resolveRecorderPoint(
  ...args: Parameters<typeof resolveRecorderPlacement>
) {
  return (await resolveRecorderPlacement(...args)).point
}

const stores: ReturnType<typeof publicationSqlite>[] = []
afterEach(() => {
  for (const store of stores.splice(0)) store.sqlite.close()
})

function fixture() {
  const store = publicationSqlite({}, 100)
  stores.push(store)
  const { sqlite } = store
  sqlite.exec(`CREATE TABLE organisation(id TEXT PRIMARY KEY,hubId TEXT);
    CREATE TABLE project(id TEXT PRIMARY KEY,organisationId TEXT);
    CREATE TABLE fieldResearchSession(id TEXT PRIMARY KEY,name TEXT,organisationId TEXT,projectId TEXT,updatedAt TEXT,status TEXT,isArchived INTEGER);
    INSERT INTO organisation VALUES('o','h'),('other','other-hub');
    INSERT INTO project VALUES('p','o'),('sibling','o'),('foreign','other');
    INSERT INTO fieldResearchSession VALUES ('a','內部名稱','o','p','2025','uploading',0),
      ('b','Second','o','p','2026','organising',0),('c','Sibling','o','sibling','2024','completed',0),
      ('x','Foreign','other','foreign','2026','uploading',0),('archived','Archived','o','p','2027','uploading',1);`)
  sqlite.exec(readFileSync('migrations/0265_field_research_record.sql', 'utf8'))
  sqlite.exec(`CREATE TABLE layer(id TEXT,projectId TEXT,organisationId TEXT,isArchived INTEGER,historicalSourceLayerId TEXT);
    CREATE TABLE layerI18n(layerId TEXT,name TEXT,locale TEXT);
    CREATE TABLE fieldResearchSessionLayer(sessionId TEXT,layerId TEXT);
    ALTER TABLE fieldResearchSession ADD COLUMN layerId TEXT;
    ALTER TABLE fieldResearchSession ADD COLUMN configuration TEXT;
    ALTER TABLE fieldResearchSession ADD COLUMN code TEXT;
    CREATE TABLE feature(id TEXT PRIMARY KEY);
    CREATE TABLE featureI18n(featureId TEXT,locale TEXT,title TEXT);`)
  sqlite.exec(readFileSync('migrations/0266_field_research_features.sql', 'utf8'))
  sqlite.exec(
    readFileSync('migrations/0267_field_research_record_placement.sql', 'utf8'),
  )
  sqlite.exec(readFileSync('migrations/0276_field_research_record_archive.sql', 'utf8'))
  sqlite.exec(readFileSync('migrations/0277_field_research_capture_title.sql', 'utf8'))
  const actor = (role: object) => ({
    db: store.db as unknown as Database,
    user: { id: 'reader' },
    userRoles: [role] as UserRoleDisco[],
  })
  const maintainer = actor({ type: 'project', role: 'maintainer', projectId: 'p' })
  return { sqlite, actor, maintainer }
}

function locationFixture() {
  const { sqlite, maintainer } = fixture()
  sqlite.exec(`CREATE TABLE location(id TEXT PRIMARY KEY,matchingType TEXT,state TEXT,ownerOrganisationId TEXT,redirectTargetId TEXT);
      CREATE TABLE fieldResearchSessionLocation(sessionId TEXT,locationId TEXT);
      CREATE TABLE locationExteriorModel(locationId TEXT,assetId TEXT,sourceModelId TEXT);
      INSERT INTO locationExteriorModel VALUES('building:tower','asset','assembly');
      CREATE TABLE premisesMap(id TEXT PRIMARY KEY,name TEXT,publishedHash TEXT);
      CREATE TABLE premisesMapUnit(locationId TEXT,mapId TEXT,unitId TEXT);
      CREATE TABLE locationPremisesMap(locationId TEXT,mapId TEXT);
      INSERT INTO premisesMap VALUES('plan','Tower','published'),('draft','Draft',NULL);
      INSERT INTO premisesMapUnit VALUES('lift','plan','unit-one'),('solo','draft','draft-unit');
      INSERT INTO locationPremisesMap VALUES('building:tower','plan');
      CREATE TABLE locationMembershipHead(childLocationId TEXT,parentLocationId TEXT,scopeOrganisationId TEXT,relationshipId TEXT,assertionState TEXT,membershipState TEXT,effectiveFrom TEXT,effectiveTo TEXT);
      CREATE TABLE locationRevision(id TEXT,locationId TEXT,version INTEGER,origin TEXT,facts TEXT,rawSource TEXT);
      CREATE VIEW locationRevisionContent AS SELECT * FROM locationRevision;
      CREATE VIEW locationCanonical AS SELECT id aliasId,id locationId FROM location;
      CREATE TABLE locationAddressHead(locationId TEXT,relationshipId TEXT,scopeOrganisationId TEXT,priority INTEGER,assertionState TEXT,addressState TEXT,effectiveFrom TEXT,effectiveTo TEXT,addressRevisionId TEXT);
      CREATE TABLE addressRevision(id TEXT,components TEXT);
      INSERT INTO addressRevision VALUES('linked-address','{"i18n":{"en":{"formattedAddress":"12 Station Road"},"zh-hant":{"streetName":"車站道","formattedAddress":"車站道12號"},"zh-hans":{"streetName":"车站道","formattedAddress":"车站道12号"}}}');
      INSERT INTO locationAddressHead VALUES('building:tower','addr',NULL,1,'asserted','current',NULL,NULL,'linked-address');
      CREATE TABLE locationRevisionI18n(revisionId TEXT,locale TEXT,name TEXT);
      CREATE TABLE organisationLocationHead(locationId TEXT,organisationId TEXT,overrides TEXT);
      INSERT INTO location VALUES ('lift','building_part','linked',NULL,NULL),('old','building_part','redirect',NULL,'lift'),
        ('floor','building_part','linked',NULL,NULL),('building:tower','building','linked',NULL,NULL),('mall','premises','linked',NULL,NULL),
        ('other','building','manual','other',NULL),('solo','building_part','manual','o',NULL);
      INSERT INTO fieldResearchSessionLocation VALUES ('a','old'),('a','solo'),('a','other');
      INSERT INTO locationMembershipHead VALUES ('old','floor',NULL,'1','asserted','current',NULL,NULL),('floor','building:tower',NULL,'2','asserted','current',NULL,NULL),
        ('building:tower','mall',NULL,'3','asserted','current',NULL,NULL),('old','other',NULL,'4','asserted','current',NULL,NULL),
        ('solo','building:tower',NULL,'5','asserted','current',NULL,NULL),('solo','building:tower','o','5','suppressed','current',NULL,NULL);
      INSERT INTO locationRevision SELECT id,id,1,'saanseoi','{}','{}' FROM location;
      UPDATE locationRevision SET rawSource='{"record":{"rawSource":{"properties":{"unit_category":"elevator"}}}}' WHERE id='lift';
      INSERT INTO locationRevisionI18n VALUES ('lift','en','Lift 1'),('building:tower','en','East Tower'),('mall','zh-hant','商場');
    `)
  sqlite.exec(readFileSync('migrations/0279_location_plan_calibration.sql', 'utf8'))
  return { sqlite, maintainer }
}

describe('Android shared field sessions', () => {
  it('shares calibration with linked units and fences replaced models and plans', async () => {
    const { sqlite, maintainer } = locationFixture()
    const calibration = { rotation: 123, registration: null, heightMetres: 24 }
    sqlite
      .prepare('INSERT INTO locationPlanCalibration VALUES(?,?,?,?,?,?,?,?)')
      .run(
        'building:tower',
        'plan',
        'published',
        'asset',
        1,
        JSON.stringify(calibration),
        'reviewer',
        '2026-11-27',
      )
    let rows = await listRecorderLocations(maintainer, 'a')
    expect(rows.find(row => row.id === 'lift')?.maps[0].calibration).toEqual(
      calibration,
    )
    expect(rows.find(row => row.id === 'lift')?.building?.maps[0].calibration).toEqual(
      calibration,
    )
    sqlite.exec("UPDATE locationExteriorModel SET assetId='replacement'")
    rows = await listRecorderLocations(maintainer, 'a')
    expect(rows.find(row => row.id === 'lift')?.maps[0].calibration).toBeNull()
    sqlite.exec(
      "UPDATE locationExteriorModel SET assetId='asset'; UPDATE premisesMap SET publishedHash='replacement'",
    )
    rows = await listRecorderLocations(maintainer, 'a')
    expect(rows.find(row => row.id === 'lift')?.maps[0].calibration).toBeNull()
  })

  it('returns the current profile image of the owning project', async () => {
    const { sqlite, maintainer } = fixture()
    sqlite.exec(`ALTER TABLE project ADD COLUMN imageId TEXT;
      CREATE TABLE image(id TEXT,isArchived INTEGER);
      CREATE TABLE resourceLogoImageHead(imageId TEXT,imageRevisionId TEXT);
      CREATE TABLE organisationRevisionLogo(id TEXT);
      CREATE TABLE projectRevisionLogo(id TEXT);
      CREATE TABLE hubRevisionLogo(id TEXT);
      INSERT INTO image VALUES('logo',0),('other-logo',0);
      INSERT INTO resourceLogoImageHead VALUES('logo','own-revision'),('other-logo','other-revision');
      UPDATE project SET imageId='logo' WHERE id='p';
      UPDATE project SET imageId='other-logo' WHERE id='sibling';`)
    expect(
      (await listRecorderSessions(maintainer)).map(row => row.projectImageRevision),
    ).toEqual(['own-revision', 'own-revision'])
    sqlite.exec("UPDATE image SET isArchived=1 WHERE id='logo'")
    expect(
      (await listRecorderSessions(maintainer)).every(
        row => row.projectImageRevision === null,
      ),
    ).toBe(true)
  })

  it('includes current descriptions and modification times for record search and sorting', async () => {
    const { sqlite, maintainer } = fixture()
    sqlite.exec(`CREATE TABLE location(id TEXT PRIMARY KEY);
      ALTER TABLE feature ADD COLUMN currentRevisionId TEXT;
      ALTER TABLE feature ADD COLUMN layerId TEXT;
      ALTER TABLE feature ADD COLUMN modifiedAt TEXT;
      ALTER TABLE featureI18n ADD COLUMN description TEXT;
      ALTER TABLE fieldResearchSessionLayer ADD COLUMN overrides TEXT;
      ALTER TABLE project ADD COLUMN isArchived INTEGER DEFAULT 0;
      ALTER TABLE organisation ADD COLUMN isArchived INTEGER DEFAULT 0;
      ALTER TABLE feature ADD COLUMN projectId TEXT DEFAULT 'p';
      ALTER TABLE feature ADD COLUMN organisationId TEXT DEFAULT 'o';
      ALTER TABLE feature ADD COLUMN isPublished INTEGER DEFAULT 0;
      ALTER TABLE feature ADD COLUMN isArchived INTEGER DEFAULT 0;
      ALTER TABLE feature ADD COLUMN revisionVersion INTEGER DEFAULT 3;
      CREATE TABLE featureRevision(id TEXT,featureId TEXT,content TEXT,previousRevisionId TEXT);
      CREATE TABLE featureIdentityOperationMember(operationId TEXT,featureId TEXT,role TEXT);
      INSERT INTO layer VALUES('layer','p','o',0,NULL);
      INSERT INTO fieldResearchSessionLayer(sessionId,layerId) VALUES('a','layer');
      INSERT INTO featureRevision VALUES('revision','capture-feature','{}',NULL);
      CREATE TABLE featureRevisionImage(featureRevisionId TEXT,imageId TEXT,imageRevisionId TEXT,intent TEXT,position INTEGER);
      CREATE TABLE image(id TEXT,isArchived INTEGER);
      INSERT INTO image VALUES('cover',0),('other',0),('hidden',1);
      INSERT INTO featureRevisionImage VALUES('revision','other','second','gallery',0),('revision','cover','first','canonical',1),('revision','hidden','excluded','gallery',2);
      INSERT INTO feature(id,currentRevisionId,layerId,modifiedAt) VALUES('capture-feature','revision','layer','2026-11-26T10:00:00Z');
      INSERT INTO featureI18n VALUES('capture-feature','en','Entrance','Broken shutter');
      INSERT INTO fieldResearchRecord(id,sessionId,featureId,captureTitle) VALUES('capture','a','capture-feature','Capture 1');`)
    const rows = await listRecorderRecords(maintainer, 'a')
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      id: 'capture',
      title: 'Entrance',
      photoRevisions: ['first', 'second'],
      thumbnailRevision: 'first',
      description: 'Broken shutter',
      updatedAt: '2026-11-26T10:00:00Z',
      actionRevision: { revisionId: 'revision', version: 3 },
    })
    sqlite.exec(
      `UPDATE featureRevision SET content='{"placement":{"location":{"associationVersion":"recorder:captured"}}}'`,
    )
    expect((await listRecorderRecords(maintainer, 'a'))[0].actionRevision).toEqual({
      revisionId: 'revision',
      version: 3,
    })
    for (const change of [
      'UPDATE feature SET isPublished=1',
      "UPDATE featureRevision SET content=json_object('placement',json_object('location',json_object('id','linked')))",
      "INSERT INTO featureIdentityOperationMember VALUES('retirement','capture-feature','input')",
      "UPDATE fieldResearchSession SET status='completed'",
      'UPDATE layer SET isArchived=1',
      'UPDATE project SET isArchived=1',
    ]) {
      sqlite.exec('SAVEPOINT read_only')
      sqlite.exec(change)
      expect((await listRecorderRecords(maintainer, 'a'))[0].actionRevision).toBeNull()
      sqlite.exec('ROLLBACK TO read_only; RELEASE read_only')
    }
  })

  it('renders saved and newly abbreviated titles as the same record tags', () => {
    const template =
      '{{session.code}}-{{ cases(properties.site, "east", "e", "north", "n") }}-{{000}}'
    for (const title of ['kc-017-East-004', 'kc-017-e-004'])
      expect(recorderIdentifierTags(title, 'kc-017', template)).toEqual(['E', '#004'])
    expect(
      recorderIdentifierTags('kc-017-007', 'kc-017', '{{session.code}}-{{000}}'),
    ).toEqual(['#007'])
    expect(recorderIdentifierTags('Freeform', 'kc-017', template)).toEqual([])
  })
  it('orders internal names by activity and applies project, organisation and hub scope', async () => {
    const { actor, maintainer } = fixture()
    expect((await listRecorderSessions(maintainer)).map(s => s.name)).toEqual([
      'Second',
      '內部名稱',
    ])
    for (const role of [
      { type: 'organisation', role: 'owner', organisationId: 'o' },
      { type: 'hub', role: 'admin', hubId: 'h', hub: { code: 'h' } },
    ])
      expect((await listRecorderSessions(actor(role))).map(s => s.id)).toEqual([
        'b',
        'a',
        'c',
      ])
    for (const role of ['member', 'translator']) {
      const sessions = await listRecorderSessions(
        actor({ type: 'project', role, projectId: 'p' }),
      )
      expect(sessions.map(s => s.id)).toEqual(['b', 'a'])
      expect(sessions.every(s => !s.canContribute)).toBe(true)
    }
    expect((await listRecorderSessions(maintainer)).every(s => s.canContribute)).toBe(
      true,
    )
    await expect(listRecorderRecords(maintainer, 'x')).rejects.toMatchObject({
      status: 403,
    })
    await expect(listRecorderLocations(maintainer, 'archived')).rejects.toMatchObject({
      status: 403,
    })
  })
  it('returns only assigned results with typed icons and current, unambiguous accessible ancestors', async () => {
    const { sqlite, maintainer } = locationFixture()
    const rows = await listRecorderLocations(maintainer, 'a')
    expect(rows.map(r => r.id).sort()).toEqual(['lift', 'solo'])
    expect(rows.find(r => r.id === 'lift')).toMatchObject({
      address: '12 Station Road',
      addressSortKey: 'Station Road 12',
      localizedAddresses: {
        'zh-hant': { address: '車站道12號', streetName: '車站道' },
        'zh-hans': { address: '车站道12号', streetName: '车站道' },
      },
      maps: [{ id: 'plan', unitId: 'unit-one', hash: 'published' }],
      building: {
        id: 'building:tower',
        name: 'East Tower',
        address: '12 Station Road',
        addressSortKey: 'Station Road 12',
        exteriorUrl: '/api/location-exterior/building%3Atower/asset/assembly.gltf',
        maps: [{ id: 'plan', unitId: null }],
      },
      premises: { id: 'mall', name: '商場' },
      iconPath: expect.any(String),
    })
    expect(rows.find(r => r.id === 'solo')).toMatchObject({
      building: null,
      premises: null,
      iconPath: null,
      maps: [],
    })
    sqlite.exec(`DELETE FROM locationRevisionI18n WHERE revisionId='building:tower';
      UPDATE locationRevision SET facts='{"location":{"address":{"fallbackDisplay":{"en":"2 Station Road"},"rawSource":{}}}}' WHERE id='building:tower';`)
    expect(
      (await listRecorderLocations(maintainer, 'a')).find(r => r.id === 'lift')
        ?.building,
    ).toMatchObject({
      id: 'building:tower',
      name: 'Unnamed Building',
      address: '2 Station Road',
      addressSortKey: 'Station Road 2',
    })
    sqlite.exec(
      "INSERT INTO location VALUES ('second','building','linked',NULL,NULL); INSERT INTO locationMembershipHead VALUES ('lift','second',NULL,'6','asserted','current',NULL,NULL);",
    )
    expect(
      (await listRecorderLocations(maintainer, 'a')).find(r => r.id === 'lift')
        ?.building,
    ).toBeNull()
  })
  it('verifies local coordinates against their saved surface and preserves legacy GPS', async () => {
    const { sqlite, maintainer } = locationFixture()
    const exterior = (
      pin: FacadePin | { realm: 'exterior'; point: [number, number] },
      locationId = 'building:tower',
    ) =>
      resolveRecorderPoint(maintainer, 'a', {
        spatialRealm: 'exterior',
        locationId,
        pin,
      })
    const facade: FacadePin = {
      realm: 'exterior',
      surface: 'facade',
      assetId: 'asset',
      geometryId: 'asset',
      facadeId: 'view-1',
      direction: 'North',
      percent: [15, 68],
      blend: 0,
      alignmentRevision: 0,
    }
    sqlite.exec(
      `UPDATE locationRevision SET facts='{"location":{"geometry":{"type":"Point","coordinates":[114.1,22.3]}}}' WHERE id='building:tower'`,
    )
    expect(
      await resolveRecorderPoint(maintainer, 'a', {
        spatialRealm: 'interior',
        locationId: 'building:tower',
        pin: null,
      }),
    ).toEqual([114.1, 22.3])
    expect(await exterior(facade)).toEqual([114.1, 22.3])
    expect(await exterior({ realm: 'exterior', point: [114, 22] })).toEqual([114, 22])
    await expect(exterior({ ...facade, assetId: 'wrong' })).rejects.toMatchObject({
      status: 409,
    })
    sqlite.exec(readFileSync('migrations/0269_location_exterior_alignment.sql', 'utf8'))
    sqlite.exec(
      `INSERT INTO locationExteriorAlignment VALUES ('building:tower','asset','asset',1,'{"lines":[{"id":"ground"}]}','reader','2026')`,
    )
    expect(
      await exterior({ ...facade, alignmentRevision: 1, floorId: 'ground' }),
    ).toEqual([114.1, 22.3])
    await expect(
      exterior({ ...facade, alignmentRevision: 1, floorId: 'missing' }),
    ).rejects.toMatchObject({ status: 409 })

    // The selected building and a part inheriting its model use the same raw alignment owner.
    const placed = { ...facade, alignmentRevision: 1, floorId: 'ground' }
    expect(await exterior(placed, 'lift')).toBeNull()
    sqlite.exec(
      "INSERT INTO fieldResearchSessionLocation VALUES ('a','building:tower')",
    )
    expect(await exterior(placed)).toEqual([114.1, 22.3])

    const outer = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
      [0, 0],
    ]
    const hole = [
      [4, 4],
      [6, 4],
      [6, 6],
      [4, 6],
      [4, 4],
    ]
    const layer = (properties?: object, rings = [outer]) => ({
      type: 'FeatureCollection',
      features: properties
        ? [
            {
              type: 'Feature',
              properties,
              geometry: { type: 'Polygon', coordinates: rings },
            },
          ]
        : [],
    })
    const bundle = JSON.stringify({
      schemaVersion: 1,
      documents: [],
      data: {
        retrievedAt: '2026',
        coordinateSpace: 'image-pixels',
        connections: [],
        venue_polygon: layer({}),
        level_polygon: layer({ level_id: 'g' }),
        unit_polygon: layer(
          { level_id: 'g', unit_id: 'unit-one', canonical_location_id: 'lift' },
          [outer, hole],
        ),
        opening_line: layer(),
        amenity_point: layer(),
        occupant_point: layer(),
      },
    })
    const hash = await mapHash(bundle)
    sqlite.prepare("UPDATE premisesMap SET publishedHash=? WHERE id='plan'").run(hash)
    // The building can inherit this session's published drawing from its assigned lift.
    sqlite.exec('DELETE FROM locationPremisesMap')
    const bucket = {
      get: async () => ({ text: async () => bundle }),
    } as unknown as NonNullable<Parameters<typeof resolveRecorderPoint>[3]>
    const pin: InteriorPin = {
      realm: 'interior',
      mapId: 'plan',
      hash,
      floorId: 'g',
      unitId: 'unit-one',
      point: [2, 7],
      percent: [20, 30],
    }
    const interior = (pin: InteriorPin, locationId = 'lift') =>
      resolveRecorderPoint(
        maintainer,
        'a',
        { spatialRealm: 'interior', locationId, pin },
        bucket,
      )
    const resolved = await resolveRecorderPlacement(
      maintainer,
      'a',
      { spatialRealm: 'interior', locationId: 'building:tower', pin },
      bucket,
    )
    expect(resolved.placement?.pin).toMatchObject({
      unitId: 'unit-one',
      unitLocationId: 'lift',
    })
    await expect(interior({ ...pin, unitLocationId: 'wrong' })).rejects.toMatchObject({
      status: 400,
    })
    expect(await interior(pin)).toBeNull()
    expect(await interior(pin, 'building:tower')).toEqual([114.1, 22.3])
    await expect(
      interior({ ...pin, point: [5, 5], percent: [50, 50] }),
    ).rejects.toMatchObject({ status: 400 })
    await expect(interior({ ...pin, percent: [20, 70] })).rejects.toMatchObject({
      status: 400,
    })
    await expect(interior({ ...pin, hash: 'wrong' })).rejects.toMatchObject({
      status: 409,
    })
  })
})
