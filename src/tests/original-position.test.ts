// TESTING
import { it, expect } from 'vitest'
// ADDRESS
import { originalPosition } from '#lib/addresses/originalPosition.js'
import { emptyFeatureAddress } from '#lib/addresses/featureAddress.js'
import { addressComponentValue } from '#lib/addresses/presentation.js'
it('projects a supplied legacy street number without returning raw publisher data', () => {
  const before = emptyFeatureAddress()
  before.source.fallbackDisplay.en = '10 Chancery Ln'
  before.source.rawSource = { private: true }
  before.source = originalPosition({
    address: before.source,
    geometry: { type: 'Point', coordinates: [114, 22] },
  }).address
  expect(before.source.rawSource).toEqual({})
  expect(addressComponentValue(before, 'en', 'buildingNumberExpression')).toBe('10')
})
