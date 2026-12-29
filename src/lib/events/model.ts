// VALIDATION
import { z } from 'zod'

// Event identities and editable content • schedule rules • occurrence planning
export const resourceId = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[\w-]+$/)
export const day = z.iso.date()
export const occurrenceRef = z.strictObject({
  scheduleId: resourceId,
  revisionId: resourceId,
  day,
  key: resourceId,
})
export type OccurrenceRef = z.output<typeof occurrenceRef>
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const instant = z
  .string()
  .refine(
    s =>
      day.safeParse(s.slice(0, 10)).success &&
      s[10] === 'T' &&
      clock.safeParse(s.slice(11)).success,
  )
const locale = z.string().regex(/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/)
const labels = z.record(locale, z.string().trim().min(1).max(240))
const translations = z
  .record(
    locale,
    z.strictObject({
      title: z.string().trim().min(1).max(240),
      description: z.string().max(8000).optional(),
      image: z
        .url({ protocol: /^https$/ })
        .max(2048)
        .optional(),
      alt: z.string().max(300).optional(),
    }),
  )
  .refine(t => Object.keys(t).length > 0 && Object.keys(t).length <= 20)
const value = z.discriminatedUnion('dataType', [
  z.strictObject({ dataType: z.literal('text'), value: z.string().max(4000) }),
  z.strictObject({ dataType: z.literal('number'), value: z.number() }),
  z.strictObject({ dataType: z.literal('boolean'), value: z.boolean() }),
  z.strictObject({
    dataType: z.literal('link'),
    value: z.url({ protocol: /^https?$/ }),
  }),
  z.strictObject({ dataType: z.literal('date'), value: day }),
  z.strictObject({
    dataType: z.literal('dateRange'),
    value: z.tuple([day, day]).refine(([a, b]) => a <= b),
  }),
  z.strictObject({ dataType: z.literal('timeRange'), value: z.tuple([clock, clock]) }),
])
const features = z
  .array(resourceId)
  .max(100)
  .refine(ids => new Set(ids).size === ids.length)
const status = z.enum(['draft', 'published', 'cancelled', 'archived'])
const common = {
  featureIds: features,
  translations,
  exclusive: z.boolean().nullable().default(null),
  capacity: z.int().positive().nullable().default(null),
  permissions: z
    .record(resourceId, z.enum(['editor', 'publisher', 'steward']))
    .default({}),
}
export const eventContent = z
  .strictObject({
    ...common,
    accessMode: z
      .enum(['walkIn', 'registration', 'included', 'reservation'])
      .optional(),
    dateOnly: z.boolean().optional(),
    timeZone: z.string().max(80).refine(validZone).optional(),
    artworkRevisionId: resourceId.optional(),
    micrositeTemplate: z.enum(['general', 'books']).optional(),
    programmeLayerIds: features.default([]),
    layerIds: features.default([]),
    locationIds: features.default([]),
    organiser: z.string().trim().max(200).optional(),
    admission: z.string().trim().max(500).optional(),
    type: z.enum(['event', 'programme']),
    purpose: z.enum(['pickupWindow', 'dropoffWindow']).nullable().default(null),
    parentId: resourceId.nullable().default(null),
    status,
    start: instant,
    end: instant,
    properties: z.record(resourceId, value).default({}),
    expectedAmount: z.int().nonnegative().nullable().default(null),
    collectedAmount: z.int().nonnegative().nullable().default(null),
  })
  .refine(
    e =>
      e.start < e.end &&
      (!e.micrositeTemplate || e.type === 'programme') &&
      (!e.accessMode ||
        e.accessMode === 'registration' ||
        (!e.purpose && (e.accessMode === 'walkIn' || !!e.parentId))) &&
      (e.type === 'event' || (!e.parentId && !e.purpose)) &&
      (e.purpose !== 'pickupWindow' || (e.capacity === 1 && e.featureIds.length > 0)) &&
      (e.purpose !== 'dropoffWindow' ||
        (e.capacity === null && e.featureIds.length > 0)) &&
      (e.purpose === 'pickupWindow' ||
        (e.expectedAmount === null && e.collectedAmount === null)),
    'Check the time range, programme parent, venue, quantities and capacity',
  )
export type EventContent = z.output<typeof eventContent>

const segment = z
  .strictObject({
    key: resourceId,
    from: clock,
    until: clock,
    untilDayOffset: z.union([z.literal(0), z.literal(1)]).default(0),
  })
  .refine(s => s.untilDayOffset === 1 || s.from < s.until)
const windows = z
  .array(segment)
  .max(16)
  .refine(w => new Set(w.map(s => s.key)).size === w.length)
const rule = z
  .strictObject({
    kind: z.enum(['weekly', 'nthWeekday', 'publicHoliday']),
    weekday: z.int().min(1).max(7).optional(),
    nth: z.union([z.literal(-1), z.int().min(1).max(5)]).optional(),
    from: day.optional(),
    until: day.optional(),
    priority: z.int().default(0),
    labels: labels.optional(),
    windows,
  })
  .refine(
    r =>
      (r.kind === 'publicHoliday') === (r.weekday === undefined) &&
      (r.kind === 'nthWeekday') === (r.nth !== undefined) &&
      (!r.from || !r.until || r.from <= r.until),
  )
export const scheduleContent = z
  .strictObject({
    ...common,
    programmeId: resourceId.optional(),
    starts: z
      .array(
        z.strictObject({
          key: resourceId,
          day,
          start: instant,
          cancelled: z.boolean().optional(),
        }),
      )
      .max(100)
      .refine(rows => new Set(rows.map(r => r.day + '/' + r.key)).size === rows.length)
      .optional(),
    active: z.boolean(),
    publish: z.boolean(),
    purpose: z.enum(['openingHours', 'pickupWindow', 'dropoffWindow', 'event']),
    locationId: resourceId.optional(),
    osmOpeningHours: z.string().max(2048).optional(),
    rules: z.array(rule).max(100),
    holidays: z.array(day).max(1000).default([]),
    exceptions: z
      .record(day, z.strictObject({ labels: labels.optional(), windows }))
      .default({}),
  })
  .refine(
    s =>
      !s.starts ||
      (s.purpose === 'event' &&
        !!s.programmeId &&
        !s.rules.length &&
        !Object.keys(s.exceptions).length),
  )
  .refine(s =>
    s.purpose === 'openingHours'
      ? !!s.locationId && !s.featureIds.length
      : !s.locationId && s.featureIds.length > 0,
  )
export type Schedule = z.output<typeof scheduleContent>
export const policyContent = z.strictObject({
  scope: z.enum(['project', 'layer', 'feature']),
  ownerId: resourceId,
  exclusive: z.boolean().nullable(),
})
export const attendanceContent = z.strictObject({
  eventId: resourceId,
  userId: resourceId,
  claimed: z.boolean(),
  rank: z.int().nonnegative(),
  hasAttended: z.boolean().nullable(),
})

/** Shift a calendar day without host timezone conversion.
 * @param date ISO local day
 * @param n Number of days
 * @returns Shifted ISO day
 */
export function shiftDay(date: string, n: number): string {
  return new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10)
}
export const defaultZone = 'Asia/Hong_Kong'
const formats = new Map<string, Intl.DateTimeFormat>()
/** @param timeZone IANA zone
 * @returns Whether the runtime recognizes the named zone
 */
function validZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone })
    return !/^[+-]/.test(timeZone)
  } catch {
    return false
  }
}
/** @param now UTC epoch milliseconds
 * @param timeZone Project or event zone
 * @returns Local ISO minute independent of the browser or server zone
 */
export function localMinute(now = Date.now(), timeZone = defaultZone): string {
  let fmt = formats.get(timeZone)
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('sv-SE', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
    formats.set(timeZone, fmt)
  }
  return fmt.format(now).replace(' ', 'T')
}
/** @param value Local wall time
 * @param zone Named time zone
 * @returns Unix seconds. Choose the earlier repeated minute and reject skipped minutes.
 */
export function utcSecond(value: string, zone = defaultZone): number {
  const wall = Date.parse(value + 'Z')
  for (const sample of [wall - 86400000, wall + 86400000]) {
    const candidate = wall - (Date.parse(localMinute(sample, zone) + 'Z') - sample)
    if (localMinute(candidate, zone) === value) return candidate / 1000
  }
  throw new Error('Invalid local time')
}
/** @param data Authored event
 * @param zone Project zone
 * @returns Comparable instants and corresponding calendar minutes
 */
export function projectClock(
  data: Pick<EventContent, 'start' | 'end' | 'timeZone'>,
  zone = defaultZone,
) {
  const startUtc = utcSecond(data.start, data.timeZone ?? zone)
  const endUtc = utcSecond(data.end, data.timeZone ?? zone)
  if (startUtc >= endUtc) throw new Error('Invalid local time')
  return {
    startUtc,
    endUtc,
    start: localMinute(startUtc * 1000, zone),
    end: localMinute(endUtc * 1000, zone),
  }
}
/** Resolve one local service day. Empty windows close it; tied contradictory rules fail closed.
 * @param s Validated schedule
 * @param date Local day
 * @returns Stable slots, independent of edited times
 */
export function planDay(
  s: Schedule,
  date: string,
): { key: string; start: string; end: string }[] {
  if (!s.active) return []
  const d = new Date(day.parse(date))
  const weekday = d.getUTCDay() || 7
  const matches = s.rules
    .filter(r => {
      if ((r.from && date < r.from) || (r.until && date > r.until)) return false
      if (r.kind === 'publicHoliday') return s.holidays.includes(date)
      if (r.weekday !== weekday) return false
      return (
        r.kind === 'weekly' ||
        (r.nth === -1
          ? shiftDay(date, 7).slice(0, 7) !== date.slice(0, 7)
          : Math.ceil(d.getUTCDate() / 7) === r.nth)
      )
    })
    .sort(
      (a, b) =>
        b.priority - a.priority ||
        Number(b.kind === 'publicHoliday') - Number(a.kind === 'publicHoliday'),
    )
  const first = matches[0]
  const exception = s.exceptions[date]
  if (
    !exception &&
    first &&
    matches.some(
      r =>
        r.priority === first.priority &&
        (r.kind === 'publicHoliday') === (first.kind === 'publicHoliday') &&
        JSON.stringify(r.windows) !== JSON.stringify(first.windows),
    )
  )
    throw new Error('Ambiguous schedule on ' + date)
  return (exception?.windows ?? first?.windows ?? []).map(w => ({
    key: w.key,
    start: date + 'T' + w.from,
    end: shiftDay(date, w.untilDayOffset) + 'T' + w.until,
  }))
}
