// TESTS
import { Database } from 'bun:sqlite'
import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
// DOMAIN
import {
  eventContent,
  planDay,
  scheduleContent,
  localMinute,
  projectClock,
} from '../../src/lib/events/model'
import { availability, firstClaim, revisions } from '../../src/lib/db/services/event'
import { queryEventIndex } from '../../src/lib/db/services/eventIndex'
import type { EventIndexQuery } from '../../src/lib/events/indexQuery'
// TYPES
import type { D1Database } from '@cloudflare/workers-types'

function fixture() {
  const sqlite = new Database(':memory:')
  sqlite.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE revisionChangeSet(id TEXT PRIMARY KEY,actorId,origin,reason,createdAt);
 CREATE TABLE project(id TEXT PRIMARY KEY,isPublished,isArchived);
 CREATE TABLE layer(id TEXT PRIMARY KEY,projectId,isPublished,isArchived);
 CREATE TABLE feature(id TEXT PRIMARY KEY,projectId,layerId,isPublished,isArchived,isDraft);
 ALTER TABLE feature ADD COLUMN geometry TEXT;
 CREATE TABLE featureLocation(featureId,locationId);
 CREATE TABLE featureI18n(featureId,locale,title);
 CREATE TABLE location(id TEXT PRIMARY KEY);
 CREATE TABLE property(id TEXT PRIMARY KEY,projectId,dataType,min,max,audience);
 CREATE TABLE user(id TEXT PRIMARY KEY);
 INSERT INTO project VALUES('p',1,0),('q',1,0);
 INSERT INTO layer VALUES('l','p',1,0);
 INSERT INTO feature(id,projectId,layerId,isPublished,isArchived,isDraft) VALUES('a','p','l',1,0,0),('b','p','l',1,0,0),('x','q','l',1,0,0);
 INSERT INTO user VALUES('u'),('v');
 INSERT INTO property VALUES('t','p','text',NULL,NULL,'public'),('n','p','number',0,10,'public'),('b','p','boolean',NULL,NULL,'public');`)
  sqlite.exec(readFileSync('migrations/0285_project_events.sql', 'utf8'))
  sqlite.exec(`ALTER TABLE project ADD COLUMN organisationId;
 CREATE TABLE organisation(id,isPublished,isArchived);
 ALTER TABLE location ADD COLUMN state;
 ALTER TABLE location ADD COLUMN sourceAvailability;
 ALTER TABLE location ADD COLUMN redirectTargetId;
 ALTER TABLE location ADD COLUMN ownerOrganisationId;
 ALTER TABLE location ADD COLUMN ssId;
 CREATE TABLE locationRevision(id,locationId,version,origin,ssId,facts);
 CREATE TABLE locationRevisionI18n(revisionId,name,displayAddress,locale);
 CREATE TABLE locationDeletion(locationId);`)
  sqlite.exec(readFileSync('migrations/0286_index_events.sql', 'utf8'))
  sqlite.exec(
    'CREATE VIEW eventPlacement AS SELECT eventId, locationId FROM eventLocation',
  )
  for (const name of [
    '0291_index_ownership',
    '0292_event_time',
    '0293_schedule_programmes',
    '0294_free_registration',
    '0295_registration_integrity',
    '0298_event_purpose',
  ])
    sqlite.exec(readFileSync('migrations/' + name + '.sql', 'utf8'))
  const db = {
    prepare: (sql: string) => ({
      bind: (...args: string[]) => ({
        run: () =>
          /^(SELECT|WITH)/.test(sql)
            ? { results: sqlite.query(sql).all(...args) }
            : sqlite.query(sql).run(...args),
        first: (column: string) =>
          (sqlite.query(sql).get(...args) as Record<string, unknown>)[column],
        all: () => ({ results: sqlite.query(sql).all(...args) }),
      }),
    }),
    batch: sqlite.transaction((work: { run: () => unknown }[]) =>
      work.map(w => w.run()),
    ),
  } as unknown as D1Database
  function save(
    resourceId: string,
    content: object,
    previousRevisionId: string | null = null,
    kind: Parameters<typeof revisions>[4][number]['kind'] = 'event',
  ) {
    const { statements, ids } = revisions(db, 'p', 'u', 'test', [
      { resourceId, content, previousRevisionId, kind },
    ])
    void db.batch(statements)
    return ids[0]
  }
  return { db, sqlite, save }
}
const base = {
  ...eventContent.parse({
    type: 'event',
    status: 'published',
    featureIds: ['a'],
    translations: { en: { title: 'Reading' } },
    start: '2099-02-20T18:00',
    end: '2099-02-20T19:00',
  }),
  source: null,
}
test('multiple venues, programme containment, parallel and adjacent slots, immutable revisions', () => {
  const { sqlite, save } = fixture()
  const head = save('parent', {
    ...base,
    type: 'programme',
    featureIds: ['a', 'b'],
    exclusive: true,
  })
  const slot = { ...base, type: 'programmeSlot', parentId: 'parent', exclusive: true }
  const rev = save('one', slot)
  save('two', { ...slot, featureIds: ['b'] })
  expect(() => save('conflict', base)).toThrow('Exclusive')
  expect(() => save('outside', { ...slot, end: '2099-02-20T20:00' })).toThrow(
    'programme',
  )
  expect(() => save('cross', { ...base, featureIds: ['x'] })).toThrow('project')
  expect(() =>
    save('parent', { ...base, type: 'programme', start: '2099-02-20T18:10' }, head),
  ).toThrow('orphan')
  save('adjacent', { ...base, start: base.end, end: '2099-02-20T20:00' })
  save('one', { ...slot, status: 'cancelled' }, rev)
  save('replacement', base)
  expect(() => save('one', slot, rev)).toThrow()
  expect(() => sqlite.exec('DELETE FROM eventRevision')).toThrow('Immutable')
  expect(sqlite.query('SELECT count(*) n FROM revisionChangeSet').get()).toEqual({
    n: 6,
  })
})
test('override order and typed property projections', () => {
  const { save, sqlite } = fixture()
  for (const [scope, ownerId, exclusive] of [
    ['project', 'p', true],
    ['layer', 'l', false],
    ['feature', 'b', true],
  ]) {
    save(scope + ':' + ownerId, { scope, ownerId, exclusive }, null, 'policy')
  }
  save('one', {
    ...base,
    properties: {
      t: { dataType: 'text', value: 'A' },
      b: { dataType: 'boolean', value: false },
    },
  })
  save('two', base)
  save('three', { ...base, featureIds: ['b'] })
  expect(() => save('four', { ...base, featureIds: ['b'], exclusive: false })).toThrow(
    'Exclusive',
  )
  expect(() =>
    save('bad', { ...base, properties: { n: { dataType: 'number', value: 11 } } }),
  ).toThrow('Property')
  expect(
    sqlite.query('SELECT value FROM eventProperty ORDER BY propertyId').all(),
  ).toEqual([{ value: 'false' }, { value: '"A"' }])
})
test('claim, capacity, release, confirmation and reclaim', () => {
  const { save } = fixture()
  const eventRevisionId = save('e', { ...base, type: 'pickupWindow', capacity: 1 })
  const claim = {
    eventId: 'e',
    eventRevisionId,
    userId: 'u',
    claimed: true,
    rank: 0,
    hasAttended: null,
  }
  const a = save('e:u', claim, null, 'attendance')
  expect(() => save('e:v', { ...claim, userId: 'v' }, null, 'attendance')).toThrow(
    'full',
  )
  const released = save('e:u', { ...claim, claimed: false }, a, 'attendance')
  const b = save('e:v', { ...claim, userId: 'v' }, null, 'attendance')
  save('e:v', { ...claim, userId: 'v', hasAttended: true }, b, 'attendance')
  expect(() => save('e:u', claim, released, 'attendance')).toThrow('full')
})
const window = { key: 'night', from: '23:00', until: '01:00', untilDayOffset: 1 }
const schedule = scheduleContent.parse({
  purpose: 'pickupWindow',
  active: true,
  publish: true,
  featureIds: ['a'],
  translations: base.translations,
  rules: [{ kind: 'weekly', weekday: 6, windows: [window] }],
})
test('overnight, last Saturday, holiday precedence, exceptions and ambiguous ties', () => {
  const date = '2027-02-20'
  expect(planDay(schedule, date)[0].end).toBe('2027-02-21T01:00')
  const last = scheduleContent.parse({
    ...schedule,
    rules: [{ kind: 'nthWeekday', weekday: 6, nth: -1, windows: [window] }],
  })
  expect(planDay(last, date)).toHaveLength(0)
  expect(planDay(last, '2027-02-27')).toHaveLength(1)
  const holiday = scheduleContent.parse({
    ...schedule,
    holidays: [date],
    rules: [...schedule.rules, { kind: 'publicHoliday', windows: [] }],
  })
  expect(planDay(holiday, date)).toHaveLength(0)
  expect(
    planDay(
      { ...holiday, exceptions: { [date]: { windows: schedule.rules[0].windows } } },
      date,
    ),
  ).toHaveLength(1)
  expect(() =>
    planDay(
      {
        ...schedule,
        rules: [...schedule.rules, { ...schedule.rules[0], windows: [] }],
      },
      date,
    ),
  ).toThrow('Ambiguous')
})
const query = { projectId: 'p', date: '2099-02-21' }
test('reading any date is write-free, including overnight windows, until an atomic first claim', async () => {
  const { save, sqlite, db } = fixture()
  save('s', schedule, null, 'schedule')
  const [slot] = await availability(db, query, false)
  expect(slot.data.capacity).toBe(1)
  expect(await availability(db, query, false, '2099-02-22T00:30')).toEqual([slot])
  expect(await availability(db, query, false, '2099-02-22T01:00')).toEqual([])
  expect(await availability(db, { ...query, date: '2099-02-22' }, false)).toEqual([
    slot,
  ])
  expect(await availability(db, { ...query, featureId: 'b' }, true)).toEqual([])
  expect(sqlite.query('SELECT * FROM event').all()).toEqual([])
  expect(sqlite.query('SELECT count(*) n FROM eventRevision').get()).toEqual({ n: 1 })
  const work = firstClaim(db, 'p', 'u', slot.data)
  const race = firstClaim(db, 'p', 'v', slot.data)
  await db.batch(work.statements)
  expect(() => db.batch(race.statements)).toThrow()
  expect(await availability(db, query, true)).toEqual([])
  expect(sqlite.query('SELECT count(*) n FROM event').get()).toEqual({ n: 1 })
  expect(sqlite.query('SELECT userId FROM eventAttendance').all()).toEqual([
    { userId: 'u' },
  ])
  expect(sqlite.query('SELECT count(*) n FROM revisionChangeSet').get()).toEqual({
    n: 2,
  })
})
test('schedule changes reject stale choices and preserve moved or cancelled overrides', async () => {
  const { save, db, sqlite } = fixture()
  const initial = save('s', schedule, null, 'schedule')
  const [slot] = await availability(db, query, false)
  const head = save('s', { ...schedule, active: false }, initial, 'schedule')
  expect(() => db.batch(firstClaim(db, 'p', 'u', slot.data).statements)).toThrow(
    'Schedule changed',
  )
  expect(sqlite.query('SELECT * FROM event').all()).toEqual([])
  expect(await availability(db, query, true)).toEqual([])
  const active = save('s', schedule, head, 'schedule')
  const [next] = await availability(db, query, true)
  const moved = { ...next.data, start: base.start, end: base.end }
  const eventHead = save('moved', moved)
  expect(await availability(db, query, true)).toEqual([])
  save('s', { ...schedule, exclusive: true }, active, 'schedule')
  save('moved', { ...moved, status: 'cancelled' }, eventHead)
  expect(await availability(db, query, true)).toEqual([])
})
test('potential windows reserve nothing and respect either side of exclusivity and visibility', async () => {
  const { save, db, sqlite } = fixture()
  save('s', schedule, null, 'schedule')
  save('other', schedule, null, 'schedule')
  expect(await availability(db, query, false)).toHaveLength(2)
  const [slot] = await availability(db, query, false)
  sqlite.exec('UPDATE layer SET isPublished=0')
  expect(await availability(db, query, false)).toHaveLength(0)
  expect(() => db.batch(firstClaim(db, 'p', 'u', slot.data).statements)).toThrow(
    'Event unavailable',
  )
  expect(sqlite.query('SELECT * FROM event').all()).toEqual([])
  sqlite.exec('UPDATE layer SET isPublished=1')
  const booking = {
    ...base,
    start: '2099-02-22T00:30',
    end: '2099-02-22T02:00',
    exclusive: false,
  }
  const revision = save('booking', booking)
  expect(await availability(db, query, false)).toHaveLength(2)
  save('feature:a', { scope: 'feature', ownerId: 'a', exclusive: true }, null, 'policy')
  expect(await availability(db, query, false)).toHaveLength(0)
  save('booking', { ...booking, status: 'cancelled' }, revision)
  expect(await availability(db, query, false)).toHaveLength(2)
})

test('ELN 2027 has nine independently timed children across several Features', async () => {
  const { literatureNight } = await import('../../src/lib/events/literatureNight')
  const { save, sqlite } = fixture()
  const events = literatureNight({ FR: ['a', 'b'], DE: ['a'], IE: ['b'] })
  for (const { id, content } of events) save(id, { ...content, source: null })
  expect(events[0].content.featureIds).toEqual(['a', 'b'])
  expect(
    sqlite
      .query(
        "SELECT count(*) n FROM event WHERE parentId='eln-2027-02-20' AND start LIKE '2027-02-20%'",
      )
      .get(),
  ).toEqual({ n: 9 })
})
test('drop-off totals require confirmed delivery and a unique destination', () => {
  const { save, sqlite } = fixture()
  const programme = { ...base, type: 'programme' }
  const parent = save('lineup', programme)
  for (const id of ['pickup', 'drop', 'other']) {
    const pickup = id === 'pickup'
    const eventRevisionId = save(id, {
      ...base,
      parentId: 'lineup',
      purpose: pickup ? 'pickupWindow' : 'dropoffWindow',
      capacity: pickup ? 1 : null,
      expectedAmount: pickup ? 35 : null,
      collectedAmount: pickup ? 42 : null,
    })
    const claim = {
      eventId: id,
      eventRevisionId,
      userId: 'u',
      claimed: true,
      rank: 0,
      hasAttended: null,
    }
    if (id === 'other') {
      expect(() => save('other:u', claim, null, 'attendance')).toThrow(
        'Duplicate destination',
      )
      continue
    }
    const prev = save(id + ':u', claim, null, 'attendance')
    if (!pickup) {
      expect(
        sqlite.query('SELECT expected,hasAttended FROM eventDelivery').get(),
      ).toEqual({ expected: 35, hasAttended: null })
      save('drop:u', { ...claim, hasAttended: true }, prev, 'attendance')
      expect(
        sqlite
          .query('SELECT sum(collected) n FROM eventDelivery WHERE hasAttended=1')
          .get(),
      ).toEqual({ n: 42 })
    }
  }
  save('lineup', { ...programme, status: 'cancelled' }, parent)
  expect(
    sqlite.query('SELECT count(*) FROM eventAttendance WHERE claimed').values(),
  ).toEqual([[2]])
})

test('cancelling a programme releases slot bookings and republishing checks conflicts', () => {
  const { save, sqlite } = fixture()
  const programme = { ...base, type: 'programme' }
  const parent = save('p1', programme)
  save('slot', { ...base, type: 'programmeSlot', parentId: 'p1', exclusive: true })
  const cancelled = save('p1', { ...programme, status: 'cancelled' }, parent)
  save('replacement', base)
  expect(() => save('p1', programme, cancelled)).toThrow('Exclusive')
  expect(sqlite.query('SELECT * FROM eventPublic').all()).toEqual([
    { id: 'replacement' },
  ])
})
test('collection reports require the current claim and cannot race a release', () => {
  const { save } = fixture()
  const pickup = { ...base, type: 'pickupWindow', capacity: 1 }
  const eventRevisionId = save('e', pickup)
  const content = {
    eventId: 'e',
    eventRevisionId,
    userId: 'u',
    claimed: true,
    rank: 1,
    hasAttended: null,
  }
  const reportClaim = save('e:u', content, null, 'attendance')
  save('e:u', { ...content, claimed: false }, reportClaim, 'attendance')
  expect(() =>
    save('e', { ...pickup, collectedAmount: 42, reportClaim }, eventRevisionId),
  ).toThrow('Pickup claim changed')
})
test('typed fields reject mixed values and support all seven property types', () => {
  const properties = {
    text: { dataType: 'text', value: 'A' },
    date: { dataType: 'date', value: '2027-02-20' },
    num: { dataType: 'number', value: 0 },
    bool: { dataType: 'boolean', value: false },
    url: { dataType: 'link', value: 'https://example.com' },
    period: { dataType: 'dateRange', value: ['2027-02-20', '2027-02-21'] },
    times: { dataType: 'timeRange', value: ['22:00', '01:00'] },
  }
  const { source, ...event } = base
  expect(eventContent.parse({ ...event, properties }).properties).toEqual(properties)
  expect(
    eventContent.safeParse({
      ...event,
      properties: { t: { dataType: 'boolean', value: 'yes' } },
    }).success,
  ).toBeFalse()
})

test('admin events scope distinct venues, delegated drafts and date filters consistently with navigation', async () => {
  const { db, sqlite, save } = fixture()
  sqlite.exec(`ALTER TABLE organisation ADD COLUMN hubId;
    INSERT INTO organisation(id,hubId) VALUES('o','hub'),('other','hub');

    UPDATE project SET organisationId='o';
    CREATE TABLE projectI18n(projectId,locale,name);
    INSERT INTO layer(id,projectId,isPublished,isArchived) VALUES('second','p',1,0);
    UPDATE feature SET layerId='second' WHERE id='b';`)
  save('both', { ...base, featureIds: ['a', 'b'] })
  save('unlinked', { ...base, featureIds: [] })
  // Programmes retain their own draft status even with one feature.
  save('private', { ...base, type: 'programme', status: 'draft', featureIds: ['b'] })
  save('assigned', {
    ...base,
    type: 'programme',
    status: 'draft',
    permissions: { u: 'editor' },
  })
  const list = (
    prisms: Partial<EventIndexQuery['prisms']>,
    filters: EventIndexQuery['filters'] = {},
    offset: number | null = 0,
    manager = true,
  ) =>
    queryEventIndex(
      db,
      {
        prisms: { organisation: [], project: [], layer: [], ...prisms },
        filters,
        offset,
      },
      'u',
      () => (manager ? 'manager' : 'reader'),
      'en',
    )
  expect((await list({ organisation: ['o'] })).totalCount).toBe(4)
  expect((await list({ organisation: ['other'] })).totalCount).toBe(0)
  expect((await list({ project: ['q'] })).totalCount).toBe(0)
  expect(
    (await list({ organisation: ['o'], project: ['p'], layer: ['l'] })).rows.map(
      r => r.id,
    ),
  ).toEqual(['assigned', 'both'])
  expect(await list({ layer: ['l', 'second'] }, {}, null)).toEqual({
    rows: [],
    totalCount: 3,
    groupCount: 0,
  })
  expect((await list({}, { status: 'draft' }, 0, false)).rows.map(r => r.id)).toEqual([
    'assigned',
  ])
  expect(
    (
      await list(
        {},
        {
          q: 'READ',
          from: '2099-02-20',
          to: '2099-02-20',
          status: 'published',
          limited: false,
          scheduled: false,
        },
      )
    ).totalCount,
  ).toBe(2)
  expect((await list({}, { from: '2099-02-21' })).totalCount).toBe(0)
  save('pickup', { ...base, capacity: 1, purpose: 'pickupWindow' })
  expect(
    (await list({}, { type: 'event', purpose: 'pickupWindow' })).rows.map(r => r.id),
  ).toEqual(['pickup'])
  expect(
    (await list({}, { type: 'programme', purpose: 'pickupWindow' })).totalCount,
  ).toBe(0)
  // More than a page of timings for a single Feature must travel together.
  sqlite.exec("INSERT INTO featureI18n VALUES('a','en','Reading room')")
  for (let i = 0; i < 81; i++) save('reading' + i, base)
  for (let i = 0; i < 51; i++) save('solo' + i, { ...base, featureIds: [] })
  const first = await list({})
  const last = await list({}, {}, 50)
  expect(first.totalCount).toBe(137)
  expect(first.groupCount).toBe(56)
  const rows = [...first.rows, ...last.rows]
  expect(new Set(rows.map(r => r.id)).size).toBe(137)
  expect(rows).toHaveLength(137)
  for (const sortBy of ['start', 'end', 'title', 'createdAt', 'modifiedAt'] as const) {
    for (const descending of [true, false]) {
      const pages = await Promise.all(
        [0, 50].map(offset => list({}, { sortBy, descending }, offset)),
      )
      const ids = pages.flatMap(p => p.rows.map(r => r.id))
      expect(ids).toHaveLength(137)
      expect(new Set(ids).size).toBe(137)
    }
  }
  const linked = await queryEventIndex(
    db,
    {
      featureId: 'a',
      prisms: { organisation: [], project: [], layer: [] },
      filters: {},
      offset: 0,
    },
    'u',
    () => 'manager',
    'en',
  )
  expect(linked.totalCount).toBe(84)
  expect(linked.rows).toHaveLength(50)
  expect(linked.rows.some(row => row.id === 'both')).toBeTrue()
  expect(last.rows.filter(r => r.featureName === 'Reading room')).toHaveLength(82)
  expect(rows.find(r => r.id === 'both')?.featureId).toBeNull()
  expect((await list({}, { status: 'draft' }, 0, false)).rows[0].featureId).toBeNull()
})

function night() {
  const fx = fixture()
  fx.sqlite.exec(`INSERT INTO layer(id,projectId,isPublished,isArchived,memberType) VALUES('night','p',1,0,'event'),('foreign','q',1,0,'event');
 INSERT INTO location(id,state,sourceAvailability,ssId) VALUES('one','linked','current','1'),('two','linked','current','2');
 INSERT INTO locationRevision SELECT id,id,1,'saanseoi',ssId,'{"common":{"location":{"geometry":{"type":"Point","coordinates":[114,22]}}}}' FROM location;`)
  return fx
}
const party = { ...base, featureIds: [], locationIds: ['one'], layerIds: ['night'] }
test('zero-feature parties replay, move and disappear on withdrawal', () => {
  const { sqlite, save } = night()
  const visible = () => sqlite.query('SELECT id FROM eventPublic ORDER BY id').values()
  const a = save('a', party)
  save('b', party)
  expect(visible()).toEqual([['a'], ['b']])
  expect(sqlite.query('SELECT * FROM eventFeature').all()).toEqual([])
  const b = save('a', { ...party, locationIds: ['two'] }, a)
  expect(() => save('a', party, a)).toThrow()
  expect(
    sqlite.query("SELECT locationId FROM eventLocation WHERE eventId='a'").values(),
  ).toEqual([['two']])
  sqlite.exec("UPDATE location SET sourceAvailability='missing' WHERE id='two'")
  expect(visible()).toEqual([['b']])
  const c = save('a', party, b)
  sqlite.exec("UPDATE layer SET isPublished=0 WHERE id='night'")
  expect(visible()).toEqual([])
  sqlite.exec("UPDATE layer SET isPublished=1 WHERE id='night'")
  save('a', { ...party, status: 'cancelled', layerIds: [], locationIds: [] }, c)
  expect(visible()).toEqual([['b']])
  expect(sqlite.query('SELECT * FROM eventLayer').values()).toEqual([['b', 'night']])
  for (const layer of ['l', 'foreign'])
    expect(() => save('bad', { ...party, layerIds: [layer] })).toThrow(
      'Invalid event layer',
    )
  expect(() => save('bad', { ...party, locationIds: ['two'] })).toThrow('Ineligible')
})

test('project wall clocks, overnight overrides and daylight saving gaps', () => {
  expect(localMinute(Date.parse('2026-01-01T16:00:00Z'))).toBe('2026-01-02T00:00')
  expect(
    projectClock({
      start: '2026-06-01T23:30',
      end: '2026-06-02T00:30',
      timeZone: 'America/New_York',
    }),
  ).toMatchObject({ start: '2026-06-02T11:30', end: '2026-06-02T12:30' })
  expect(() =>
    projectClock(
      { start: '2026-03-08T02:30', end: '2026-03-08T04:00' },
      'America/New_York',
    ),
  ).toThrow('Invalid local time')
})

test('legacy child revisions retain identity while new writes separate purpose', () => {
  const { save, sqlite } = fixture()
  save('parent', { ...base, type: 'programme' })
  const child = { ...base, parentId: 'parent' }
  const rev = save('child', { ...child, type: 'programmeSlot' })
  expect(
    sqlite.query("SELECT type,parentId,purpose FROM event WHERE id='child'").values(),
  ).toEqual([['event', 'parent', null]])
  save('child', child, rev)
  expect(
    sqlite
      .query("SELECT json_extract(content,'$.type') FROM eventRevision WHERE id=?")
      .values(rev),
  ).toEqual([['programmeSlot']])
  const { source, ...input } = child
  expect(source).toBeNull()
  for (const purpose of ['pickupWindow', 'dropoffWindow']) {
    const window = {
      ...input,
      purpose,
      capacity: purpose === 'pickupWindow' ? 1 : null,
    }
    expect(eventContent.safeParse(window).success).toBeTrue()
    for (const invalid of [
      { type: 'programme' },
      { featureIds: [] },
      { accessMode: 'included' },
      { capacity: 2 },
    ])
      expect(eventContent.safeParse({ ...window, ...invalid }).success).toBeFalse()
  }
})

test('a scheduled pickup keeps its programme and service identity on first claim', async () => {
  const { save, db, sqlite } = fixture()
  save('weekend', {
    ...base,
    type: 'programme',
    start: '2099-02-21T20:00',
    end: '2099-02-22T02:00',
  })
  save('s', { ...schedule, programmeId: 'weekend' }, null, 'schedule')
  const [slot] = await availability(db, query, false)
  expect(slot.data).toMatchObject({
    type: 'event',
    purpose: 'pickupWindow',
    parentId: 'weekend',
  })
  await db.batch(firstClaim(db, 'p', 'u', slot.data).statements)
  expect(
    sqlite
      .query(
        "SELECT parentId,scheduleId,serviceDay,slotKey,purpose FROM event WHERE type='event'",
      )
      .values(),
  ).toEqual([['weekend', 's', query.date, 'night', 'pickupWindow']])
})

test('location events prefer direct links and never infer past venues from current features', async () => {
  const { db, sqlite, save } = night()
  sqlite.exec(`ALTER TABLE organisation ADD COLUMN hubId;
INSERT INTO organisation(id,hubId) VALUES('o','hub');
UPDATE project SET organisationId='o';
INSERT INTO featureLocation VALUES('a','one'),('b','one');`)
  save('direct', party)
  save('both', { ...party, featureIds: ['a'] })
  save('via', { ...base, featureIds: ['a', 'b'] })
  save('private', { ...party, status: 'draft', permissions: { u: 'editor' } })
  const past = { start: '2001-02-20T18:00', end: '2001-02-20T19:00' }
  save('past', { ...party, ...past })
  save('unrelated', { ...base, ...past })
  const list = (
    visible = true,
    manager = false,
    layer: string[] = [],
    offset: number | null = 0,
  ) =>
    queryEventIndex(
      db,
      {
        locationId: 'one',
        prisms: { organisation: [], project: [], layer },
        offset,
        filters: {},
      },
      'u',
      () => (manager ? 'manager' : 'reader'),
      'en',
      () => visible,
    )
  const result = await list()
  expect(result.totalCount).toBe(4)
  expect(result.rows.map(row => [row.id, row.viaFeature, row.past])).toEqual([
    ['both', 0, 0],
    ['direct', 0, 0],
    ['via', 1, 0],
    ['past', 0, 1],
  ])
  expect((await list(false)).totalCount).toBe(3)
  expect((await list(true, true)).totalCount).toBe(5)
  expect((await list(true, false, ['night'], null)).totalCount).toBe(3)
  expect((await list(true, false, ['foreign'])).totalCount).toBe(0)
  sqlite.exec("UPDATE featureLocation SET locationId='two'")
  expect((await list()).totalCount).toBe(3)
})

test('single feature publication advances event revisions and respects independent events', () => {
  const { sqlite, save } = fixture()
  sqlite.exec(readFileSync('migrations/0325_feature_event_publication.sql', 'utf8'))
  const first = save('reading', { ...base, status: 'draft' })
  save('other', { ...base, featureIds: ['a', 'b'] })
  save('cancelled', { ...base, status: 'cancelled' })
  const state = () => sqlite.query('SELECT id,status FROM event ORDER BY id').all()
  expect(state()).toEqual([
    { id: 'cancelled', status: 'cancelled' },
    { id: 'other', status: 'published' },
    { id: 'reading', status: 'published' },
  ])
  sqlite.exec("UPDATE feature SET isPublished=0 WHERE id='a'")
  expect(state()).toEqual([
    { id: 'cancelled', status: 'cancelled' },
    { id: 'other', status: 'published' },
    { id: 'reading', status: 'draft' },
  ])
  expect(() => save('reading', base, first)).toThrow()
  sqlite.exec("UPDATE feature SET isPublished=1 WHERE id='a'")
  expect(sqlite.query("SELECT id FROM eventPublic WHERE id='reading'").get()).toEqual({
    id: 'reading',
  })
})
