// TOC • immutable writes • calendar availability • first claim
// DOMAIN
import {
  eventContent,
  defaultZone,
  projectClock,
  localMinute,
  planDay,
  scheduleContent,
  shiftDay,
} from '../../events/model'
// TYPES
import type { EventContent, OccurrenceRef } from '../../events/model'
import type { D1Database, D1PreparedStatement } from '@cloudflare/workers-types'

type Change = {
  revisionId?: string
  kind: 'event' | 'schedule' | 'policy' | 'attendance'
  resourceId: string
  previousRevisionId: string | null
  content: object
}
export type StoredEvent = EventContent & {
  clock?: ReturnType<typeof projectClock>
  source: OccurrenceRef | null
  reportClaim?: string
}
export type EventRow = { id: string; revisionId: string; content: string }

/** Prepare an atomic group. The unique successor index rejects stale edits including races on creation.
 * @param db Target D1 binding
 * @param projectId Authorized project
 * @param actorId Authenticated actor
 * @param reason Audit reason
 * @param changes Snapshots to append
 * @param zone Project clock for occurrence projections
 * @returns Statements to submit together, and their new revision IDs
 */
export function revisions(
  db: D1Database,
  projectId: string,
  actorId: string,
  reason: string,
  changes: Change[],
  zone = defaultZone,
): { statements: D1PreparedStatement[]; ids: string[]; changeSetId: string } {
  const changeSetId = crypto.randomUUID()
  const statements = [
    db
      .prepare(
        'INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt) VALUES(?,?,?,?,?)',
      )
      .bind(changeSetId, actorId, 'user', reason, new Date().toISOString()),
  ]
  const ids = changes.map(change => {
    const id = change.revisionId ?? crypto.randomUUID()
    const content = JSON.stringify(
      change.kind === 'event'
        ? {
            ...change.content,
            clock: projectClock(change.content as EventContent, zone),
          }
        : change.content,
    )
    if (new TextEncoder().encode(content).length > 64000)
      throw new Error('Event snapshot too large')
    // Resolve publication inside the same write as the successor, including first claims and relinks.
    statements.push(
      db
        .prepare(`INSERT INTO eventRevision(id,projectId,kind,resourceId,previousRevisionId,changeSetId,content)
 SELECT ?1,?2,?3,?4,?5,?6,CASE WHEN ?3='event' AND json_extract(?7,'$.type') IN ('event','programmeSlot','pickupWindow','dropoffWindow')
 AND json_extract(?7,'$.status') IN ('published','draft') AND json_array_length(?7,'$.featureIds')=1
 THEN json_set(?7,'$.status',coalesce((SELECT CASE WHEN isPublished AND NOT isArchived AND NOT isDraft THEN 'published' ELSE 'draft' END
 FROM feature WHERE id=json_extract(?7,'$.featureIds[0]') AND projectId=?2),json_extract(?7,'$.status'))) ELSE ?7 END`)
        .bind(
          id,
          projectId,
          change.kind,
          change.resourceId,
          change.previousRevisionId,
          changeSetId,
          content,
        ),
    )
    return id
  })
  return { statements, ids, changeSetId }
}

type Potential = {
  data: EventContent & { source: OccurrenceRef }
  venues: string
  visible: boolean
}
type AvailabilityRow = EventRow & {
  venues: string
  consumed: string
  visible: number
  parentStart: string | null
  parentEnd: string | null
  bookings: string
}

/** Resolve availability from current rules without reserving time or writing history.
 * @param db Request database
 * @param input Project, calendar date and optional venue or single schedule
 * @param manager Include private previews
 * @param now Hong Kong minute, injectable for tests
 * @returns Open alternatives that have no persisted occurrence
 */
export async function availability(
  db: D1Database,
  input: {
    projectId: string
    date: string
    featureId?: string
    scheduleId?: string
    zone?: string
    pickupDays?: number
  },
  manager: boolean,
  now = localMinute(Date.now(), input.zone),
): Promise<Potential[]> {
  const { projectId, date, featureId, scheduleId } = input
  const previous = shiftDay(date, -1)
  const last = input.pickupDays ? shiftDay(date, input.pickupDays - 1) : date
  const start = date + 'T00:00'
  // A claim references its service day even after midnight.
  if (shiftDay(date, 2) + 'T00:00' <= now) return []
  // Resolve the entire venue set even when filtering by just one Feature. Look up
  // overrides by service day, independent of their edited times and publication.
  const rows = await db
    .prepare(`SELECT s.id,s.content,s.revisionId,programme.start parentStart,programme.end parentEnd,
 (json_extract(s.content,'$.publish') AND p.isPublished
 AND (json_extract(s.content,'$.programmeId') IS NULL OR EXISTS(
 SELECT 1 FROM eventPublic parent WHERE parent.id=json_extract(s.content,'$.programmeId')))
 AND NOT EXISTS(
 SELECT 1 FROM json_each(s.content,'$.featureIds') j
 LEFT JOIN feature f ON f.id=j.value LEFT JOIN layer l ON l.id=f.layerId
 WHERE f.id IS NULL OR l.id IS NULL OR f.projectId<>s.projectId OR l.projectId<>s.projectId
 OR NOT f.isPublished OR f.isArchived OR f.isDraft OR NOT l.isPublished OR l.isArchived)) AS visible,
 (SELECT json_group_array(json_object('id',f.id,'locationId',fl.locationId,'geometry',json(f.geometry),
 'name',coalesce((SELECT title FROM featureI18n WHERE featureId=f.id ORDER BY locale='en' DESC LIMIT 1),f.id)))
 FROM json_each(s.content,'$.featureIds') j JOIN feature f ON f.id=j.value AND f.projectId=s.projectId
 LEFT JOIN featureLocation fl ON fl.featureId=f.id) AS venues,
 (SELECT json_group_array(serviceDay||'/'||slotKey) FROM event WHERE scheduleId=s.id AND serviceDay BETWEEN ? AND ?) AS consumed,
 (SELECT json_group_array(json_object('start',b.start,'end',b.end))
 FROM json_each(s.content,'$.featureIds') j JOIN eventBooking b ON b.featureId=j.value AND b.projectId=s.projectId
 JOIN feature f ON f.id=b.featureId
 LEFT JOIN eventPolicy fp ON fp.projectId=s.projectId AND fp.scope='feature' AND fp.ownerId=f.id
 LEFT JOIN eventPolicy lp ON lp.projectId=s.projectId AND lp.scope='layer' AND lp.ownerId=f.layerId
 LEFT JOIN eventPolicy pp ON pp.projectId=s.projectId AND pp.scope='project' AND pp.ownerId=s.projectId
 WHERE b.end>? AND b.start<? AND (b.exclusive OR coalesce(json_extract(s.content,'$.exclusive'),fp.exclusive,lp.exclusive,pp.exclusive,0))) AS bookings
 FROM eventSchedule s JOIN project p ON p.id=s.projectId
 LEFT JOIN event programme ON programme.id=s.programmeId AND programme.projectId=s.projectId
 WHERE s.projectId=? AND NOT p.isArchived AND json_extract(s.content,'$.active') AND s.locationId IS NULL
 AND (? IS NULL OR s.id=?) AND (? IS NULL OR EXISTS(SELECT 1 FROM json_each(s.content,'$.featureIds') WHERE value=?))
 AND (? OR visible)`)
    .bind(
      previous,
      last,
      previous + 'T00:00',
      shiftDay(last, 2) + 'T00:00',
      projectId,
      scheduleId ?? null,
      scheduleId ?? null,
      featureId ?? null,
      featureId ?? null,
      Number(manager),
    )
    .all<AvailabilityRow>()
  const result: Potential[] = []
  for (const row of rows.results) {
    const schedule = scheduleContent.parse(JSON.parse(row.content))
    const { purpose, featureIds, translations, exclusive, permissions } = schedule
    if (purpose === 'openingHours' || (input.pickupDays && purpose !== 'pickupWindow'))
      continue
    const consumed = new Set<string>(JSON.parse(row.consumed))
    const bookings: { start: string; end: string }[] = JSON.parse(row.bookings)
    // Previous-day windows may still be open after midnight.
    for (let day = previous; day <= last; day = shiftDay(day, 1)) {
      let windows: ReturnType<typeof planDay>
      try {
        windows = planDay(schedule, day)
      } catch (cause) {
        if (cause instanceof Error && cause.message.startsWith('Ambiguous schedule'))
          continue
        throw cause
      }
      for (const w of windows) {
        if (
          (schedule.programmeId &&
            (!row.parentStart ||
              !row.parentEnd ||
              w.start < row.parentStart ||
              w.end > row.parentEnd)) ||
          w.end <= start ||
          w.end <= now ||
          consumed.has(day + '/' + w.key) ||
          bookings.some(b => b.start < w.end && w.start < b.end)
        )
          continue
        const data = eventContent.parse({
          type: 'event',
          parentId: schedule.programmeId ?? null,
          purpose: purpose === 'event' ? null : purpose,
          featureIds,
          translations,
          exclusive,
          permissions,
          start: w.start,
          end: w.end,
          capacity:
            purpose === 'pickupWindow'
              ? 1
              : purpose === 'dropoffWindow'
                ? null
                : schedule.capacity,
          status: schedule.publish ? 'published' : 'draft',
        })
        result.push({
          data: {
            ...data,
            source: { scheduleId: row.id, revisionId: row.revisionId, day, key: w.key },
          },
          venues: row.venues,
          visible: !!row.visible,
        })
      }
    }
  }
  return result
}

/** Prepare a single transaction for a first claim. The source key and schedule
 * head are checked again in SQLite before the attendance write can succeed.
 * @param db Request database
 * @param projectId Authorized project
 * @param userId Verified participant
 * @param data Server-resolved occurrence
 * @param zone Project time zone
 * @returns Atomic Event and attendance snapshots
 */
export function firstClaim(
  db: D1Database,
  projectId: string,
  userId: string,
  data: Potential['data'],
  zone = defaultZone,
): ReturnType<typeof revisions> {
  const eventId = crypto.randomUUID()
  const eventRevisionId = crypto.randomUUID()
  return revisions(
    db,
    projectId,
    userId,
    'Claim scheduled event',
    [
      {
        kind: 'event',
        resourceId: eventId,
        revisionId: eventRevisionId,
        previousRevisionId: null,
        content: data,
      },
      {
        kind: 'attendance',
        resourceId: eventId + ':' + userId,
        previousRevisionId: null,
        content: {
          eventId,
          eventRevisionId,
          userId,
          claimed: true,
          rank: 0,
          hasAttended: null,
        },
      },
    ],
    zone,
  )
}
