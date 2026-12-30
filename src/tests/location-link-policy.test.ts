// TESTS
import { expect, it } from 'vitest'
// DOMAIN
import {
  adoptionPolicy,
  customizedSections,
  projectIncoming,
  incomingOverrides,
  linkPolicy,
} from '#lib/locations/linkPolicy.js'
import {
  DEFAULT_PROJECT_LOCATION_POLICY,
  locationRulesForOrigin,
  type FeatureLocationOverrides,
  type LocationFacts,
} from '#lib/locations/model.js'
import { addressContent } from '#lib/locations/adoption.js'
import { evaluateLocationAdoption } from '#lib/locations/policy.js'
import { emptyFeatureAddress } from '#lib/addresses/featureAddress.js'
import { createLocalLocationAddress } from '#lib/addresses/localLocationAddress.js'

function venue(street: string, unit: string, lon: number): LocationFacts {
  const authored = createLocalLocationAddress({ en: '' })
  authored.i18n.en = { ...authored.i18n.en, streetName: street }
  authored.unit = {
    unitType: 'S',
    unitRef: unit,
    floorType: 'X',
    floorRef: '',
    unitPortion: null,
  }
  return {
    names: { en: street },
    brands: [],
    phoneNumber: [],
    location: {
      geometry: { type: 'Point', coordinates: [lon, 22] },
      address: { ...emptyFeatureAddress().source, authored },
    },
  }
}
const prior = venue('Old', 'G07', 114)
const local = venue('Private', 'G08', 114.01)
const next = venue('Hollywood Road', 'G09', 114.02)
const edits: FeatureLocationOverrides = {
  location: { mode: 'override', value: local.location },
  names: { en: { mode: 'clear' }, 'zh-Hant': { mode: 'override', value: '書店' } },
}

it('inherits changes live, even when parent sources are unified', () => {
  const custom = linkPolicy({
    community: { address: 'follow' },
    saanseoi: {},
  })
  expect(custom).toEqual({ community: { address: 'follow' } })
  const parent = {
    ...DEFAULT_PROJECT_LOCATION_POLICY,
    address: 'review' as const,
    unit: 'review' as const,
    sameSources: true,
  }
  const effective = adoptionPolicy(parent, custom)
  expect(locationRulesForOrigin(effective, 'community')).toMatchObject({
    address: 'follow',
    unit: 'review',
  })
  expect(locationRulesForOrigin(effective, 'saanseoi')).toMatchObject({
    address: 'review',
  })
  expect(adoptionPolicy({ ...parent, unit: 'follow' }, custom).community?.unit).toBe(
    'follow',
  )
  expect(() =>
    linkPolicy({
      community: { coordinates: { mode: 'withinDistance', maxMetres: -1 } },
    }),
  ).toThrow()
  expect(() =>
    linkPolicy({ community: { defaultSaveDestination: 'internal' } }),
  ).toThrow()
})

it('keeps existing edits until explicit consent and preserves unrelated translations', () => {
  expect(incomingOverrides(edits, prior, next).overrides).toEqual(edits)
  const changed = incomingOverrides(edits, prior, next, {
    address: 'replace',
    unit: 'fixed',
    coordinates: { mode: 'fixed' },
    establishment: 'replace',
  }).overrides
  expect(changed.location).toMatchObject({
    value: {
      geometry: local.location.geometry,
      address: {
        authored: {
          i18n: { en: { streetName: 'Hollywood Road' } },
          unit: { unitRef: 'G08' },
        },
      },
    },
  })
  expect(changed.names).toEqual({ 'zh-Hant': edits.names?.['zh-Hant'] })
  expect(
    incomingOverrides(edits, prior, prior, { address: 'follow' }).overrides,
  ).toEqual(edits)
  expect(
    incomingOverrides(edits, prior, next, {
      unit: 'replace',
      coordinates: { mode: 'replace' },
    }).overrides.location,
  ).toMatchObject({
    scope: 'address',
    value: {
      address: {
        authored: { i18n: { en: { streetName: 'Private' } }, unit: { unitRef: 'G09' } },
      },
    },
  })
})

it('models an address-only Bookazine customization independently from the community marker', () => {
  const address = venue('Block 03, Barrack Block', 'G07', 114)
  const pinned: FeatureLocationOverrides = {
    location: { mode: 'override', scope: 'address', value: address.location },
  }
  expect(customizedSections(pinned, prior.location)).toEqual(['address'])
  const kept = incomingOverrides(pinned, prior, next, {
    address: 'fixed',
    coordinates: { mode: 'follow' },
  })
  expect(kept.overrides.location).toMatchObject({
    scope: 'address',
    value: {
      geometry: next.location.geometry,
      address: { authored: { unit: { unitRef: 'G09' } } },
    },
  })
  expect(
    incomingOverrides(pinned, prior, next, { address: 'replace' }).overrides.location,
  ).toBeUndefined()
})

it('keeps ignored source values separate from overrides in a mixed revision', () => {
  const before = { ...prior, websites: ['https://old.test'] }
  const after = { ...next, websites: ['https://new.test'] }
  const rules = {
    establishment: 'fixed',
    address: 'fixed',
    unit: 'follow',
    communications: 'replace',
  } as const
  const projection = projectIncoming(before, after, rules)
  expect(projection.facts.names).toEqual(prior.names)
  expect(projection.facts.location.address.authored?.unit?.unitRef).toBe('G09')
  expect(projection.facts.location.geometry).toEqual(next.location.geometry)
  expect(projection.retainedFacts).toEqual({ names: { value: prior.names } })
  const local = { websites: { mode: 'clear' }, emails: { mode: 'clear' } } as const
  expect(incomingOverrides(local, before, after, rules).overrides).toEqual({
    emails: local.emails,
  })
  expect(
    incomingOverrides(local, before, after, { communications: 'follow' }).overrides,
  ).toEqual(local)
})

it('drops retired link rules without creating phantom custom policies', () => {
  expect(
    linkPolicy({
      community: { acceptUnresolved: true, acceptMissing: true, relocation: 'follow' },
    }),
  ).toEqual({})
  expect(
    linkPolicy({
      saanseoi: { acceptUnresolved: false, acceptMissing: false },
      community: { acceptUnresolved: true, address: 'review' },
    }),
  ).toEqual({ community: { address: 'review' } })
})

it('reviews a block added to the same street despite legacy empty-field consent', () => {
  const before = prior.location
  const after = structuredClone(before)
  Object.assign(after.address.authored!.i18n.en, { blockRef: '03', blockType: 'Block' })
  const addressChanged =
    JSON.stringify(addressContent(before.address)) !==
    JSON.stringify(addressContent(after.address))
  expect(
    evaluateLocationAdoption(
      {
        before,
        after,
        addressChanged,
        unitChanged: false,
        establishmentChanged: false,
      },
      { ...DEFAULT_PROJECT_LOCATION_POLICY, acceptMissing: true },
    ).reasons,
  ).toEqual(['address'])
})
it('combines distance, address and unit review reasons', () => {
  const evidence = {
    origin: 'community' as const,
    before: prior.location,
    after: {
      ...next.location,
      address: { ...next.location.address, status: 'resolved' as const },
    },
    addressChanged: true,
    unitChanged: true,
    establishmentChanged: false,
  }
  const policy = adoptionPolicy(DEFAULT_PROJECT_LOCATION_POLICY, {
    community: {
      address: 'review',
      unit: 'review',
      coordinates: { mode: 'withinDistance', maxMetres: 10 },
    },
  })
  expect(evaluateLocationAdoption(evidence, policy).reasons).toEqual([
    'coordinates',
    'address',
    'unit',
  ])
})
