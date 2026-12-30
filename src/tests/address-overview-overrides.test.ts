// TESTS
import { expect, it } from 'vitest'
// ADDRESS
import { emptyFeatureAddress } from '#lib/addresses/featureAddress.js'
import {
  acceptedAddressOverrides,
  showsAddressOverride,
} from '#lib/addresses/overviewOverrides.js'

it('marks only changed components of an accepted position and ignores marker-only changes', () => {
  const source = emptyFeatureAddress().source
  source.rawSource = {
    data: {
      attributes: {
        i18n: { en: { streetName: 'Chancery Lane', buildingNumberExpression: '9' } },
      },
    },
  }
  const effective = structuredClone(source)
  effective.rawSource = {
    data: {
      attributes: {
        i18n: { en: { streetName: 'Chancery Lane', buildingNumberExpression: '10' } },
      },
    },
  }
  const value = {
    address: effective,
    geometry: { type: 'Point' as const, coordinates: [114, 22] as [number, number] },
  }
  const fields = acceptedAddressOverrides(
    { location: { mode: 'override', value } },
    source,
    effective,
  )
  expect(fields.en).toEqual(['buildingNumberExpression'])
  expect(
    acceptedAddressOverrides(
      { location: { mode: 'override', value } },
      effective,
      structuredClone(effective),
    ),
  ).toEqual({})
  expect(acceptedAddressOverrides({}, source, effective)).toEqual({})
})

it('limits dots to displayed locales on linked Features with nonempty overrides', () => {
  const address = emptyFeatureAddress()
  address.overrides.en = { streetName: 'Lane' }
  const rows = [{ tag: 'en' }]
  expect(showsAddressOverride(undefined, address, 'streetName', rows)).toBe(false)
  expect(showsAddressOverride({}, address, 'streetName', rows)).toBe(true)
  expect(showsAddressOverride({}, address, 'streetName', [{ tag: 'zh-Hant' }])).toBe(
    false,
  )
  expect(showsAddressOverride({}, address, 'buildingName', rows)).toBe(false)
})

it('drops inherited streets on relink, preserves genuine differences and resets only the street', async () => {
  const { pruneInheritedStreets } = await import('#lib/addresses/overviewOverrides.js')
  const { resetAddressComponent } = await import('#lib/addresses/addressExpressions.js')
  const address = emptyFeatureAddress()
  address.source.rawSource = {
    data: {
      attributes: {
        i18n: {
          en: { streetName: 'Chancery Lane' },
          'zh-hant': { streetName: '贊善里' },
        },
      },
    },
  }
  address.overrides = {
    en: { streetName: 'Chancery Lane', buildingName: 'Gallery' },
    'zh-hant': { streetName: '修正' },
  }
  const rows = [{ tag: 'en' }]
  expect(showsAddressOverride({}, address, 'streetName', rows)).toBe(true)
  const cleaned = pruneInheritedStreets(address, address.source)
  expect(showsAddressOverride({}, cleaned, 'streetName', rows)).toBe(false)
  expect(cleaned.overrides).toEqual({
    en: { buildingName: 'Gallery' },
    'zh-hant': { streetName: '修正' },
  })
  expect(showsAddressOverride({}, cleaned, 'streetName', [{ tag: 'zh-Hant' }])).toBe(
    true,
  )
  expect(
    showsAddressOverride(
      {},
      resetAddressComponent(cleaned, 'streetName'),
      'streetName',
      [{ tag: 'zh-Hant' }],
    ),
  ).toBe(false)
})

it('marks a blank unit with a local type even when floor and unit text match', async () => {
  const { createLocalLocationAddress } = await import(
    '#lib/addresses/localLocationAddress.js'
  )
  const source = emptyFeatureAddress().source
  source.authored = createLocalLocationAddress()
  source.authored.unit = {
    unitType: 'U',
    unitRef: '',
    floorType: 'G',
    floorRef: '',
    unitPortion: null,
  }
  const address = structuredClone(source)
  address.authored!.unit!.unitType = 'X'
  const value = {
    address,
    geometry: { type: 'Point' as const, coordinates: [114, 22] as [number, number] },
  }
  const fields = acceptedAddressOverrides(
    { location: { mode: 'override', value } },
    source,
    address,
  )
  expect(fields.en).toEqual(['unitExpression'])
})

it('keeps a pending community translation separate from local ownership', async () => {
  const { ownsAddressComponent, addressOriginal } = await import(
    '#lib/bits/patterns/forms/localLocationAddress/originals.js'
  )
  const saved = emptyFeatureAddress()
  const draft = emptyFeatureAddress()
  draft.overrides['zh-hant'] = { premisesName: '元創方' }
  const source = {
    shared: true,
    position: {
      address: saved.source,
      geometry: { type: 'Point' as const, coordinates: [114, 22] as [number, number] },
    },
    acceptedOnly: true,
    addressOwned: true,
  }
  expect(ownsAddressComponent(source, draft, 'zhHant', 'premisesName')).toBe(false)
  expect(addressOriginal(source, draft, 'zhHant', 'premisesName')).toBeUndefined()
  const internal = { ...source, acceptedOnly: false }
  expect(ownsAddressComponent(internal, draft, 'zhHant', 'premisesName')).toBe(true)
  expect(
    ownsAddressComponent(
      { ...source, fields: { 'zh-hant': ['premisesName'] } },
      draft,
      'zhHant',
      'premisesName',
    ),
  ).toBe(true)
})
