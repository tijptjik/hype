// SVELTE
import { error } from '@sveltejs/kit'
// VALIDATION
import { z } from 'zod'
// API
import { guardedCommand, guardedQuery } from './server/guarded'
import {
  authorizeProjectReadForProbe,
  authorizeProjectUpdateForSubmission,
} from './services/authz'
// DB
import { probeProjectQuery } from '../db/services/project'
import { availability, firstClaim, revisions } from '../db/services/event'
// DOMAIN
import {
  attendanceContent,
  day,
  eventContent,
  localMinute,
  planDay,
  occurrenceRef,
  type OccurrenceRef,
  policyContent,
  resourceId,
  scheduleContent,
  shiftDay,
} from '../events/model'
// TYPES
import type { GuardedBaseContext } from './guarded.types'
import type { D1Database } from '@cloudflare/workers-types'
import type { EventRow, StoredEvent } from '../db/services/event'

// TOC • project access • event calendar • authoring and planning • attendance • audit • admin setup and detail • Index • editions • donors • relationships
const projectInput = z.strictObject({ projectId: resourceId })
const identity = projectInput.extend({ id: resourceId })
const edit = identity.extend({
  previousRevisionId: resourceId.nullable(),
  reason: z.string().trim().min(1).max(500),
})

/** Resolve project ancestry on the server before evaluating any event grant.
 * @param ctx Guarded session
 * @param projectId Persisted project ID
 * @returns Authorized database and project management permission
 */
async function access(
  ctx: GuardedBaseContext,
  projectId: string,
): Promise<{ db: D1Database; manager: boolean; zone: string }> {
  const probe = await probeProjectQuery(ctx.db, { ref: projectId, refKey: 'id' })
  const db = ctx.event.locals.platform?.env.DB
  if (!db || !probe || probe.isArchived) error(404, 'Project unavailable')
  const { user, userRoles } = ctx
  if (!authorizeProjectReadForProbe({ user, userRoles, probe }).allowed)
    error(403, 'Project access denied')
  const manager =
    !user.isAnonymous &&
    authorizeProjectUpdateForSubmission({
      user,
      userRoles,
      resource: probe,
      submittedData: { settings: true },
    }).allowed
  const zone = await db
    .prepare('SELECT timeZone FROM project WHERE id=?')
    .bind(projectId)
    .first<string>('timeZone')
  if (!zone) error(404, 'Project unavailable')
  return { db, manager, zone }
}

/**
 * Decode legacy snapshots without rewriting their immutable revision payloads.
 * @param content Stored event JSON including clock and source metadata
 * @returns Current event shape
 */
function readEvent(content: string): StoredEvent {
  const data = JSON.parse(content)
  if (data.type === 'pickupWindow' || data.type === 'dropoffWindow') {
    data.purpose = data.type
    data.type = 'event'
  }
  if (data.type === 'programmeSlot') data.type = 'event'
  data.purpose ??= null
  data.parentId ??= null
  return data
}

/** Load a project-scoped event with its persisted grants.
 * @param db Request database
 * @param input Project and event identity
 * @returns Current snapshot or null on creation
 */
async function current(
  db: D1Database,
  input: { projectId: string; id: string },
): Promise<{ revisionId: string; data: StoredEvent } | null> {
  const row = await db
    .prepare('SELECT revisionId,content FROM event WHERE projectId=? AND id=?')
    .bind(input.projectId, input.id)
    .first<EventRow>()
  return row ? { revisionId: row.revisionId, data: readEvent(row.content) } : null
}

/** Write one atomic change set and expose only known validation errors.
 * @param db Request database
 * @param batch Prepared snapshots
 * @returns New revision IDs
 */
async function commit(
  db: D1Database,
  batch: ReturnType<typeof revisions>,
): Promise<string[]> {
  try {
    await db.batch(batch.statements)
    return batch.ids
  } catch (cause) {
    const message = String(cause)
    const known = [
      'Ineligible venue',
      'Invalid event layer',
      'Invalid programme layer',
      'Invalid schedule programme',
      'Listing owner required',
      'Invalid listing edit',
      'Exclusive venue conflict',
      'Policy conflicts with existing bookings',
      'Invalid programme slot',
      'Programme would orphan slots',
      'Capacity below claims',
      'Event full',
      'Space capacity exceeded',
      'Admission unavailable',
      'Waitlist unavailable',
      'Invalid registration scope',
      'Registration policy conflict',
      'Pickup claim changed',
      'Event unavailable',
      'Duplicate destination',
      'Property outside project or invalid value',
      'Venue outside project',
      'Invalid policy scope',
      'Schedule outside project',
      'Invalid schedule update',
      'Schedule changed',
    ]
    const match = known.find(s => message.includes(s))
    if (match) error(409, match)
    if (/UNIQUE|Stale/.test(message))
      error(409, 'This record changed. Refresh before saving.')
    throw cause
  }
}

type Attendance = {
  userId: string
  revisionId: string
  claimed: number
  rank: number
  hasAttended: number | null
}
type Listing = EventRow & {
  venues: string
  visibleProperties: string
  claims: number
  mine: string | null
  expected: number | null
  collected: number | null
  visible: number
}
/** List events overlapping a Hong Kong calendar day with their current map venues.
 * @param input Project, date and optional feature
 * @returns Calendar, viewer-specific claims and authorized editing data
 */
export const getEvents = guardedQuery(
  projectInput.extend({ date: day, featureId: resourceId.optional() }),
  async (input, ctx) => {
    const { db, manager, zone } = await access(ctx, input.projectId)
    // Filter unpublished resources before returning any attached map data or measurements.
    const rows = await db
      .prepare(`SELECT e.id,e.content,e.revisionId,v.id IS NOT NULL AS visible,
 (SELECT json_group_array(json(venue)) FROM (SELECT json_object('id',f.id,'locationId',fl.locationId,'geometry',json(f.geometry),
 'name',coalesce((SELECT title FROM featureI18n WHERE featureId=f.id ORDER BY locale='en' DESC LIMIT 1),f.id)) venue
 FROM eventFeature ef JOIN feature f ON f.id=ef.featureId LEFT JOIN featureLocation fl ON fl.featureId=f.id WHERE ef.eventId=e.id AND f.projectId=e.projectId
 UNION ALL SELECT json_object('id','location-'||v.id,'locationId',v.id,'name',v.name,'geometry',json_object('type','Point','coordinates',json_array(v.lng,v.lat)))
 FROM eventPlacement ep JOIN eventVenue v ON v.id=ep.locationId WHERE ep.eventId=e.id)) AS venues,
 (SELECT json_group_object(p.id,json_object('dataType',ep.dataType,'value',json(ep.value))) FROM eventProperty ep JOIN property p ON p.id=ep.propertyId
 WHERE ep.eventId=e.id AND p.projectId=e.projectId AND p.audience='public' AND p.dataType=ep.dataType) AS visibleProperties,
 (SELECT count(*) FROM eventAttendance WHERE eventId=e.id AND claimed) AS claims,
 (SELECT json_object('revisionId',revisionId,'claimed',claimed,'rank',rank,'hasAttended',hasAttended) FROM eventAttendance WHERE eventId=e.id AND userId=?) AS mine,
 (SELECT sum(expected) FROM eventDelivery WHERE destination=e.id) AS expected,
 (SELECT sum(collected) FROM eventDelivery WHERE destination=e.id AND hasAttended=1) AS collected
 FROM event e LEFT JOIN eventPublic v ON v.id=e.id
 WHERE e.projectId=? AND (e.projectId!='hypeIndex001' OR ? OR e.id IN (SELECT id FROM eventClaimable)) AND e.start<? AND e.end>? AND (? OR v.id IS NOT NULL OR EXISTS(SELECT 1 FROM json_each(e.content,'$.permissions') WHERE key=?))
 AND (? IS NULL OR EXISTS(SELECT 1 FROM eventFeature WHERE eventId=e.id AND featureId=?)) ORDER BY e.start,e.id LIMIT 501`)
      .bind(
        ctx.userId,
        input.projectId,
        Number(manager),
        shiftDay(input.date, 1) + 'T00:00',
        input.date + 'T00:00',
        Number(manager),
        ctx.user.isAnonymous ? '' : ctx.userId,
        input.featureId ?? null,
        input.featureId ?? null,
      )
      .all<Listing>()
    const potentials = await availability(db, { ...input, zone }, manager)
    const listings: (Omit<Listing, 'revisionId'> & {
      revisionId: string | null
      occurrence: OccurrenceRef | null
    })[] = [
      ...rows.results.map(row => ({ ...row, occurrence: null })),
      ...potentials.map(({ data, venues, visible }) => ({
        id: [
          'potential',
          data.source.scheduleId,
          data.source.day,
          data.source.key,
        ].join(':'),
        revisionId: null,
        occurrence: data.source,
        content: JSON.stringify(data),
        venues,
        visible: Number(visible),
        claims: 0,
        mine: null,
        expected: null,
        collected: null,
        visibleProperties: '{}',
      })),
    ]
    if (listings.length > 500) error(422, 'Select a venue to narrow this calendar')
    return {
      manager,
      zone,
      account: !ctx.user.isAnonymous,
      events: listings
        .map(row => {
          const { permissions, source, reportClaim, properties, clock, ...content } =
            readEvent(row.content)
          content.locationIds ??= []
          content.layerIds ??= []
          content.programmeLayerIds ??= []
          const role = ctx.user.isAnonymous ? undefined : permissions[ctx.userId]
          // A public programme may present a mixture of visible and private layers.
          if (!manager && !role) content.programmeLayerIds = []
          const venues: {
            id: string
            locationId: string | null
            name: string
            geometry: GeoJSON.Geometry
          }[] = JSON.parse(row.venues)
          return {
            start: clock?.start ?? content.start,
            end: clock?.end ?? content.end,
            id: row.id,
            occurrence: row.occurrence,
            revisionId: row.revisionId,
            venues: manager || row.visible ? venues : [],
            claims: row.claims,
            mine: JSON.parse(row.mine ?? 'null') as Omit<Attendance, 'userId'> | null,
            canEdit:
              input.projectId !== 'hypeIndex001' &&
              (manager || role === 'publisher' || role === 'editor'),
            canPublish: manager || role === 'publisher',
            canCheck:
              !!row.revisionId &&
              (manager || role === 'steward' || role === 'publisher'),
            visible: !!row.visible,
            content: {
              ...content,
              permissions: manager ? permissions : {},
              properties: manager
                ? properties
                : (JSON.parse(row.visibleProperties) as StoredEvent['properties']),
            },
            totals:
              content.purpose === 'dropoffWindow'
                ? { expected: row.expected ?? 0, collected: row.collected ?? 0 }
                : null,
          }
        })
        .sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id)),
    }
  },
)

/** Re-read the rule so client-supplied dates and keys cannot invent availability.
 * @param db Request database
 * @param projectId Authorized project
 * @param ref Selected occurrence and expected schedule head
 * @param zone Project recurrence zone
 * @param manager Allow private previews for an explicit edit
 * @returns Verified potential snapshot
 */
async function resolveOccurrence(
  db: D1Database,
  projectId: string,
  ref: OccurrenceRef,
  zone: string,
  manager: boolean,
): Promise<Awaited<ReturnType<typeof availability>>[number]['data']> {
  const candidates = await availability(
    db,
    { projectId, zone, date: ref.day, scheduleId: ref.scheduleId },
    manager,
  )
  const match = candidates.find(
    ({ data: { source } }) =>
      source.day === ref.day &&
      source.key === ref.key &&
      source.revisionId === ref.revisionId,
  )
  if (!match) error(409, 'Availability changed. Refresh the calendar.')
  return match.data
}

/** Claim an available window atomically.
 * @param input Project and expected schedule occurrence
 * @returns First attendance revision
 */
export const claimOccurrence = guardedCommand(
  projectInput.extend({ occurrence: occurrenceRef }),
  async (input, ctx) => {
    const { db, zone } = await access(ctx, input.projectId)
    if (ctx.user.isAnonymous) error(403, 'Sign in to participate')
    const data = await resolveOccurrence(
      db,
      input.projectId,
      input.occurrence,
      zone,
      false,
    )
    return (
      await commit(db, firstClaim(db, input.projectId, ctx.userId, data, zone))
    )[1]
  },
)

// Discover only published, accepted gallery pins in the managed project. The
// chosen immutable revision belongs to the event independently of its venues.
const artworkGallery = `SELECT pin.imageRevisionId id,min(i.title) title FROM feature f
 JOIN layer l ON l.id=f.layerId AND l.projectId=f.projectId
 JOIN featureI18n i ON i.featureId=f.id AND i.locale='en'
 JOIN featureRevision r ON r.id=f.currentRevisionId AND r.featureId=f.id
 JOIN featureRevisionImage pin ON pin.featureRevisionId=r.id
 JOIN featureImage fi ON fi.featureId=f.id AND fi.imageId=pin.imageId AND fi.isPublished
 JOIN image im ON im.id=fi.imageId AND NOT im.isArchived
 JOIN imageRevision ir ON ir.id=pin.imageRevisionId AND ir.imageId=im.id
 JOIN json_each(r.content,'$.gallery.entries') j ON j.key=im.id
 WHERE f.projectId=?1 AND f.isPublished AND NOT f.isDraft AND NOT f.isArchived AND l.isPublished AND NOT l.isArchived
 AND json_extract(j.value,'$.imageRevisionId')=ir.id AND json_extract(j.value,'$.isPublished')=1
 GROUP BY pin.imageRevisionId`

/** List images a manager can explicitly attach to an event or programme.
 * @param input Owning project
 * @returns Published revision choices
 */
export const eventArtwork = guardedQuery(projectInput, async (input, ctx) => {
  const { db, manager } = await access(ctx, input.projectId)
  if (!manager) error(403, 'Project manager required')
  return (
    await db
      .prepare(artworkGallery + ' ORDER BY title,id')
      .bind(input.projectId)
      .all<{ id: string; title: string }>()
  ).results
})

/** Validate changed artwork against the same gallery used by the picker.
 * @param db Project database
 * @param projectId Owning project
 * @param revision Selected immutable image, omitted to remove
 * @returns Nothing for an eligible revision
 */
async function verifyArtwork(
  db: D1Database,
  projectId: string,
  revision?: string,
): Promise<void> {
  if (
    revision &&
    !(await db
      .prepare(`SELECT 1 FROM (${artworkGallery}) WHERE id=?2`)
      .bind(projectId, revision)
      .first())
  )
    error(403, 'Choose a published project image')
}

/** Update only artwork, retaining schedule identity and all other event fields.
 * @param input Project, event, expected head and optional image
 * @returns Appended revision ID
 */
export const saveEventArtwork = guardedCommand(
  identity.extend({
    previousRevisionId: resourceId,
    artworkRevisionId: resourceId.optional(),
  }),
  async (input, ctx) => {
    const { db, manager, zone } = await access(ctx, input.projectId)
    if (!manager || input.projectId === 'hypeIndex001')
      error(403, 'Project manager required')
    const old = await current(db, input)
    if (!old || old.revisionId !== input.previousRevisionId)
      error(409, 'This event changed')
    await verifyArtwork(db, input.projectId, input.artworkRevisionId)
    const content = { ...old.data, artworkRevisionId: input.artworkRevisionId }
    return (
      await commit(
        db,
        revisions(
          db,
          input.projectId,
          ctx.userId,
          'Update event artwork',
          [
            {
              kind: 'event',
              resourceId: input.id,
              previousRevisionId: old.revisionId,
              content,
            },
          ],
          zone,
        ),
      )
    )[0]
  },
)

/** Create, reschedule, publish, cancel or archive an independent event.
 * @param input Full editable snapshot, reason and expected head
 * @returns New immutable revision ID
 */
export const saveEvent = guardedCommand(
  edit.extend({ content: eventContent, occurrence: occurrenceRef.optional() }),
  async (input, ctx) => {
    const { db, manager, zone } = await access(ctx, input.projectId)
    if (input.projectId === 'hypeIndex001') error(403, 'Use the listing form')
    const potential = input.occurrence
      ? await resolveOccurrence(db, input.projectId, input.occurrence, zone, manager)
      : null
    const old = potential
      ? { data: potential, revisionId: null }
      : await current(db, input)
    if ((old?.revisionId ?? null) !== input.previousRevisionId)
      error(409, 'This event changed')
    const data = input.content
    if (old && (old.data.type !== data.type || old.data.purpose !== data.purpose))
      error(409, 'Event type or purpose cannot change')
    if (!manager) {
      const role = old?.data.permissions[ctx.userId]
      if (ctx.user.isAnonymous || !old || (role !== 'publisher' && role !== 'editor'))
        error(403, 'Event editor required')
      if (role === 'editor' && (old.data.status !== 'draft' || data.status !== 'draft'))
        error(403, 'Publisher required')
      // Delegated editors cannot change authorization, venue scope, property visibility or exclusivity.
      const prior = old.data
      if (
        input.projectId === 'hypeIndex001' ||
        data.micrositeTemplate !== prior.micrositeTemplate ||
        JSON.stringify(data.programmeLayerIds) !==
          JSON.stringify(prior.programmeLayerIds ?? []) ||
        JSON.stringify(data.layerIds) !== JSON.stringify(prior.layerIds ?? []) ||
        JSON.stringify(data.locationIds) !== JSON.stringify(prior.locationIds ?? []) ||
        data.type !== prior.type ||
        data.parentId !== prior.parentId ||
        data.exclusive !== prior.exclusive ||
        JSON.stringify(data.featureIds) !== JSON.stringify(prior.featureIds)
      )
        error(403, 'Project manager required')
      data.permissions = prior.permissions
      data.properties = prior.properties
    }
    if (data.artworkRevisionId !== old?.data.artworkRevisionId) {
      if (!manager) error(403, 'Project manager required')
      await verifyArtwork(db, input.projectId, data.artworkRevisionId)
    }
    const content = { ...data, source: old?.data.source ?? null }
    return (
      await commit(
        db,
        revisions(
          db,
          input.projectId,
          ctx.userId,
          input.reason,
          [
            {
              ...input,
              kind: 'event',
              resourceId: potential ? crypto.randomUUID() : input.id,
              content,
            },
          ],
          zone,
        ),
      )
    )[0]
  },
)

/** Retrieve schedules and policy heads for the authorized project manager.
 * @param input Project identity
 * @returns Current schedule and policy documents
 */
export const eventSettings = guardedQuery(projectInput, async (input, ctx) => {
  const { db, manager } = await access(ctx, input.projectId)
  if (!manager) error(403, 'Project manager required')
  const schedules = await db
    .prepare('SELECT id,revisionId,content FROM eventSchedule WHERE projectId=?')
    .bind(input.projectId)
    .all<EventRow>()
  const policies = await db
    .prepare(
      'SELECT scope,ownerId,exclusive,revisionId FROM eventPolicy WHERE projectId=?',
    )
    .bind(input.projectId)
    .all<{
      scope: string
      ownerId: string
      exclusive: number | null
      revisionId: string
    }>()
  return { schedules: schedules.results, policies: policies.results }
})

/** Apply a project, layer or feature booking default. Null restores inheritance.
 * @param input Owner, override and expected head
 * @returns Policy revision
 */
export const saveEventPolicy = guardedCommand(
  edit.omit({ id: true }).extend({ content: policyContent }),
  async (input, ctx) => {
    const { db, manager } = await access(ctx, input.projectId)
    if (!manager) error(403, 'Project manager required')
    const { scope, ownerId } = input.content
    return (
      await commit(
        db,
        revisions(db, input.projectId, ctx.userId, input.reason, [
          { ...input, kind: 'policy', resourceId: scope + ':' + ownerId },
        ]),
      )
    )[0]
  },
)

/** Save the rule document without creating or modifying any Events.
 * @param input Schedule snapshot with stable segment keys
 * @returns Saved schedule revision
 */
export const saveEventSchedule = guardedCommand(
  edit.extend({ content: scheduleContent }),
  async (input, ctx) => {
    const { db, manager } = await access(ctx, input.projectId)
    if (!manager) error(403, 'Project manager required')
    if (
      input.content.locationId &&
      !(await db
        .prepare(
          'SELECT 1 FROM featureLocation fl JOIN feature f ON f.id=fl.featureId WHERE f.projectId=? AND fl.locationId=?',
        )
        .bind(input.projectId, input.content.locationId)
        .first())
    )
      error(403, 'Location outside project')
    const [revisionId] = await commit(
      db,
      revisions(db, input.projectId, ctx.userId, input.reason, [
        { ...input, kind: 'schedule', resourceId: input.id },
      ]),
    )
    return { revisionId }
  },
)

/** Claim/release a place, reorder an itinerary or confirm an existing attendee.
 * @param input Event and expected attendance revisions
 * @returns Attendance revision
 */
export const changeEventAttendance = guardedCommand(
  identity.extend({
    previousRevisionId: resourceId.nullable(),
    eventRevisionId: resourceId,
    action: z.enum(['claim', 'release', 'rank', 'confirm', 'abandon', 'reset']),
    userId: resourceId.optional(),
    rank: z.int().nonnegative().optional(),
  }),
  async (input, ctx) => {
    const { db, manager, zone } = await access(ctx, input.projectId)
    if (ctx.user.isAnonymous) error(403, 'Sign in to participate')
    const record = await current(db, input)
    if (!record || record.revisionId !== input.eventRevisionId)
      error(409, 'Event changed')
    const role = record.data.permissions[ctx.userId]
    const check = ['confirm', 'abandon', 'reset'].includes(input.action)
    const userId = input.userId ?? ctx.userId
    if (
      check
        ? !manager && role !== 'publisher' && role !== 'steward'
        : userId !== ctx.userId
    )
      error(403, 'Attendance permission required')
    const prior = await db
      .prepare(
        'SELECT a.*,r.content FROM eventAttendance a JOIN eventRevision r ON r.id=a.revisionId WHERE a.eventId=? AND a.userId=?',
      )
      .bind(input.id, userId)
      .first<Attendance & { content: string }>()
    if ((prior?.revisionId ?? null) !== input.previousRevisionId)
      error(409, 'Attendance changed')
    if (
      (input.action === 'claim' || input.action === 'release') &&
      !record.data.purpose
    )
      error(409, 'Use free registration')
    if (input.action === 'claim' ? !!prior?.claimed : !prior?.claimed)
      error(409, 'Invalid attendance transition')
    if (input.action === 'release' && record.data.collectedAmount !== null)
      error(409, 'This pickup has a recorded collection')
    if (
      !check &&
      (prior?.hasAttended != null ||
        record.data.end <= localMinute(Date.now(), record.data.timeZone ?? zone))
    )
      error(409, 'Attendance closed')
    const content = attendanceContent.parse({
      eventId: input.id,
      userId,
      claimed: input.action !== 'release',
      rank: input.rank ?? prior?.rank ?? 0,
      hasAttended:
        check && input.action !== 'reset' ? input.action === 'confirm' : null,
    })
    return (
      await commit(
        db,
        revisions(db, input.projectId, ctx.userId, input.action, [
          {
            kind: 'attendance',
            resourceId: input.id + ':' + userId,
            previousRevisionId: input.previousRevisionId,
            content: {
              ...(prior && input.action !== 'claim' ? JSON.parse(prior.content) : {}),
              ...content,
              waitlisted: false,
              eventRevisionId: record.revisionId,
            },
          },
        ]),
      )
    )[0]
  },
)

/** List current claims for check-in without disclosing the roster to other participants.
 * @param input Event identity
 * @returns Named roster with concurrency tokens
 */
export const eventRoster = guardedQuery(identity, async (input, ctx) => {
  const { db, manager } = await access(ctx, input.projectId)
  const record = await current(db, input)
  const role = record?.data.permissions[ctx.userId]
  if (
    !record ||
    ctx.user.isAnonymous ||
    (!manager && role !== 'publisher' && role !== 'steward')
  )
    error(403, 'Steward required')
  return (
    await db
      .prepare(
        'SELECT a.userId,u.name,a.rank,a.hasAttended,a.revisionId,a.claimed FROM eventAttendance a JOIN user u ON u.id=a.userId WHERE a.eventId=? AND a.claimed ORDER BY a.rank,u.name',
      )
      .bind(input.id)
      .all<Attendance & { name: string | null }>()
  ).results
})

/** Read immutable event, schedule, policy or attendance history.
 * @param input Project-scoped resource and optional history cursor
 * @returns Attributed snapshots, newest first
 */
export const eventHistory = guardedQuery(
  projectInput.extend({
    kind: z.enum(['event', 'schedule', 'attendance', 'policy']),
    resourceId: z.string().max(201),
    offset: z.int().nonnegative().default(0),
    head: resourceId.optional(),
  }),
  async (input, ctx) => {
    const { db, manager } = await access(ctx, input.projectId)
    if (!manager) error(403, 'Project manager required')
    return (
      await db
        .prepare(`SELECT r.id,r.previousRevisionId,r.content,prior.content AS before,c.actorId,c.createdAt,c.origin,c.reason FROM eventRevision r
 LEFT JOIN eventRevision prior ON prior.id=r.previousRevisionId
 JOIN revisionChangeSet c ON c.id=r.changeSetId WHERE r.projectId=? AND r.kind=? AND r.resourceId=? ORDER BY r.rowid DESC LIMIT 50 OFFSET ?`)
        .bind(input.projectId, input.kind, input.resourceId, input.offset)
        .all<{
          id: string
          previousRevisionId: string | null
          before: string | null
          content: string
          actorId: string
          createdAt: string
          origin: string
          reason: string
        }>()
    ).results
  },
)

/** Search existing project venues for the manager's multi-Feature picker.
 * @param input Project and partial name or ID
 * @returns At most 40 matching Feature identities
 */
export const eventVenues = guardedQuery(
  projectInput.extend({ search: z.string().max(120), layerId: resourceId.optional() }),
  async (input, ctx) => {
    const { db, manager } = await access(ctx, input.projectId)
    if (!manager) error(403, 'Project manager required')
    return (
      await db
        .prepare(`SELECT f.id,f.layerId,coalesce((SELECT title FROM featureI18n i WHERE i.featureId=f.id ORDER BY locale='en' DESC LIMIT 1),f.id) AS title
 FROM feature f WHERE f.projectId=? AND NOT f.isArchived AND NOT f.isDraft AND (? IS NULL OR f.layerId=?) AND
 (f.id=? OR EXISTS(SELECT 1 FROM featureI18n i WHERE i.featureId=f.id AND instr(lower(i.title),lower(?))>0))
 ORDER BY title LIMIT 40`)
        .bind(
          input.projectId,
          input.layerId ?? null,
          input.layerId ?? null,
          input.search,
          input.search,
        )
        .all<{ id: string; layerId: string; title: string }>()
    ).results
  },
)

/** Report a claimed pickup without allowing volunteers to change any other event fields.
 * @param input Claimed event and collected quantity
 * @returns New event revision
 */
export const reportPickup = guardedCommand(
  identity.extend({ revisionId: resourceId, amount: z.int().nonnegative() }),
  async (input, ctx) => {
    const { db, zone } = await access(ctx, input.projectId)
    const old = await current(db, input)
    if (
      !old ||
      old.revisionId !== input.revisionId ||
      old.data.purpose !== 'pickupWindow' ||
      old.data.status !== 'published'
    )
      error(409, 'Pickup changed')
    if (ctx.user.isAnonymous) error(403, 'Account required')
    const claim = await db
      .prepare(
        'SELECT revisionId FROM eventAttendance WHERE eventId=? AND userId=? AND claimed AND hasAttended IS NULL',
      )
      .bind(input.id, ctx.userId)
      .first<{ revisionId: string }>()
    if (!claim) error(403, 'An active pickup claim is required')
    const batch = revisions(
      db,
      input.projectId,
      ctx.userId,
      'Report collection',
      [
        {
          kind: 'event',
          resourceId: input.id,
          previousRevisionId: old.revisionId,
          content: {
            ...old.data,
            reportClaim: claim.revisionId,
            collectedAmount: input.amount,
          },
        },
      ],
      zone,
    )
    return (await commit(db, batch))[0]
  },
)

/** Resolve the project's property catalogue for typed Event inputs.
 * @param input Project identity
 * @returns Definitions available to project managers
 */
export const eventFields = guardedQuery(projectInput, async (input, ctx) => {
  const { db, manager } = await access(ctx, input.projectId)
  if (!manager) error(403, 'Project manager required')
  return (
    await db
      .prepare(
        'SELECT id,key,dataType,audience FROM property WHERE projectId=? ORDER BY key',
      )
      .bind(input.projectId)
      .all<{
        id: string
        key: string
        dataType: StoredEvent['properties'][string]['dataType']
        audience: string
      }>()
  ).results
})

/** Resolve projects in which the current account may start an Event.
 * @param input Admin query metadata
 * @returns Writable project IDs with at least one active map
 */
export const eventCreationProjects = guardedQuery(
  z.object({ meta: z.object({ isAdminRequest: z.boolean() }) }),
  async (_, ctx) => {
    const { user, userRoles } = ctx
    if (user.isAnonymous || !ctx.isAdminRequest) error(403, 'Admin account required')
    const db = ctx.event.locals.platform?.env.DB
    if (!db) error(503, 'Database unavailable')
    const rows = await db
      .prepare(`SELECT p.id,p.organisationId,o.hubId,p.isPublished,p.isArchived
      FROM project p JOIN organisation o ON o.id=p.organisationId WHERE NOT p.isArchived
      AND EXISTS (SELECT 1 FROM layer WHERE projectId=p.id AND NOT isArchived)`)
      .all<{
        id: string
        organisationId: string
        hubId: string | null
        isPublished: number
        isArchived: number
      }>()
    // Never infer authoring rights from the currently selected prisms.
    return rows.results
      .filter(row => {
        const probe = {
          ...row,
          isPublished: !!row.isPublished,
          isArchived: !!row.isArchived,
        }
        return (
          authorizeProjectReadForProbe({ user, userRoles, probe }).allowed &&
          authorizeProjectUpdateForSubmission({
            user,
            userRoles,
            resource: probe,
            submittedData: { settings: true },
          }).allowed
        )
      })
      .map(row => row.id)
  },
)

/** Rehydrate selected Features even when they fall outside the first search page.
 * @param input Project, selected map and Feature IDs
 * @returns Valid venue titles and the persisted map hierarchy
 */
export const eventSetupSelection = guardedQuery(
  projectInput.extend({ layerId: resourceId, ids: z.array(resourceId).max(100) }),
  async (input, ctx) => {
    const { db, manager } = await access(ctx, input.projectId)
    if (!manager) error(403, 'Project manager required')
    const map = await db
      .prepare(`SELECT l.id AS layerId,p.id AS projectId,p.organisationId,
      coalesce((SELECT name FROM layerI18n WHERE layerId=l.id ORDER BY locale='en' DESC LIMIT 1),l.id) AS name
      FROM layer l JOIN project p ON p.id=l.projectId WHERE l.id=? AND p.id=? AND NOT l.isArchived`)
      .bind(input.layerId, input.projectId)
      .first<{
        layerId: string
        projectId: string
        organisationId: string
        name: string
      }>()
    if (!map) error(404, 'Map unavailable')
    const selected = await db
      .prepare(`SELECT f.id,coalesce((SELECT title FROM featureI18n WHERE featureId=f.id ORDER BY locale='en' DESC LIMIT 1),f.id) AS title
      FROM json_each(?) j JOIN feature f ON f.id=j.value
      WHERE f.projectId=? AND f.layerId=? AND NOT f.isArchived AND NOT f.isDraft ORDER BY j.key`)
      .bind(JSON.stringify([...new Set(input.ids)]), input.projectId, input.layerId)
      .all<{ id: string; title: string }>()
    return { map, selected: selected.results }
  },
)

/** Resolve a single saved Event without a date or calendar page limit.
 * @param input Event identity and admin query metadata
 * @returns Calendar-visible summary and permitted venue labels
 */
export const getAdminEvent = guardedQuery(
  z.object({ id: resourceId, meta: z.object({ isAdminRequest: z.boolean() }) }),
  async ({ id }, ctx) => {
    if (ctx.user.isAnonymous || !ctx.isAdminRequest)
      error(403, 'Admin account required')
    const db = ctx.event.locals.platform?.env.DB
    const row = await db
      ?.prepare(`SELECT e.projectId,e.revisionId,e.content,v.id IS NOT NULL AS visible
      FROM event e LEFT JOIN eventPublic v ON v.id=e.id WHERE e.id=?`)
      .bind(id)
      .first<{
        projectId: string
        revisionId: string
        content: string
        visible: number
      }>()
    if (!db || !row) error(404, 'Event unavailable')
    const { manager } = await access(ctx, row.projectId)
    const {
      permissions,
      translations,
      start,
      end,
      type,
      purpose,
      parentId,
      status,
      capacity,
    } = readEvent(row.content)
    if (!manager && !row.visible && !Object.hasOwn(permissions, ctx.userId))
      error(404, 'Event unavailable')
    // The calendar withholds private venue identities from delegated readers.
    const venues =
      manager || row.visible
        ? (
            await db
              .prepare(`SELECT f.id,
      coalesce((SELECT title FROM featureI18n WHERE featureId=f.id ORDER BY locale='en' DESC LIMIT 1),f.id) AS title
      FROM eventFeature ef JOIN feature f ON f.id=ef.featureId WHERE ef.eventId=? AND f.projectId=? ORDER BY title`)
              .bind(id, row.projectId)
              .all<{ id: string; title: string }>()
          ).results
        : []
    const locations =
      manager || row.visible
        ? (
            await db
              .prepare(
                `SELECT v.name,ep.inherited FROM eventPlacement ep JOIN eventVenue v ON v.id=ep.locationId WHERE ep.eventId=? ORDER BY v.name`,
              )
              .bind(id)
              .all<{ name: string; inherited: number }>()
          ).results
        : []
    return {
      locations,
      canManageArtwork: manager && row.projectId !== 'hypeIndex001',
      revisionId: row.revisionId,
      artworkRevisionId: readEvent(row.content).artworkRevisionId,
      projectId: row.projectId,
      translations,
      start,
      end,
      type,
      purpose,
      parentId,
      status,
      capacity,
      venues,
    }
  },
)

// Index submissions • ownership comes from the immutable creation change set.
const indexId = 'hypeIndex001'
const categories = { nightlife: 'hypeNight001', arts: 'hypeArts0001' } as const
const submission = z.strictObject({
  id: resourceId.optional(),
  previousRevisionId: resourceId.nullable(),
  accessMode: eventContent.shape.accessMode,
  capacity: eventContent.shape.capacity,
  status: z.enum(['published', 'draft']).default('published'),
  title: z.string().trim().min(1).max(240),
  description: z.string().max(8000),
  organiser: z.string().trim().min(1).max(200),
  admission: z.string().trim().max(500),
  parentId: resourceId.optional(),
  image: z.url({ protocol: /^https$/ }).optional(),
  locationId: resourceId.optional(),
  category: z.enum(['nightlife', 'arts']),
  start: eventContent.shape.start,
  end: eventContent.shape.end,
})
/** Submit or revise an organiser-owned listing.
 * @param input Public fields only
 * @returns Event identity
 */
export const submitListing = guardedCommand(submission, async (input, ctx) => {
  if (ctx.user.isAnonymous) error(403, 'Sign in to submit')
  const { db, zone } = await access(ctx, indexId)
  const id = input.id ?? crypto.randomUUID()
  if (input.id) await requireOwner(db, id, ctx.userId)
  if (!!input.id !== !!input.previousRevisionId || input.start >= input.end)
    error(400, 'Check dates and revision')
  const type = !input.parentId && input.category === 'arts' ? 'programme' : 'event'
  if (input.parentId) {
    await requireOwner(db, input.parentId, ctx.userId)
    const parent = await current(db, { projectId: indexId, id: input.parentId })
    if (
      parent?.data.type !== 'programme' ||
      ['archived', 'cancelled'].includes(parent.data.status)
    )
      error(409, 'Programme unavailable')
  } else if (!input.locationId) error(400, 'Venue required')
  if (input.id) {
    const old = await current(db, { projectId: indexId, id })
    if (
      !old ||
      old.data.type !== type ||
      old.data.parentId !== (input.parentId ?? null) ||
      old.data.status === 'archived'
    )
      error(409, 'Invalid listing edit')
  }
  const content = eventContent.parse({
    type,
    parentId: input.parentId ?? null,
    status: input.status,
    accessMode: input.accessMode,
    capacity: input.capacity,
    featureIds: [],
    layerIds: input.parentId ? [] : [categories[input.category]],
    locationIds: input.locationId ? [input.locationId] : [],
    organiser: input.organiser,
    admission: input.admission,
    translations: {
      en: { image: input.image, title: input.title, description: input.description },
    },
    start: input.start,
    end: input.end,
  })
  await commit(
    db,
    revisions(
      db,
      indexId,
      ctx.userId,
      input.status === 'draft' ? 'Save draft' : 'Publish listing',
      [
        {
          kind: 'event',
          resourceId: id,
          previousRevisionId: input.previousRevisionId,
          content,
        },
      ],
      zone,
    ),
  )
  return id
})
/** Check the immutable first author before any organiser edit.
 * @param db Request database
 * @param id Listing identity
 * @param actor Signed-in account
 * @returns Nothing on success
 */
async function requireOwner(db: D1Database, id: string, actor: string): Promise<void> {
  if (
    !(await db
      .prepare('SELECT 1 FROM indexOwner WHERE id=? AND owner=?')
      .bind(id, actor)
      .first())
  )
    error(403, 'Listing owner required')
}
/** Publish or cancel an owned listing.
 * @param input Listing and expected head
 * @returns Revision ID
 */
export const changeListingStatus = guardedCommand(
  z.strictObject({
    id: resourceId,
    previousRevisionId: resourceId,
    status: z.enum(['published', 'cancelled']),
  }),
  async (input, ctx) => {
    if (ctx.user.isAnonymous) error(403, 'Sign in to manage listings')
    const { db, zone } = await access(ctx, indexId)
    await requireOwner(db, input.id, ctx.userId)
    const old = await current(db, { id: input.id, projectId: indexId })
    if (
      !old ||
      old.revisionId !== input.previousRevisionId ||
      old.data.status === 'archived'
    )
      error(409, 'Listing changed')
    return (
      await commit(
        db,
        revisions(
          db,
          indexId,
          ctx.userId,
          input.status,
          [
            {
              kind: 'event',
              resourceId: input.id,
              previousRevisionId: old.revisionId,
              content: { ...old.data, status: input.status },
            },
          ],
          zone,
        ),
      )
    )[0]
  },
)
/** Discover public listings and separately return the signed-in account's own listings.
 * @param input Optional category, viewport, time range or detail ID
 * @returns Public fields and owned drafts
 */
export const discoverListings = guardedQuery(
  z.strictObject({
    id: resourceId.optional(),
    category: z.enum(['nightlife', 'arts']).optional(),
    bounds: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
    from: eventContent.shape.start.optional(),
    until: eventContent.shape.end.optional(),
  }),
  async (input, ctx) => {
    const { db, zone } = await access(ctx, indexId)
    const now = localMinute(Date.now(), zone)
    const [west, south, east, north] = input.bounds ?? [-180, -90, 180, 90]
    const actor = ctx.user.isAnonymous ? '' : ctx.userId
    const rows = await db
      .prepare(`SELECT e.id,e.revisionId,e.content,v.name,v.id venue,v.lng,v.lat,l.layerId, o.owner=? mine, pub.id IS NOT NULL visible
 FROM event e JOIN indexOwner o ON o.id=e.id JOIN eventLayer l ON l.eventId=coalesce(e.parentId,e.id) JOIN eventPlacement el ON el.eventId=e.id JOIN eventVenue v ON v.id=el.locationId
 LEFT JOIN eventPublic pub ON pub.id=e.id
 WHERE e.projectId=? AND e.status!='archived'
 AND ((pub.id IS NOT NULL AND coalesce((SELECT end FROM event WHERE id=e.parentId),e.end)>max(?,?) AND coalesce((SELECT start FROM event WHERE id=e.parentId),e.start)<? AND EXISTS(SELECT 1 FROM eventLocation pos JOIN eventVenue pin ON pin.id=pos.locationId WHERE pos.eventId=coalesce(e.parentId,e.id) AND pin.lng BETWEEN ? AND ? AND pin.lat BETWEEN ? AND ?) AND (? IS NULL OR coalesce(e.parentId,e.id)=?) AND (? IS NULL OR l.layerId=?)) OR ? OR o.owner=?)
 ORDER BY e.start,e.id`)
      .bind(
        actor,
        indexId,
        now,
        input.from ?? now,
        input.until ?? '9999-12-31T23:59',
        west,
        east,
        south,
        north,
        input.id ?? null,
        input.id ?? null,
        input.category ?? null,
        input.category ? categories[input.category] : null,
        0,
        actor,
      )
      .all<
        EventRow & {
          name: string
          venue: string
          lng: number
          lat: number
          layerId: string
          mine: number
          visible: number
        }
      >()
    const items = rows.results.map(row => {
      const c = readEvent(row.content)
      return {
        id: row.id,
        revisionId: row.revisionId,
        type: c.type,
        purpose: c.purpose,
        parentId: c.parentId,
        accessMode: c.accessMode ?? 'registration',
        capacity: c.capacity,
        image: c.translations.en?.image,
        override: !!c.locationIds?.length,
        title: c.translations.en?.title ?? '',
        description: c.translations.en?.description ?? '',
        organiser: c.organiser ?? '',
        admission: c.admission ?? '',
        start: c.clock?.start ?? c.start,
        end: c.clock?.end ?? c.end,
        status: c.status,
        locationId: row.venue,
        name: row.name,
        center: [row.lng, row.lat] as [number, number],
        mine: !!row.mine,
        visible: !!row.visible,
        layerId: row.layerId,
      }
    })
    const venues = actor
      ? (
          await db
            .prepare('SELECT id,name FROM eventVenue ORDER BY name')
            .all<{ id: string; name: string }>()
        ).results
      : []
    return {
      account: !!actor,
      venues,
      queue: items.filter(i => i.mine),
      now,
      acts: items.filter(
        i =>
          i.visible &&
          i.parentId &&
          items.some(p => p.id === i.parentId && p.visible && p.end > now),
      ),
      list: items.filter(
        i =>
          !i.parentId &&
          i.visible &&
          i.end > now &&
          (!input.from || i.end > input.from) &&
          (!input.until || i.start < input.until) &&
          (!input.id || i.id === input.id) &&
          (!input.category || i.layerId === categories[input.category]) &&
          i.center[0] >= west &&
          i.center[0] <= east &&
          i.center[1] >= south &&
          i.center[1] <= north,
      ),
    }
  },
)

/** Resolve public edition timetables, including past readings and individual overrides.
 * @param input Project identity
 * @returns Programme summaries and visible stops grouped by edition
 */
export const editionTimetables = guardedQuery(
  projectInput,
  async ({ projectId }, ctx) => {
    const { db, zone } = await access(ctx, projectId)
    // Resolve participation from the schedule. Optional presentation only controls marker geometry.
    const rows = await db
      .prepare(`SELECT DISTINCT e.id,e.start,e.end,e.content,stop.featureId,stop.name,f.lng,f.lat,
 (SELECT fp.value FROM featureProperty fp JOIN property p ON p.id=fp.propertyId
 JOIN projectProperty pp ON pp.projectId=p.projectId AND pp.propertyId=p.id AND pp.isEnabled
 JOIN layerProperty lp ON lp.layerId=stop.layerId AND lp.propertyId=p.id AND lp.isVisible
 WHERE fp.featureId=stop.featureId AND p.projectId=e.projectId AND p.audience='public' AND p.id='Wvsnoy64ilyJ') reader,
 s.content schedule,
 (SELECT json_group_array(json_object('day',o.serviceDay,'key',o.slotKey,'start',o.start,'end',o.end,'visible',v.id IS NOT NULL))
 FROM event o LEFT JOIN eventPublic v ON v.id=o.id WHERE o.scheduleId=s.id) overrides
 FROM programmeStop stop JOIN event e ON e.id=stop.programmeId JOIN eventSchedule s ON s.id=stop.scheduleId
 LEFT JOIN programmeLayer pl ON pl.programmeId=e.id AND pl.layerId=stop.layerId
 LEFT JOIN timedFeature f ON f.layerId=pl.layerId AND f.id=stop.featureId
 WHERE e.projectId=? ORDER BY e.start DESC,stop.name`)
      .bind(projectId)
      .all<
        EventRow & {
          start: string
          end: string
          featureId: string
          name: string
          lng: number | null
          lat: number | null
          reader: string | null
          schedule: string
          overrides: string
        }
      >()
    type Stop = {
      id: string
      name: string
      reader: string | null
      center: [number, number] | null
      times: { start: string; end?: string }[]
    }
    const editions = new Map<
      string,
      {
        id: string
        title: string
        description?: string
        image?: string
        zone: string
        start: string
        stops: Stop[]
      }
    >()
    for (const row of rows.results) {
      const event = readEvent(row.content)
      const schedule = scheduleContent.parse(JSON.parse(row.schedule))
      const overrides: {
        day: string
        key: string
        start: string
        end: string
        visible: number
      }[] = JSON.parse(row.overrides)
      const edition = editions.get(row.id) ?? {
        id: row.id,
        zone,
        start: row.start,
        ...(event.translations.en ?? Object.values(event.translations)[0]),
        stops: [] as Stop[],
      }
      const stop: Stop = edition.stops.find(s => s.id === row.featureId) ?? {
        id: row.featureId,
        name: row.name,
        reader: row.reader,
        center: row.lng === null || row.lat === null ? null : [row.lng, row.lat],
        times: [],
      }
      for (const point of schedule.starts ?? []) {
        if (
          !point.cancelled &&
          !overrides.some(o => o.day === point.day && o.key === point.key)
        )
          stop.times.push({ start: point.start })
      }
      // Replace the original by service identity, including cancellations and unpublished overrides.
      if (!schedule.starts)
        for (
          let date = row.start.slice(0, 10);
          date <= row.end.slice(0, 10);
          date = shiftDay(date, 1)
        ) {
          for (const w of planDay(schedule, date)) {
            if (
              w.start >= row.start &&
              w.end <= row.end &&
              !overrides.some(o => o.day === date && o.key === w.key)
            )
              stop.times.push({ start: w.start, end: w.end })
          }
        }
      for (const o of overrides)
        if (o.visible && o.start >= row.start && o.end <= row.end)
          stop.times.push({ start: o.start, end: o.end })
      stop.times.sort((a, b) => a.start.localeCompare(b.start))
      if (!edition.stops.includes(stop)) edition.stops.push(stop)
      editions.set(row.id, edition)
    }
    return [...editions.values()]
  },
)

/** Read the next 31 Hong Kong service days for visible donor markers.
 * @param input Project and optional donor Feature
 * @returns Standing donor details, open windows and the caller's reservations
 * @remarks No roster data leaves the server.
 */
export const donorPickups = guardedQuery(
  projectInput.extend({ featureId: resourceId.optional() }),
  async (input, ctx) => {
    const { db, zone } = await access(ctx, input.projectId)
    const today = localMinute(Date.now(), zone).slice(0, 10)
    const cutoff = shiftDay(today, 31) + 'T00:00'
    const actor = ctx.user.isAnonymous ? '' : ctx.userId
    const donors = await db
      .prepare(`SELECT f.id,f.name,f.lng,f.lat,i.description instructions,i.displayAddress address
 FROM timedFeature f LEFT JOIN featureI18n i ON i.featureId=f.id AND i.locale='en'
 WHERE f.projectId=? AND f.layerId='1msQMcuqfHrP' AND (? IS NULL OR f.id=?) ORDER BY f.name`)
      .bind(input.projectId, input.featureId ?? null, input.featureId ?? null)
      .all<{
        id: string
        name: string
        lng: number
        lat: number
        instructions: string | null
        address: string | null
      }>()
    type Window = {
      start: string
      end: string
      mine: boolean
      occurrence: OccurrenceRef | null
      id: string | null
      eventRevisionId: string | null
      previousRevisionId: string | null
    }
    const byFeature = new Map(
      donors.results.map(f => [
        f.id,
        { ...f, center: [f.lng, f.lat] as [number, number], windows: [] as Window[] },
      ]),
    )
    if (byFeature.size) {
      // Resolve projections before querying persisted heads. An intervening first claim wins by source key.
      const potential = await availability(
        db,
        { ...input, date: today, zone, pickupDays: 31 },
        false,
      )
      const saved = await db
        .prepare(`SELECT e.id,e.start,e.end,e.revisionId,ef.featureId,e.scheduleId,e.serviceDay,e.slotKey,
 c.id IS NOT NULL claimable, a.claimed mine,a.revisionId prior,
 EXISTS(SELECT 1 FROM eventAttendance x WHERE x.eventId=e.id AND x.claimed) taken
 FROM event e JOIN eventFeature ef ON ef.eventId=e.id LEFT JOIN eventClaimable c ON c.id=e.id
 LEFT JOIN eventAttendance a ON a.eventId=e.id AND a.userId=?
 WHERE e.projectId=? AND e.purpose='pickupWindow' AND (e.serviceDay BETWEEN ? AND ? OR (e.end>? AND e.start<?))
 AND (? IS NULL OR ef.featureId=?)`)
        .bind(
          actor,
          input.projectId,
          shiftDay(today, -1),
          cutoff.slice(0, 10),
          localMinute(Date.now(), zone),
          cutoff,
          input.featureId ?? null,
          input.featureId ?? null,
        )
        .all<{
          id: string
          start: string
          end: string
          revisionId: string
          featureId: string
          scheduleId: string | null
          serviceDay: string
          slotKey: string
          claimable: number
          mine: number
          prior: string | null
          taken: number
        }>()
      const seen = new Set<string>()
      for (const row of saved.results) {
        seen.add([row.scheduleId, row.serviceDay, row.slotKey].join('/'))
        if (row.claimable && row.start < cutoff && (!row.taken || row.mine))
          byFeature.get(row.featureId)?.windows.push({
            start: row.start,
            end: row.end,
            mine: !!row.mine,
            occurrence: null,
            id: row.id,
            eventRevisionId: row.revisionId,
            previousRevisionId: row.prior,
          })
      }
      for (const { data } of potential) {
        const ref = data.source
        if (!seen.has([ref.scheduleId, ref.day, ref.key].join('/')))
          for (const id of data.featureIds)
            byFeature.get(id)?.windows.push({
              start: data.start,
              end: data.end,
              mine: false,
              occurrence: ref,
              id: null,
              eventRevisionId: null,
              previousRevisionId: null,
            })
      }
    }
    return {
      account: !!actor,
      zone,
      donors: [...byFeature.values()].map(d => ({
        ...d,
        windows: d.windows.sort((a, b) => a.start.localeCompare(b.start)),
      })),
    }
  },
)

/** List manager-selectable relationships, independently of ordinary map navigation.
 * @param input Project identity
 * @returns Same-project layers and eligible direct placements
 */
export const eventRelationships = guardedQuery(projectInput, async (input, ctx) => {
  const { db, manager } = await access(ctx, input.projectId)
  if (!manager) error(403, 'Project manager required')
  const layers = await db
    .prepare(`SELECT l.id,l.memberType,coalesce(i.name,l.id) name FROM layer l
 LEFT JOIN layerI18n i ON i.layerId=l.id AND i.locale='en'
 WHERE l.projectId=? AND NOT l.isArchived ORDER BY name`)
    .bind(input.projectId)
    .all<{ id: string; memberType: string; name: string }>()
  const venues = await db
    .prepare('SELECT id,name FROM eventVenue ORDER BY name')
    .all<{ id: string; name: string }>()
  return { layers: layers.results, venues: venues.results }
})

// Free registration • admission scope • waitlists • shared limits
/** Return public session choices and only the caller's own registration state.
 * @param input Project and saved event
 * @returns Eligibility, current registration, and programme sessions
 */
export const registrationOptions = guardedQuery(identity, async (input, ctx) => {
  const { db, manager } = await access(ctx, input.projectId)
  const actor = ctx.user.isAnonymous ? '' : ctx.userId
  const row = await db
    .prepare(`SELECT e.id,e.type,e.mode,e.revisionId,e.capacity,e.programmeId,
 EXISTS(SELECT 1 FROM registrationFull WHERE id=e.id) AS isFull,
 EXISTS(SELECT 1 FROM registrationCovers WHERE eventId=e.id AND userId=?) covered,
 EXISTS(SELECT 1 FROM indexOwner WHERE id=e.id AND owner=?) owned,
 EXISTS(SELECT 1 FROM registrationState WHERE eventId=e.id AND waiting) queued,
 a.revisionId prior,a.claimed,a.waiting
 FROM registrationEvent e JOIN eventClaimable c ON c.id=e.id
 LEFT JOIN registrationState a ON a.eventId=e.id AND a.userId=?
 WHERE e.id=? AND e.projectId=? AND e.purpose IS NULL`)
    .bind(actor, actor, actor, input.id, input.projectId)
    .first<{
      id: string
      type: string
      mode: string
      revisionId: string
      capacity: number | null
      programmeId: string | null
      isFull: number
      covered: number
      owned: number
      queued: number
      prior: string | null
      claimed: number | null
      waiting: number | null
    }>()
  if (!row) return null
  const sessions =
    row.type === 'programme'
      ? (
          await db
            .prepare(`SELECT e.id,e.start,coalesce(json_extract(s.content,'$.translations.en.title'),e.id) title
 FROM registrationEvent e JOIN event s ON s.id=e.id JOIN eventClaimable c ON c.id=e.id WHERE e.programmeId=? AND e.projectId=? ORDER BY e.start,e.id`)
            .bind(input.id, input.projectId)
            .all<{ id: string; start: string; title: string }>()
        ).results
      : []
  return {
    ...row,
    account: !!actor,
    canPromote: !!actor && (manager || !!row.owned),
    sessions,
  }
})
/** Register, join a queue or withdraw. Day passes freeze the matching session identities.
 * @param input Expected heads and optional selections
 * @returns Attendance revision
 */
export const freeRegistration = guardedCommand(
  identity.extend({
    eventRevisionId: resourceId,
    previousRevisionId: resourceId.nullable(),
    action: z.enum(['register', 'wait', 'withdraw']),
    days: z.array(day).max(100).optional(),
    sessions: z.array(resourceId).max(100).optional(),
  }),
  async (input, ctx) => {
    if (ctx.user.isAnonymous) error(403, 'Sign in to register')
    const { db } = await access(ctx, input.projectId)
    const record = await current(db, input)
    if (!record || record.revisionId !== input.eventRevisionId || record.data.purpose)
      error(409, 'Event changed')
    const prior = await db
      .prepare(
        'SELECT a.revisionId,a.claimed,r.waiting,a.hasAttended FROM eventAttendance a JOIN registrationState r ON r.eventId=a.eventId AND r.userId=a.userId WHERE a.eventId=? AND a.userId=?',
      )
      .bind(input.id, ctx.userId)
      .first<{
        revisionId: string
        claimed: number
        waiting: number
        hasAttended: number | null
      }>()
    const withdraw = input.action === 'withdraw'
    if (
      (prior?.revisionId ?? null) !== input.previousRevisionId ||
      withdraw !== !!(prior?.claimed || prior?.waiting) ||
      prior?.hasAttended != null
    )
      error(409, 'Registration changed')
    let sessions: string[] | undefined
    if (input.days || input.sessions) {
      if (
        record.data.type !== 'programme' ||
        withdraw ||
        !!input.days === !!input.sessions
      )
        error(400, 'Select days or sessions')
      // Resolve IDs from public programme members, never from the layer or caller-supplied ancestry.
      const selected = await db
        .prepare(`SELECT e.id,substr(e.start,1,10) day FROM registrationEvent e JOIN eventClaimable v ON v.id=e.id
 WHERE e.programmeId=? AND e.projectId=? AND (e.id IN (SELECT value FROM json_each(?)) OR substr(e.start,1,10) IN (SELECT value FROM json_each(?)))`)
        .bind(
          input.id,
          input.projectId,
          JSON.stringify(input.sessions ?? []),
          JSON.stringify(input.days ?? []),
        )
        .all<{ id: string; day: string }>()
      sessions = selected.results.map(s => s.id)
      if (
        !sessions.length ||
        input.days?.some(d => !selected.results.some(s => s.day === d)) ||
        input.sessions?.some(id => !sessions?.includes(id))
      )
        error(409, 'Invalid registration scope')
    }
    const batch = revisions(db, input.projectId, ctx.userId, input.action, [
      {
        kind: 'attendance',
        resourceId: input.id + ':' + ctx.userId,
        previousRevisionId: input.previousRevisionId,
        content: {
          eventId: input.id,
          eventRevisionId: record.revisionId,
          userId: ctx.userId,
          rank: 0,
          hasAttended: null,
          claimed: input.action === 'register',
          waitlisted: input.action === 'wait',
          outcome: input.action,
          sessions,
          days: input.days,
        },
      },
    ])
    // No promotions on cancellation. A voluntary release advances the oldest eligible waiter.
    if (withdraw && prior?.claimed)
      batch.statements.push(
        db
          .prepare('INSERT INTO registrationPromotion VALUES(?,?)')
          .bind(input.id, batch.changeSetId),
      )
    return (await commit(db, batch))[0]
  },
)
/** Advance the queue after capacity becomes available, without disclosing identities.
 * @param input Event identity
 * @returns Whether an eligible person obtained a seat
 */
export const advanceWaitlist = guardedCommand(identity, async (input, ctx) => {
  if (ctx.user.isAnonymous) error(403, 'Sign in to manage registrations')
  const { db, manager } = await access(ctx, input.projectId)
  if (!(await current(db, input))) error(404, 'Event unavailable')
  if (input.projectId === indexId) await requireOwner(db, input.id, ctx.userId)
  else if (!manager) error(403, 'Project manager required')
  const batch = revisions(db, input.projectId, ctx.userId, 'Advance waitlist', [])
  batch.statements.push(
    db
      .prepare('INSERT INTO registrationPromotion VALUES(?,?)')
      .bind(input.id, batch.changeSetId),
  )
  await commit(db, batch)
  return !!(await db
    .prepare('SELECT 1 FROM eventRevision WHERE changeSetId=?')
    .bind(batch.changeSetId)
    .first())
})
/** Set operational or physical capacity. Physical ceilings affect unrelated projects.
 * @param input Project, target and nonnegative ceiling or null to clear
 * @returns Whether the write succeeded
 */
export const saveSpaceLimit = guardedCommand(
  identity.extend({
    kind: z.enum(['feature', 'location']),
    capacity: z.int().nonnegative().nullable(),
  }),
  async (input, ctx) => {
    const { db, manager } = await access(ctx, input.projectId)
    if (!manager || ctx.user.isAnonymous) error(403, 'Project manager required')
    if (input.kind === 'location' && !ctx.user.superAdmin)
      error(403, 'System administrator required for shared locations')
    const target =
      input.kind === 'location'
        ? 'SELECT id FROM location WHERE id=?'
        : 'SELECT id FROM feature WHERE id=? AND projectId=?'
    const args = input.kind === 'location' ? [input.id] : [input.id, input.projectId]
    const table = input.kind === 'location' ? 'locationCapacity' : 'featureCapacity'
    const column = input.kind === 'location' ? 'locationId' : 'featureId'
    const statement =
      input.capacity === null
        ? db
            .prepare(`DELETE FROM ${table} WHERE ${column} IN (${target})`)
            .bind(...args)
        : db
            .prepare(
              `INSERT INTO ${table}(${column},capacity) SELECT id,? FROM (${target}) WHERE true ON CONFLICT(${column}) DO UPDATE SET capacity=excluded.capacity`,
            )
            .bind(input.capacity, ...args)
    try {
      const result = await statement.run()
      return result.meta.changes > 0
    } catch (cause) {
      if (String(cause).includes('Space capacity exceeded'))
        error(409, 'Existing reservations exceed this limit')
      throw cause
    }
  },
)
