export type EventWindow = { featureId: string; start: number; end: number }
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
