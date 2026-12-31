// @vitest-environment node
// NODE
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
// TESTS
import { expect, it } from 'vitest'
// DOMAIN
import {
  featureLevels,
  setFeatureLevels,
  resetAddressComponent,
} from '#lib/addresses/addressExpressions.js'
import {
  areaAddress,
  commonLevel,
  parseVenueLevel,
  VenueLevelEdits,
} from '#lib/locations/venueLevel.js'
import {
  emptyFeatureAddress,
  FeatureAddressSchema,
  getAddressDisplay,
} from '#lib/addresses/featureAddress.js'
import { locationTaxonomy } from '#lib/locations/taxonomy.js'
import { canOperateIn } from '#lib/features/locationPolicy.js'
import { VenueAreaInput } from '#lib/db/services/venueArea.js'

it('keeps an Area operational without granting independent occupancy', () => {
  expect(locationTaxonomy('area')).toEqual({ kind: 'operational', class: 'area' })
  expect(canOperateIn('area', 'building')).toBe(false)
  const form = {
    venueId: 'venue',
    organisationId: null,
    names: { en: 'Social Gallery' },
    description: '',
    geometry: null,
    occupancyId: null,
    existing: null,
  }
  expect(VenueAreaInput.safeParse(form).success).toBe(true)
  const mapped = { ...form, partId: 'part', partVersion: 1 }
  expect(VenueAreaInput.safeParse(mapped).success).toBe(false)
  expect(VenueAreaInput.safeParse({ ...mapped, occupancyId: 'lease' }).success).toBe(
    true,
  )
  expect(
    VenueAreaInput.safeParse({
      ...mapped,
      occupancyId: 'lease',
      geometry: { type: 'Point', coordinates: [114, 22] },
    }).success,
  ).toBe(false)
  expect(VenueAreaInput.safeParse({ ...form, names: { en: ' ' } }).success).toBe(false)
  expect(
    VenueAreaInput.safeParse({
      ...form,
      geometry: { type: 'Point', coordinates: [114, 22] },
    }).success,
  ).toBe(false)
})

it('keeps both Area targets after tenancy ends without carrying placement to another operator or site', () => {
  const db = new DatabaseSync(':memory:')
  try {
    const migration = readFileSync('migrations/0327_venue_areas.sql', 'utf8')
    db.exec(`CREATE TABLE location(id TEXT PRIMARY KEY, class TEXT,kind TEXT,state TEXT,ownerOrganisationId TEXT,matchingType TEXT GENERATED ALWAYS AS (class));
 CREATE TABLE locationMembership(id TEXT,relationshipId TEXT,parentLocationId TEXT,childLocationId TEXT,scopeOrganisationId TEXT,assertionState TEXT DEFAULT 'asserted',membershipState TEXT DEFAULT 'current',effectiveFrom TEXT,effectiveTo TEXT);
 CREATE VIEW locationMembershipHead AS SELECT * FROM locationMembership;
 CREATE TABLE locationOccupancy(id TEXT,relationshipId TEXT,previousRevisionId TEXT,establishmentLocationId TEXT,containerLocationId TEXT,occupancyState TEXT,scopeOrganisationId TEXT,assertionState TEXT DEFAULT 'asserted',effectiveFrom TEXT,effectiveTo TEXT);
 CREATE VIEW locationOccupancyHead AS SELECT * FROM locationOccupancy o WHERE NOT EXISTS (SELECT 1 FROM locationOccupancy n WHERE n.previousRevisionId=o.id);
 CREATE TABLE locationRevision(id TEXT,locationId TEXT,version INTEGER,rawSource TEXT,facts TEXT);
 CREATE VIEW locationRevisionContent AS SELECT * FROM locationRevision;
 CREATE VIEW reviewedPhysicalBuilding AS SELECT id locationId FROM location WHERE 0;
 CREATE TABLE feature(id TEXT,projectId TEXT);
 CREATE TABLE project(id TEXT,organisationId TEXT);
 CREATE TABLE featureLocation(featureId TEXT,locationId TEXT,acceptancePolicy TEXT);
 INSERT INTO project VALUES('p','org'),('other','outside');
 INSERT INTO feature VALUES('party','p'),('foreign','other');
 INSERT INTO location(id,class,state,ownerOrganisationId) VALUES('venue','establishment','linked',NULL),('replacement','establishment','linked',NULL),('building','building','linked',NULL),('hall','area','manual','org'),('gallery','area','manual','org');
 INSERT INTO locationOccupancy(id,relationshipId,establishmentLocationId,containerLocationId,occupancyState) VALUES ('lease','lease','venue','building','current');
 ${migration.slice(migration.indexOf('CREATE TRIGGER locationMembership_kinds'))}`)
    db.exec(readFileSync('migrations/0334_mapped_venue_parts.sql', 'utf8'))
    const membership = db.prepare(
      'INSERT INTO locationMembership(id,relationshipId,parentLocationId,childLocationId,scopeOrganisationId) VALUES (?,?,?,?,?)',
    )
    expect(() => membership.run('m', 'm', 'building', 'hall', 'org')).toThrow()
    expect(() => membership.run('m', 'm', 'venue', 'hall', 'outside')).toThrow()
    for (const id of ['hall', 'gallery']) {
      membership.run(id, id, 'venue', id, 'org')
      db.prepare(
        'INSERT INTO locationRevision VALUES (?,?,1,?,\'{"kind":"area"}\')',
      ).run(
        id,
        id,
        JSON.stringify({ kind: 'venue-area', venueId: 'venue', occupancyId: 'lease' }),
      )
    }
    expect(() => membership.run('new', 'new', 'replacement', 'hall', 'org')).toThrow()
    const link = db.prepare('INSERT INTO featureLocation VALUES(?,?,?)')
    const both = JSON.stringify({ areaIds: ['hall', 'gallery'] })
    expect(() => link.run('party', 'replacement', both)).toThrow()
    expect(() => link.run('foreign', 'venue', both)).toThrow()
    expect(() =>
      link.run('party', 'venue', JSON.stringify({ areaIds: ['hall', 'hall'] })),
    ).toThrow()
    link.run('party', 'venue', both)
    const placed = db.prepare('SELECT areaId FROM venueArea WHERE placed')
    expect(placed.all()).toHaveLength(2)
    db.exec(`INSERT INTO location(id,class,state) VALUES ('room','building_part','linked'),('elsewhere','building','linked'),('next-room','building_part','linked');
    INSERT INTO locationRevision VALUES('r1','room',1,'{}','{}'),('r2','next-room',1,'{}','{}');`)
    membership.run('room', 'room', 'building', 'room', null)
    membership.run('next-room', 'next-room', 'elsewhere', 'next-room', null)
    const map = (
      partId: string,
      partVersion: number,
      occupancyId = 'lease',
      previousPartId?: string,
    ) =>
      db
        .prepare(
          `INSERT INTO locationRevision VALUES('mapping','hall',?,?,'{"kind":"area"}')`,
        )
        .run(
          occupancyId === 'lease' ? 2 : 3,
          JSON.stringify({
            kind: 'venue-area',
            venueId: 'venue',
            partId,
            partVersion,
            occupancyId,
            previousPartId,
          }),
        )
    expect(() => map('room', 2)).toThrow()
    expect(() => map('next-room', 1)).toThrow()
    map('room', 1)
    db.exec(
      `INSERT INTO locationOccupancy(id,relationshipId,previousRevisionId,establishmentLocationId,containerLocationId,occupancyState) VALUES ('end','lease','lease','venue','building','former'),('next','next',NULL,'replacement','building','current'),('move','move',NULL,'venue','elsewhere','current')`,
    )
    expect(placed.all()).toHaveLength(0)
    expect(db.prepare('SELECT * FROM featureVenueArea').all()).toHaveLength(2)
    expect(() => link.run('party', 'venue', both)).toThrow()
    expect(() => map('next-room', 1, 'move', 'wrong')).toThrow()
    map('next-room', 1, 'move', 'room')
    expect(placed.all()).toEqual([{ areaId: 'hall' }])
  } finally {
    db.close()
  }
})

it('projects only a unanimous Area level and leaves venue evidence intact', () => {
  const parent = emptyFeatureAddress({ en: 'G/F, 33 Wyndham St' })
  const targets = ['G/F', 'G/F', '27/F', ''].map((text, index) => ({
    id: String(index),
    names: {},
    level: parseVenueLevel(text),
  }))
  expect(targets[2].level).toEqual({ floorType: 'F', floorRef: '27' })
  expect(targets[3].level).toBeNull()
  for (const [ids, level] of [
    [['0', '1'], 'G/F'],
    [['2'], '27/F'],
    [['0', '2'], ''],
    [['0', '3'], ''],
    [['2', 'missing'], ''],
  ] as const) {
    const address = areaAddress(parent, commonLevel(targets, [...ids]))
    expect(getAddressDisplay(address, 'en')).toBe(
      [level, '33 Wyndham St'].filter(Boolean).join(', '),
    )
  }
  expect(parent.source.fallbackDisplay.en).toBe('G/F, 33 Wyndham St')
})

it('stores versioned venue levels separately from Area placement', () => {
  const db = new DatabaseSync(':memory:')
  try {
    db.exec(
      "CREATE TABLE location(id TEXT PRIMARY KEY,class TEXT,state TEXT,ownerOrganisationId TEXT); CREATE TABLE organisation(id TEXT PRIMARY KEY); CREATE TABLE user(id TEXT PRIMARY KEY); INSERT INTO user VALUES('author'); INSERT INTO location VALUES('venue','establishment','linked',NULL),('area','area','unresolved',NULL);",
    )
    db.exec(readFileSync('migrations/0328_venue_levels.sql', 'utf8'))
    const insert = db.prepare(
      "INSERT INTO venueLevelRevision(venueId,version,levels,actorId) VALUES(?,?,?,'author')",
    )
    const levels = JSON.stringify(['G/F', '27/F'].map(parseVenueLevel))
    insert.run('venue', 1, levels)
    expect(() => insert.run('venue', 1, '[]')).toThrow()
    expect(() => insert.run('area', 1, levels)).toThrow()
    insert.run('venue', 2, '[]')
    expect(
      db.prepare('select levels from venueLevelRevision order by version').all(),
    ).toEqual([{ levels }, { levels: '[]' }])
  } finally {
    db.close()
  }
})

it('keeps named floors, ranges and ordered lists distinct through validation and localization', () => {
  const levels = VenueLevelEdits.parse([
    { floorType: 'F', floorRef: '３５，GF, ２７ — ２９，31,33' },
  ])
  expect(levels.map(level => level.floorRef)).toEqual([
    '',
    '27',
    '28',
    '29',
    '31',
    '33',
    '35',
  ])
  const address = emptyFeatureAddress({
    en: '33 Wyndham St',
    'zh-hant': '雲咸街33號',
    'zh-hans': '云咸街33号',
  })
  expect(getAddressDisplay(address, 'en', [], 'establishment', null, levels)).toBe(
    'G/F, 27-29/F, 31/F, 33/F & 35/F, 33 Wyndham St',
  )
  expect(getAddressDisplay(address, 'zhHant', [], 'establishment', null, levels)).toBe(
    '雲咸街33號地下、27至29樓、31樓、33樓及35樓',
  )
  expect(getAddressDisplay(address, 'zhHans', [], 'establishment', null, levels)).toBe(
    '云咸街33号地下、27至29楼、31楼、33楼及35楼',
  )
  address.overrides.en = { formattedAddress: 'Custom' }
  expect(getAddressDisplay(address, 'en', [], 'establishment', null, levels)).toBe(
    'Custom',
  )
  for (const floorRef of [
    '5-3',
    '2,,5',
    '3-',
    '3,3',
    '1-5,5',
    '1-2-3',
    '27, GF, G',
    '1-101',
    '999999999999999999-9999999999999999999',
  ]) {
    expect(VenueLevelEdits.safeParse([{ floorType: 'F', floorRef }]).success).toBe(
      false,
    )
  }
  expect(
    VenueLevelEdits.safeParse([...levels, { floorType: 'F', floorRef: '31' }]).success,
  ).toBe(false)
})

it('expands mixed floor input and sorts named types before numeric references', () => {
  const levels = VenueLevelEdits.parse([
    { floorType: 'F', floorRef: '40-50, GF, 13, LG, UG, M, B, C, P, R, 2' },
    { floorType: 'X', floorRef: 'Custom' },
  ])
  expect(levels.slice(0, 7).map(level => level.floorType)).toEqual([
    'B',
    'C',
    'G',
    'LG',
    'UG',
    'M',
    'P',
  ])
  expect(levels.slice(7, -2).map(level => level.floorRef)).toEqual([
    '2',
    '13',
    ...Array.from({ length: 11 }, (_, i) => String(i + 40)),
  ])
  expect(levels.slice(-2).map(level => level.floorType)).toEqual(['R', 'X'])
})

it('round trips Feature levels and restores the inherited floor on reset', () => {
  const source = emptyFeatureAddress({ en: 'Main Street' })
  source.source.authored = {
    scope: 'unit',
    i18n: {},
    unit: {
      floorType: 'G',
      floorRef: '',
      unitType: 'U',
      unitRef: '',
      unitPortion: null,
    },
    unitI18n: {},
  }
  const edited = setFeatureLevels(source, [
    { floorType: 'F', floorRef: 'GF, 13, 40-50' },
  ])
  const saved = FeatureAddressSchema.parse(JSON.parse(JSON.stringify(edited)))
  expect(featureLevels(saved)).toHaveLength(13)
  expect(featureLevels(saved)[12]).toEqual({ floorType: 'F', floorRef: '50' })
  expect(getAddressDisplay(saved, 'en')).toContain('G/F, 13/F & 40-50/F')
  expect(featureLevels(resetAddressComponent(saved, 'floorExpression'))).toEqual([
    { floorType: 'G', floorRef: '' },
  ])
  expect(
    FeatureAddressSchema.safeParse(
      setFeatureLevels(saved, [{ floorType: 'F', floorRef: '50-40' }]),
    ).success,
  ).toBe(false)
})

it.each([
  ['1,2', '1/F & 2/F'],
  ['1,2,3,4,27', '1-4/F & 27/F'],
  ['GF,1,2,3,4,27', 'G/F, 1-4/F & 27/F'],
  ['GF,1,2,4,5,6,9,10,11', 'G/F, 1/F, 2/F, 4-6/F & 9-11/F'],
  ['1,2,2A,3', '1/F, 2/F, 2A/F & 3/F'],
])('formats %s consistently on Features and Locations', (input, expected) => {
  const address = emptyFeatureAddress({ en: '33 Wyndham St' })
  const levels = VenueLevelEdits.parse([{ floorType: 'F', floorRef: input }])
  const feature = setFeatureLevels(address, levels)
  const display = expected + ', 33 Wyndham St'
  expect(getAddressDisplay(feature, 'en')).toBe(display)
  expect(getAddressDisplay(address, 'en', [], 'establishment', null, levels)).toBe(
    display,
  )
  expect(featureLevels(feature)).toEqual(levels)
  feature.overrides.en.formattedAddress = 'Exact label'
  expect(getAddressDisplay(feature, 'en')).toBe('Exact label')
})
