// @vitest-environment node
// NODE
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
// TESTS
import { expect, it } from 'vitest'
// DOMAIN
import { areaAddress, commonLevel, parseVenueLevel } from '#lib/locations/venueLevel.js'
import {
  emptyFeatureAddress,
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
    db.exec(
      `INSERT INTO locationOccupancy(id,relationshipId,previousRevisionId,establishmentLocationId,containerLocationId,occupancyState) VALUES ('end','lease','lease','venue','building','former'),('next','next',NULL,'replacement','building','current'),('move','move',NULL,'venue','elsewhere','current')`,
    )
    expect(placed.all()).toHaveLength(0)
    expect(db.prepare('SELECT * FROM featureVenueArea').all()).toHaveLength(2)
    expect(() => link.run('party', 'venue', both)).toThrow()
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
