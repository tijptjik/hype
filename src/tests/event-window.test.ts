import { expect, it } from 'vitest'
import { matchingEventFeatures } from '#lib/events/mapWindow.js'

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
