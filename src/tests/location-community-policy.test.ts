import { describe, expect, test } from 'vitest'
import {
  DEFAULT_PROJECT_LOCATION_POLICY,
  ProjectLocationPolicySchema,
  locationRulesForOrigin,
} from '../lib/locations/model'
import { evaluateLocationAdoption } from '../lib/locations/policy'
import { fillsMissingLocationValue } from '../lib/locations/missingValue'
import {
  createLocationFactsSnapshot,
  readLocationFacts,
} from '../lib/locations/factsSnapshot'
import { applyFeatureLocationEdits } from '../lib/locations/edits'
import { seedCurationNames } from '../lib/locations/curationIdentity'
import { resolveFeatureLocation } from '../lib/locations/resolve'

const location = {
  geometry: { type: 'Point' as const, coordinates: [114, 22] as [number, number] },
  address: {
    status: 'unresolved' as const,
    address2dId: null,
    address3dId: null,
    address3dUnitId: null,
    snapshotId: null,
    rawSource: {},
    fallbackDisplay: {},
  },
}
const evidence = {
  before: location,
  after: location,
  addressChanged: false,
  unitChanged: false,
  establishmentChanged: false,
  origin: 'community' as const,
}

describe('community Location policy', () => {
  test('follows community changes independently of SaanSeoi unless explicitly tied', () => {
    const changed = {
      ...evidence,
      after: {
        ...location,
        geometry: { ...location.geometry, coordinates: [115, 23] as [number, number] },
      },
      establishmentChanged: true,
      addressChanged: true,
      unitChanged: true,
      communicationsChanged: true,
    }
    expect(evaluateLocationAdoption(changed)).toMatchObject({
      facts: 'adopt',
      location: 'adopt',
    })
    expect(
      locationRulesForOrigin(DEFAULT_PROJECT_LOCATION_POLICY, 'community').relocation,
    ).toBe('follow')
    const upstream = evaluateLocationAdoption({ ...changed, origin: 'saanseoi' })
    expect(upstream.reasons).toEqual([])
    expect(
      locationRulesForOrigin(DEFAULT_PROJECT_LOCATION_POLICY, 'community')
        .communications,
    ).toBe('replace')
    const tied = { ...DEFAULT_PROJECT_LOCATION_POLICY, sameSources: true }
    expect(evaluateLocationAdoption(changed, tied)).toEqual(upstream)
    expect(locationRulesForOrigin(tied, 'community').relocation).toBe('follow')
  })
  test('allows independent communications review without holding geometry', () => {
    const { version: _, ...community } = DEFAULT_PROJECT_LOCATION_POLICY
    const policy = ProjectLocationPolicySchema.parse({
      ...DEFAULT_PROJECT_LOCATION_POLICY,
      community: { ...community, communications: 'review' },
    })
    const result = evaluateLocationAdoption(
      { ...evidence, communicationsChanged: true },
      policy,
    )
    expect(result.facts).toBe('review')
    expect(result.location).toBe('adopt')
    expect(locationRulesForOrigin(policy, 'saanseoi').communications).toBe('follow')
  })
  test('a first match uses ordinary address and unit rules even with legacy consent', () => {
    const { version: _, ...rules } = DEFAULT_PROJECT_LOCATION_POLICY
    const legacy = {
      ...rules,
      address: 'review',
      unit: 'review',
      acceptUnresolved: true,
      acceptMissing: true,
    }
    const input = { ...DEFAULT_PROJECT_LOCATION_POLICY, ...legacy, community: legacy }
    const parsed = ProjectLocationPolicySchema.parse(input)
    expect(parsed).not.toHaveProperty('acceptUnresolved')
    expect(parsed.community).not.toHaveProperty('acceptUnresolved')
    for (const origin of ['community', 'saanseoi'] as const) {
      const match = {
        ...evidence,
        origin,
        after: {
          ...location,
          address: { ...location.address, status: 'resolved' as const },
        },
        addressChanged: true,
        unitChanged: true,
      }
      expect(evaluateLocationAdoption(match, input).reasons).toEqual([
        'address',
        'unit',
      ])
      expect(
        evaluateLocationAdoption({ ...match, missing: { unit: true } }, input).reasons,
      ).toEqual(['address'])
      const follow = { ...legacy, address: 'follow', unit: 'follow' }
      expect(
        evaluateLocationAdoption(match, { ...input, ...follow, community: follow })
          .location,
      ).toBe('adopt')
    }
  })
  test('empty exception requires evidence and explicit consent', () => {
    const { version: _, ...community } = DEFAULT_PROJECT_LOCATION_POLICY
    const policy = {
      ...DEFAULT_PROJECT_LOCATION_POLICY,
      community: { ...community, establishment: 'review', acceptMissing: true },
    }
    expect(
      evaluateLocationAdoption(
        { ...evidence, establishmentChanged: true, missing: { establishment: true } },
        policy,
      ).facts,
    ).toBe('adopt')
    expect(
      evaluateLocationAdoption({ ...evidence, establishmentChanged: true }, policy)
        .facts,
    ).toBe('review')
    expect(fillsMissingLocationValue({ en: 'Shop' }, { en: 'Other', zh: '店' })).toBe(
      false,
    )
    expect(fillsMissingLocationValue({ en: 'Shop' }, { en: 'Shop', zh: '店' })).toBe(
      true,
    )
  })
  test('branch survives immutable storage and independent overrides', () => {
    const facts = {
      names: { en: 'Shop' },
      branch: { en: 'Central', 'zh-Hant': '中環' },
      brands: [],
      phoneNumber: [],
      location,
    }
    const stored = createLocationFactsSnapshot(facts, 'establishment')
    expect(readLocationFacts(stored).branch).toEqual(facts.branch)
    expect(
      resolveFeatureLocation(facts, location, {
        branch: { mode: 'override', value: { en: 'Old branch' } },
      }).branch,
    ).toEqual({ en: 'Old branch' })
    expect(
      resolveFeatureLocation(facts, location, { branch: { mode: 'clear' } }).branch,
    ).toBeNull()
  })
})

test('internal curation edits survive omission on an unrelated subsequent save', () => {
  const facts = { names: { en: 'Source' }, brands: [], phoneNumber: [], location }
  const before = resolveFeatureLocation(facts, location, {})
  const after = {
    ...before,
    branch: { en: 'Central', 'zh-Hant': '中環' },
    format: { en: 'AROME Bakery' },
    branchId: '0012',
  }
  const overrides = applyFeatureLocationEdits({}, before, after)
  expect(overrides.branch).toEqual({ mode: 'override', value: after.branch })
  expect(resolveFeatureLocation(facts, location, overrides).branchId).toBe('0012')
  expect(applyFeatureLocationEdits(overrides, after, before)).toEqual(overrides)
})
test('catalogue name seeding preserves supplied translations and fills missing locales', () => {
  expect(seedCurationNames({ en: 'AROME', 'zh-hant': '東海堂' })).toEqual({
    en: 'AROME',
    'zh-Hant': '東海堂',
    'zh-Hans': 'AROME',
  })
})
