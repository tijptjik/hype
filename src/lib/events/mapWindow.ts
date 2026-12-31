export type EventWindow = {
  featureId: string
  dateOnly?: boolean
  start: number
  end: number
}
export type EventPeriod = { from: string; to: string }

/**
 * Match any occurrence, keeping a feature once even across multiple matching slots.
 * @param windows - Authorised occurrence instants in epoch seconds.
 * @param period - Optional local minutes in Hong Kong time.
 * @returns Matching IDs, or undefined when the filter is clear.
 * @remarks Intervals are half-open so adjacent slots do not overlap.
 */
export function matchingEventFeatures(
  windows: EventWindow[],
  period: EventPeriod,
): string[] | undefined {
  if (!period.from && !period.to) return undefined
  return [
    ...new Set(windows.filter(row => overlaps(row, period)).map(row => row.featureId)),
  ].sort()
}

/** Test a half-open Hong Kong wall-clock period against a UTC occurrence. */
function overlaps(
  row: Pick<EventWindow, 'start' | 'end'>,
  period: EventPeriod,
): boolean {
  const from = period.from ? Date.parse(period.from + '+08:00') / 1000 : -Infinity
  const to = period.to ? Date.parse(period.to + '+08:00') / 1000 : Infinity
  return row.start < to && row.end > from
}

/** Public Index layers with their own venue markers rather than Feature records. */
export const listingLayers = ['hypeNight001', 'hypeArts0001']
export type ListingWindow = {
  id: string
  dateOnly?: boolean
  venue: string
  name: string
  lng: number
  lat: number
  start: number
  end: number
}

/**
 * Return one marker per listing and venue when any actual slot overlaps.
 * @param slots - Public Index placements including acts.
 * @param period - Applied Hong Kong local period.
 * @returns Filtered placements without duplicate markers for consecutive acts.
 */
export function matchingListings(
  slots: ListingWindow[],
  period: EventPeriod,
): ListingWindow[] {
  const active = new Map<string, ListingWindow>()
  for (const slot of slots) {
    if (overlaps(slot, period)) active.set(JSON.stringify([slot.id, slot.venue]), slot)
  }
  return [...active.values()]
}

/**
 * @param rows - All selected Feature and listing occurrences.
 * @returns HKT picker defaults with inclusive dates for all-day programmes.
 */
export function eventBounds(
  rows: Pick<EventWindow, 'start' | 'end' | 'dateOnly'>[],
): EventPeriod & { timed: boolean } {
  const timed = rows.some(row => !row.dateOnly)
  if (!rows.length) return { from: '', to: '', timed }
  let start = Infinity,
    end = -Infinity
  for (const row of rows) {
    start = Math.min(start, row.start)
    end = Math.max(end, row.end)
  }
  const local = (seconds: number) =>
    new Date((seconds + 28800) * 1000).toISOString().slice(0, timed ? 16 : 10)
  return { from: local(start), to: local(timed ? end : end - 1), timed }
}

/**
 * @param value - Picker values in HKT, including the last displayed day.
 * @returns A half-open period for matching actual occurrences.
 */
export function eventInterval(value: EventPeriod): EventPeriod {
  if (value.to.length !== 10) return value
  const tomorrow = new Date(Date.parse(value.to + 'T00:00Z') + 86400000)
  return { from: value.from + 'T00:00', to: tomorrow.toISOString().slice(0, 16) }
}

/**
 * Build the two clock columns for one end of the selected range.
 * @param rows - Scheduled Feature and listing occurrences, independent of map filters.
 * @param value - Current HKT date and time for this endpoint.
 * @returns Scheduled hours and quarter hours plus that day's actual minute offsets.
 * @remarks Endpoints are selectable even at exact hour boundaries. An unscheduled
 * day can still be used as a range boundary, so allow every hour on that day.
 */
export function eventClockOptions(
  rows: Pick<EventWindow, 'start' | 'end' | 'dateOnly'>[],
  value: string,
): { hours: number[]; minutes: number[] } {
  const midnight = Date.parse(`${value.slice(0, 10)}T00:00+08:00`) / 1000
  const hours = new Set<number>()
  const minutes = new Set([0, 15, 30, 45, Number(value.slice(14, 16))])
  for (const row of rows) {
    if (row.dateOnly) continue
    const start = row.start - midnight
    const end = row.end - midnight
    if (start >= 86400 || end < 0) continue
    // Clip each occurrence separately to avoid filling gaps between performances.
    const first = Math.max(0, Math.floor(start / 3600))
    const last = Math.min(23, Math.floor(end / 3600))
    for (let hour = first; hour <= last; hour++) hours.add(hour)
    if (start >= 0) minutes.add(Math.floor(start / 60) % 60)
    if (end < 86400) minutes.add(Math.floor(end / 60) % 60)
  }
  return {
    hours: hours.size
      ? [...hours].sort((a, b) => a - b)
      : Array.from({ length: 24 }, (_, i) => i),
    minutes: [...minutes].sort((a, b) => a - b),
  }
}
