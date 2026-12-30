// TESTS
import { expect, it } from 'vitest'
// LOCATIONS
import { reselectLocation } from '#lib/locations/reselect.js'

const identity = { locationId: 'library' }
const accepted = {
  ...identity,
  version: 'saved',
  canRelease: true,
  overrideFields: ['location', 'phoneNumber'],
  occupancyRevisionId: null,
  addressRevisionId: null,
}

it('stages inheritance once without submitting the selected snapshot or changing the title', () => {
  expect(reselectLocation(accepted, identity)).toEqual({
    expectedRevision: 'saved',
    associationOnly: true,
    address: true,
    phoneNumber: true,
    location: false,
    names: [],
  })
})

it('preserves the accepted period and leaves already inherited fields alone', () => {
  const reset = reselectLocation(
    { ...accepted, occupancyRevisionId: 'former' },
    identity,
  )
  expect(reset?.address).toBeUndefined()
  expect(reset?.phoneNumber).toBe(true)
  expect(reselectLocation({ ...accepted, overrideFields: [] }, identity)).toBeNull()
  expect(reselectLocation({ ...accepted, canRelease: false }, identity)).toBeNull()
})

it('leaves replacements and area changes on the normal linking path', () => {
  expect(reselectLocation(accepted, { locationId: 'other' })).toBeUndefined()
  expect(reselectLocation(accepted, { ...identity, areaIds: ['room'] })).toBeUndefined()
  expect(reselectLocation(accepted)).toBeUndefined()
})
