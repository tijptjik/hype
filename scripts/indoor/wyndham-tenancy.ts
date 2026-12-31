// BUN
import { Database } from 'bun:sqlite'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { realpathSync } from 'node:fs'
// TYPES
import type { LocationFacts } from '../../src/lib/locations/model'
// DOMAIN
import { areas, venueId, wyndhamData, registration } from '../../src/lib/indoor/wyndham'
import { serializeLocationFacts } from '../../src/lib/locations/factsSnapshot'

const path = realpathSync(process.argv[2])
assert(
  path.endsWith('.sqlite') &&
    (path.startsWith('/tmp/') ||
      (process.argv[3] === '--apply-local' &&
        path.startsWith('/home/io/code/hype/.wrangler/state/v3/d1/'))),
)
const db = new Database(path, { readwrite: true })
db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000')
const building = 'wyndham33Bld',
  lease = 'wyndhamLease'
const map = wyndhamData()
const actor = 'hype-local-agent-admin'
const provenance = JSON.stringify({ process: 'wyndham-indoor', source: map.source })
/** Append a local snapshot through the multilingual content view.
 * @param id Location. @param version Next revision. @param raw Provenance. @param facts Serialized snapshot.
 */
function append(id: string, version: number, raw: object, facts: string): void {
  const source = JSON.stringify(raw)
  db.run(
    "INSERT INTO locationRevisionContent VALUES(?,?,?,'local',NULL,NULL,NULL,NULL,?,?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now'))",
    [
      crypto.randomUUID(),
      id,
      version,
      createHash('sha256')
        .update(JSON.stringify([raw, facts]))
        .digest('hex'),
      source,
      facts,
    ],
  )
}
db.transaction(() => {
  const rows = db
    .query<
      {
        areaId: string
        version: number
        rawSource: string
        facts: string
        placed: number
      },
      [string]
    >('SELECT * FROM venueArea WHERE venueId=? AND organisationId IS NULL')
    .all(venueId)
  assert.equal(rows.length, 3)
  const existing = db
    .query('SELECT * FROM locationOccupancyHead WHERE establishmentLocationId=?')
    .all(venueId)
  if (existing.length) {
    assert.equal(existing.length, 1)
    assert(
      db
        .query(
          'SELECT 1 FROM locationOccupancyHead WHERE id=? AND containerLocationId=? AND scopeOrganisationId IS NULL',
        )
        .get(lease, building),
    )
    for (const a of areas) {
      const row = rows.find(r => r.areaId === a.location)!
      assert(
        row.placed && JSON.parse(row.rawSource).partId === 'part' + a.location.slice(4),
      )
    }
    console.log('Already linked')
    return
  }
  // Fail closed on another local physical candidate, including unnamed points in the footprint vicinity.
  assert(
    !db
      .query(`SELECT 1 FROM location l JOIN locationRevisionContent r ON r.locationId=l.id LEFT JOIN locationSharedHead s ON s.locationId=l.id
 WHERE l.class='building' AND l.state!='redirect' AND (lower(r.facts||coalesce(s.corrections,'')) LIKE '%wyndham%' OR lower(r.facts||coalesce(s.corrections,'')) LIKE '%lkf tower%' OR r.facts LIKE '%雲咸%' OR
 (json_extract(r.facts,'$.common.location.geometry.coordinates[0]') BETWEEN 114.15496 AND 114.15529 AND json_extract(r.facts,'$.common.location.geometry.coordinates[1]') BETWEEN 22.28024 AND 22.28063))`)
      .get(),
  )
  const street = db
    .query<{ value: string }, [string]>(
      "SELECT json_extract(corrections,'$.location.choice.value.address') value FROM locationSharedHead WHERE locationId=?",
    )
    .get(venueId)!
  const address = JSON.parse(street.value)
  assert.equal(address.authored.i18n.en.streetName, 'Wyndham Street')
  assert.equal(address.authored.i18n.en.buildingNumberExpression, '33')
  db.run(
    "INSERT INTO location(id,kind,class,state) VALUES(?,'built','building','unresolved')",
    [building],
  )
  append(
    building,
    1,
    { source: map.source, alias: 'LKF Tower' },
    serializeLocationFacts(
      {
        names: { en: '33 Wyndham Street (LKF Tower)' },
        brands: [],
        phoneNumber: [],
        location: {
          address,
          geometry: { type: 'Point', coordinates: registration.origin },
        },
        footprint: {
          mode: 'inline',
          geometry: map.venue_polygon.features[0].geometry as Extract<
            NonNullable<LocationFacts['footprint']>,
            { mode: 'inline' }
          >['geometry'],
        },
      },
      'building',
    ),
  )
  db.run(
    "INSERT INTO locationOccupancy(id,relationshipId,establishmentLocationId,containerLocationId,assertionState,occupancyState,actorId,evidence,provenance) VALUES(?,?,?,?,'asserted','current',?,'[]',?)",
    [lease, lease, venueId, building, actor, provenance],
  )
  for (const a of areas) {
    const row = rows.find(r => r.areaId === a.location)!
    const raw = JSON.parse(row.rawSource)
    assert(!raw.occupancyId && !raw.geometry && !raw.partId)
    const partId = 'part' + a.location.slice(4)
    const unit = map.unit_polygon.features.find(f => f.properties.unit_id === a.id)!
    const pin = map.amenity_point.features.find(f => f.properties.unit_id === a.id)!
    assert.equal(unit.properties.canonical_location_id, a.location)
    assert.equal(pin.properties.level_id, a.floor)
    assert.equal(a.floor === 'G' ? raw.level.floorType : raw.level.floorRef, a.floor)
    db.run(
      "INSERT INTO location(id,kind,class,state) VALUES(?,'built','building_part','unresolved')",
      [partId],
    )
    db.run(
      "INSERT INTO locationMembership(id,relationshipId,childLocationId,parentLocationId,assertionState,membershipState,actorId,evidence,provenance) VALUES(?,?,?,?,'asserted','current',?,'[]',?)",
      [partId, partId, partId, building, actor, provenance],
    )
    const room = {
      ...address,
      fallbackDisplay: {},
      authored: {
        scope: 'unknown',
        i18n: {},
        unitI18n: {},
        unit: { ...raw.level, unitType: 'X', unitRef: '', unitPortion: null },
      },
    }
    append(
      partId,
      1,
      {
        source: map.source,
        unit_id: a.id,
        level_id: a.floor,
        amenity_id: pin.properties.amenity_id,
      },
      serializeLocationFacts(
        {
          names: { en: a.name },
          brands: [],
          phoneNumber: [],
          location: {
            address: room,
            geometry: pin.geometry as LocationFacts['location']['geometry'],
          },
          footprint: {
            mode: 'inline',
            geometry: unit.geometry as Extract<
              NonNullable<LocationFacts['footprint']>,
              { mode: 'inline' }
            >['geometry'],
          },
        },
        'building_part',
      ),
    )
    append(
      a.location,
      row.version + 1,
      {
        ...raw,
        actorId: actor,
        level: null,
        partId,
        partVersion: 1,
        occupancyId: lease,
      },
      row.facts,
    )
    console.log(a.id, partId, pin.geometry)
  }
  assert.equal(
    db
      .query<{ n: number }, [string]>(
        'SELECT count(*) n FROM venueArea WHERE venueId=? AND placed',
      )
      .get(venueId)?.n,
    3,
  )
}).immediate()
db.close()
