import { expect, it } from 'vitest'
import {
  eventBounds,
  eventClockOptions,
  eventInterval,
  matchingEventFeatures,
} from '#lib/events/mapWindow.js'

it('matches direct and repeated slots in Hong Kong time without filling gaps', () => {
  const local = (clock: string) => '2027-02-20T' + clock
  const seconds = (clock: string) => Date.parse(local(clock) + '+08:00') / 1000
  const windows = [
    { featureId: 'direct', start: seconds('18:15'), end: seconds('18:30') },
    { featureId: 'group', start: seconds('18:00'), end: seconds('18:15') },
    { featureId: 'group', start: seconds('18:30'), end: seconds('18:45') },
  ]
  const match = (from: string, to: string) =>
    matchingEventFeatures(windows, { from: from && local(from), to: to && local(to) })
  expect(match('18:15', '18:30')).toEqual(['direct'])
  expect(match('18:29', '18:31')).toEqual(['direct', 'group'])
  expect(match('', '18:12')).toEqual(['group'])
  expect(match('18:31', '')).toEqual(['group'])
  expect(match('18:45', '')).toEqual([])
  expect(match('', '')).toBeUndefined()
})

it('matches a direct listing or any act at its actual venue, excluding gaps', async () => {
  const { matchingListings } = await import('#lib/events/mapWindow.js')
  const slot = {
    id: 'listing',
    venue: 'venue',
    name: 'Venue',
    lng: 114,
    lat: 22,
    start: 0,
    end: 60,
  }
  const rows = [
    slot,
    { ...slot, start: 120, end: 180 },
    { ...slot, id: 'direct', start: 60, end: 120 },
  ]
  expect(
    matchingListings(rows, { from: '1970-01-01T08:01', to: '1970-01-01T08:02' }).map(
      row => row.id,
    ),
  ).toEqual(['direct'])
  expect(matchingListings(rows, { from: '', to: '' })).toHaveLength(2)
})

it('uses inclusive HKT dates for all-day events and restores the exclusive end', () => {
  const start = Date.parse('2028-02-28T16:00Z') / 1000
  const row = { start, end: start + 86400, dateOnly: true }
  const bounds = eventBounds([row])
  expect(bounds).toEqual({ from: '2028-02-29', to: '2028-02-29', timed: false })
  expect(eventInterval(bounds)).toEqual({
    from: '2028-02-29T00:00',
    to: '2028-03-01T00:00',
  })
  expect(eventBounds([row, { ...row, end: start + 172800 }]).to).toBe('2028-03-01')
})

it('retains minute precision for timed and mixed programmes', () => {
  const start = Date.parse('2027-02-20T10:00Z') / 1000
  const slot = { start, end: start + 15000 }
  expect(eventBounds([])).toEqual({ from: '', to: '', timed: false })
  expect(eventBounds([slot])).toEqual({
    from: '2027-02-20T18:00',
    to: '2027-02-20T22:10',
    timed: true,
  })
  const mixed = eventBounds([
    slot,
    { start: start + 21600, end: start + 108000, dateOnly: true },
  ])
  expect(mixed).toEqual({
    from: '2027-02-20T18:00',
    to: '2027-02-22T00:00',
    timed: true,
  })
  expect(eventInterval(mixed)).toEqual(mixed)
})

it('limits hours to actual slots and includes both start and end minute offsets', () => {
  const day = Date.parse('2027-02-20T00:00+08:00') / 1000
  const slots = [
    { start: day + 22 * 3600, end: day + 22 * 3600 + 600 },
    { start: day + 18 * 3600 + 300, end: day + 19 * 3600 },
    { start: day, end: day + 86400, dateOnly: true },
  ]
  expect(eventClockOptions(slots, '2027-02-20T18:05')).toEqual({
    hours: [18, 19, 22],
    minutes: [0, 5, 10, 15, 30, 45],
  })
})

it('clips overnight slots to each local day and retains the selected minute across dates', () => {
  const midnight = Date.parse('2027-02-21T00:00+08:00') / 1000
  const rows = [{ start: midnight - 1200, end: midnight + 4200 }]
  expect(eventClockOptions(rows, '2027-02-20T23:40')).toEqual({
    hours: [23],
    minutes: [0, 15, 30, 40, 45],
  })
  expect(eventClockOptions(rows, '2027-02-21T00:25')).toEqual({
    hours: [0, 1],
    minutes: [0, 10, 15, 25, 30, 45],
  })
  const empty = eventClockOptions(rows, '2027-02-22T01:10')
  expect(empty.hours).toHaveLength(24)
  expect(empty.minutes).toEqual([0, 10, 15, 30, 45])
})
