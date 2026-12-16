import { expect, test } from 'bun:test'
import { emptyFeatureAddress } from '../../src/lib/addresses/featureAddress'
import { createLocalLocationAddress } from '../../src/lib/addresses/localLocationAddress'
import {
  buildingPartAddress,
  buildingPartDisplay,
} from '../../src/lib/locations/buildingPartDisplay'
import type { LocationResource } from '../../src/lib/locations/resource'

const part = {
  kind: 'building_part',
  facts: { names: { en: 'KOT 17' }, location: { address: { fallbackDisplay: {} } } },
  parentLocation: {
    id: 'station',
    names: { en: 'Kowloon Tong MTR', 'zh-hant': '九龍塘' },
    displayAddress: {},
  },
} as unknown as LocationResource

test('building-part display uses explicit parent, localizes and preserves retained facts', () => {
  const original = JSON.stringify(part)
  expect(buildingPartDisplay(part)).toEqual({
    en: 'KOT 17, Kowloon Tong MTR',
    'zh-hant': 'KOT 17, 九龍塘',
  })
  expect(JSON.stringify(part)).toBe(original)
  expect(buildingPartDisplay({ ...part, parentLocation: null })).toEqual({})
  expect(buildingPartDisplay({ ...part, kind: 'establishment' })).toEqual({})
})

test('parent display address is preferred and existing part display text wins', () => {
  const p = structuredClone(part)
  p.parentLocation!.displayAddress.en = 'Kowloon Tong Station, Suffolk Road'
  expect(buildingPartDisplay(p).en).toBe('KOT 17, Kowloon Tong Station, Suffolk Road')
  p.facts!.location.address.fallbackDisplay = { en: 'Authored location' }
  expect(buildingPartDisplay(p).en).toBe('Authored location')
})

test('a room inherits building components only in the absence of its own source', () => {
  const source = emptyFeatureAddress()
  const addressContent = createLocalLocationAddress({ en: '30 Nga Tsin Wai Road' })
  addressContent.i18n.en.streetName = 'Nga Tsin Wai Road'
  const parent = { ...part.parentLocation!, addressContent }
  const inherited = buildingPartAddress(source, { en: 'Flat B' }, parent)
  expect(inherited.source.authored?.i18n.en.streetName).toBe('Nga Tsin Wai Road')
  expect(source.source.authored).toBeUndefined()

  source.source.authored = createLocalLocationAddress({ en: 'Side entrance' })
  expect(buildingPartAddress(source, { en: 'Flat B' }, parent).source.authored).toEqual(
    source.source.authored,
  )
})
