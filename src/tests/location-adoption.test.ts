// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  planLocationAdoption,
  readLocationAdoptionPlan,
  type AdoptionSourceRevision,
} from '#lib/locations/adoption.js'
import { UNKNOWN_ACCESSIBILITY } from '#lib/locations/accessibility.js'
import { DEFAULT_PROJECT_LOCATION_POLICY } from '#lib/locations/model.js'

const automatic = {
  ...DEFAULT_PROJECT_LOCATION_POLICY,
  coordinates: { mode: 'follow' },
  address: 'follow',
  unit: 'follow',
  establishment: 'follow',
}
function source(id = 'old', version = 1): AdoptionSourceRevision {
  return {
    id,
    version,
    locationId: 'location',
    ssId: 'ss',
    origin: 'saanseoi',
    rawSource: {
      resource: {
        attributes: {
          basicCategory: 'bakery',
          taxonomy: { primary: 'bakery' },
          operatingStatus: 'open',
        },
      },
    },
    facts: {
      names: { en: 'Bakery', 'zh-hant': '麵包店' },
      phoneNumber: ['+85223456789'],
      brands: [{ identifiers: { wikidata: 'Q1' }, names: { en: 'Brand' } }],
      location: {
        geometry: { type: 'Point', coordinates: [114.17, 22.3] },
        address: {
          status: 'unresolved',
          address2dId: null,
          address3dId: null,
          address3dUnitId: null,
          snapshotId: null,
          rawSource: {},
          fallbackDisplay: { en: 'Old address' },
        },
      },
    },
  }
}
const plan = (
  candidate: AdoptionSourceRevision,
  policy: unknown = DEFAULT_PROJECT_LOCATION_POLICY,
) =>
  planLocationAdoption({
    facts: source(),
    location: source(),
    candidate,
    policy,
    overrides: {},
  })

describe('source revision adoption evidence', () => {
  it('adopts phone-only updates under defaults while a moved location waits for review', () => {
    const next = source('new', 2)
    next.facts.phoneNumber = ['+85291234567']
    next.facts.location.geometry.coordinates[0] += 0.01
    const result = plan(next, {
      ...DEFAULT_PROJECT_LOCATION_POLICY,
      coordinates: { mode: 'review' },
    })
    expect(result.factsRevisionId).toBe('new')
    expect(result.locationRevisionId).toBe('old')
    expect(result.effective.phoneNumber).toEqual(next.facts.phoneNumber)
    expect(result.effective.location).toEqual(source().facts.location)
    expect(result.before.location).toEqual(source().facts.location)
    expect(result.candidate.location).toEqual(next.facts.location)
    expect(result.decision.reasons).toEqual(['coordinates'])
  })
  it('projects Ignore alongside Replace without turning the retained value into an override', () => {
    const next = source('new', 2)
    next.facts.names.en = 'New name'
    next.facts.phoneNumber = ['+85291234567']
    const result = planLocationAdoption({
      facts: source(),
      location: source(),
      candidate: next,
      policy: {
        ...DEFAULT_PROJECT_LOCATION_POLICY,
        establishment: 'fixed',
        communications: 'replace',
      },
      overrides: { phoneNumber: { mode: 'clear' } },
    })
    expect(result.decision.reasons).toEqual([])
    expect(result.effective.names).toEqual(result.before.names)
    expect(result.effective.phoneNumber).toEqual(next.facts.phoneNumber)
  })
  it('evaluates Project distance policies independently', () => {
    const next = source('new', 2)
    next.facts.location.geometry.coordinates[0] += 0.00001
    expect(
      plan(next, {
        ...DEFAULT_PROJECT_LOCATION_POLICY,
        coordinates: { mode: 'withinDistance', maxMetres: 10 },
      }).locationRevisionId,
    ).toBe('new')
    expect(plan(next).locationRevisionId).toBe('new')
  })
  it('holds name/category identity changes and preserves explicit overrides when adopted', () => {
    const next = source('new', 2)
    next.rawSource = {
      resource: {
        attributes: {
          basicCategory: 'cafe',
          taxonomy: { primary: 'cafe' },
          operatingStatus: 'open',
        },
      },
    }
    expect(
      plan(next, { ...DEFAULT_PROJECT_LOCATION_POLICY, establishment: 'review' })
        .decision.reasons,
    ).toContain('establishment')
    const overrides = {
      names: { en: { mode: 'override' as const, value: 'Local name' } },
      brands: { mode: 'clear' as const },
      phoneNumber: { mode: 'override' as const, value: [] },
    }
    const saved = structuredClone(overrides)
    const result = planLocationAdoption({
      facts: source(),
      location: source(),
      candidate: next,
      policy: automatic,
      overrides,
    })
    expect(result.effective.names.en).toBe('Local name')
    expect(result.candidate.names.en).toBe('Local name')
    expect(result.source.candidate.names.en).toBe('Bakery')
    expect(result.effective.brands).toBeNull()
    expect(result.effective.phoneNumber).toEqual([])
    expect(overrides).toEqual(saved)
  })
  it('blocks missing establishment evidence, identity churn and omitted invalid phones even under automatic policy', () => {
    const next = source('new', 2)
    next.ssId = 'different'
    next.rawSource = { issues: [{ kind: 'invalidPhone', index: 0, value: 'bad' }] }
    const result = plan(next, automatic)
    expect(result.blockers).toEqual([
      'source-identity',
      'establishment-evidence',
      'source-phone-omissions',
    ])
    expect(result.factsRevisionId).toBe('old')
    expect(result.locationRevisionId).toBe('old')
  })
  it('keeps unresolved canonical address dependencies pending without holding valid facts', () => {
    const next = source('new', 2)
    next.facts.location.address.address2dId = 'address'
    expect(plan(next, automatic)).toMatchObject({
      blockers: ['address-dependencies'],
      factsRevisionId: 'new',
      locationRevisionId: 'old',
    })
  })
  it('compares selected unit contents independently of address publication and other shops', () => {
    const old = source()
    const address = old.facts.location.address
    Object.assign(address, {
      status: 'resolved',
      address2dId: 'a',
      address3dId: 'inventory',
      address3dUnitId: 'unit',
      snapshotId: 'snapshot1',
      rawSource: {
        meta: { apiReleaseSet: 'release1' },
        data: {
          id: 'a',
          attributes: {
            snapshotId: 'snapshot1',
            sources: ['old'],
            i18n: { en: 'Address' },
          },
        },
        included: [
          {
            id: 'inventory',
            attributes: {
              snapshotId: 'snapshot1',
              units: [
                { id: 'unit', floor: '1' },
                { id: 'other', floor: '2' },
              ],
            },
          },
        ],
      },
    })
    const next = structuredClone(old)
    next.id = 'new'
    next.version = 2
    next.facts.location.address.snapshotId = 'snapshot2'
    const records = next.facts.location.address.rawSource as {
      meta: unknown
      data: { attributes: Record<string, unknown> }
      included: Array<{
        attributes: { snapshotId: string; units: Array<{ id: string; floor: string }> }
      }>
    }
    records.meta = { apiReleaseSet: 'release2' }
    records.data.attributes.snapshotId = 'snapshot2'
    records.data.attributes.sources = ['new']
    records.included[0].attributes.snapshotId = 'snapshot2'
    records.included[0].attributes.units[1].floor = '9'
    const build = () =>
      planLocationAdoption({
        facts: old,
        location: old,
        candidate: next,
        policy: { ...DEFAULT_PROJECT_LOCATION_POLICY, unit: 'review' },
        overrides: {},
      })
    expect(build().decision.reasons).toEqual([])
    records.included[0].attributes.units[0].floor = '3'
    expect(build().decision.reasons).toEqual(['unit'])
  })
  it('uses separate accepted location evidence and rejects cross-place or backwards revisions', () => {
    const location = source('location', 2)
    location.facts.location.geometry.coordinates[0] += 0.01
    const next = structuredClone(location)
    next.id = 'next'
    next.version = 3
    expect(
      planLocationAdoption({
        facts: source(),
        location,
        candidate: next,
        policy: DEFAULT_PROJECT_LOCATION_POLICY,
        overrides: {},
      }).decision.reasons,
    ).toEqual([])
    expect(() =>
      planLocationAdoption({
        facts: source(),
        location,
        candidate: source(),
        policy: automatic,
        overrides: {},
      }),
    ).toThrow('backwards')
    next.locationId = 'other'
    expect(() => plan(next)).toThrow('identity')
  })
})

describe('stored adoption comparison compatibility', () => {
  it('reads legacy evidence without rewriting the stored assessment', () => {
    const plan = planLocationAdoption({
      facts: source(),
      location: source(),
      candidate: source('next', 2),
      overrides: {},
      policy: automatic,
    })
    const { comparison, ...assessment } = plan
    const legacy = { ...assessment, evidence: comparison }
    const saved = JSON.stringify(legacy)
    expect(readLocationAdoptionPlan(legacy)).toEqual(plan)
    expect(JSON.stringify(legacy)).toBe(saved)
    expect(readLocationAdoptionPlan(plan)).toBe(plan)
    expect(plan).not.toHaveProperty('evidence')
  })
})

it('routes community mobility changes through the ordinary shared-facts adoption policy', () => {
  const previous = source()
  previous.facts.accessibility = { ...UNKNOWN_ACCESSIBILITY }
  const candidate = source('new', 2)
  candidate.origin = 'local'
  candidate.facts.accessibility = { ...UNKNOWN_ACCESSIBILITY, wheelchair: 'yes' }
  const { version: _version, ...rules } = DEFAULT_PROJECT_LOCATION_POLICY
  for (const communications of ['follow', 'review'] as const) {
    const result = planLocationAdoption({
      facts: previous,
      location: previous,
      candidate,
      overrides: {},
      policy: {
        ...DEFAULT_PROJECT_LOCATION_POLICY,
        community: {
          ...rules,
          communications,
          acceptMissing: false,
        },
      },
    })
    expect(result.comparison.communicationsChanged).toBe(true)
    expect(result.decision.facts).toBe(communications === 'follow' ? 'adopt' : 'review')
  }
})
