// TESTS
import { required } from './fixtures/required'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { sql } from 'drizzle-orm'
import {
  featureRevisionContentFixture,
  featureRevisionLocationFixture,
} from './fixtures/featureRevisionContent'
import { reselectLocation } from '#lib/locations/reselect.js'
import { emptyFeatureAddress } from '#lib/addresses/featureAddress.js'
import {
  prepareSharedLocationCorrection,
  sharedLocationFacts,
} from '#lib/db/services/locationShared.js'
import {
  prepareOrganisationLocationWrite,
  readOrganisationLocation,
} from '#lib/db/services/organisationLocation.js'
import { prepareFeatureLocationFormCorrection } from '#lib/db/services/featureLocationFormCorrection.js'
import { readLocationResetSources } from '#lib/db/services/locationReset.js'
import type { Database } from '#lib/types.js'

vi.mock('#lib/db/services/venueArea', () => ({
  venueAreas: async () => [
    { id: 'gallery', level: { floorType: 'G', floorRef: '' } },
    { id: 'studio', level: { floorType: 'F', floorRef: '27' } },
    { id: 'expired', expired: true },
  ],
}))

vi.mock('#lib/db/services/automaticAddress', () => ({
  automaticDivisions: async () => [],
}))
vi.mock('#lib/db/services/locationShared', () => ({
  sharedLocationFacts: vi.fn(async () => ({
    facts: { names: { en: 'Community', fr: 'Communauté' } },
  })),
  readSharedLocationCorrection: vi.fn(async () => null),
  prepareSharedLocationCorrection: vi.fn(async () => ({
    id: 'shared-next',
    queries: [],
    facts: { phoneNumber: ['+85221234567'] },
  })),
}))

vi.mock('#lib/db/services/organisationLocation', () => ({
  readOrganisationLocation: vi.fn(async () => null),
  prepareOrganisationLocationWrite: vi.fn(async () => ({
    revision: 'org-next',
    guard: sql`1`,
    queries: [],
  })),
}))

vi.mock('#lib/db/services/revisionBatch', () => ({
  prepareRevisionCheck: vi.fn(() => ({})),
}))

vi.mock('#lib/db/services/locationReset', () => ({
  readLocationResetSources: vi.fn(),
}))

describe('Feature form Location correction revisions', () => {
  beforeEach(() => vi.clearAllMocks())
  function setup() {
    const previous = featureRevisionContentFixture()
    previous.placement.location = featureRevisionLocationFixture()
    previous.placement.addressMeta = {
      address: JSON.parse(JSON.stringify(emptyFeatureAddress())),
    }
    return { previous, content: structuredClone(previous) }
  }
  it('contributes unchanged private values, including an explicit clear, without publishing sibling names', async () => {
    const { previous, content } = setup()
    const base = {
      names: { en: 'Shared', fr: 'Communauté' },
      phoneNumber: ['+85223456789'],
      brands: [],
      location: {
        geometry: { type: 'Point', coordinates: [114, 22] },
        address: emptyFeatureAddress().source,
      },
    }
    const choices = {
      phoneNumber: { mode: 'override', value: [] },
      websites: { mode: 'clear' },
      emails: { mode: 'override', value: [{ address: 'contact@example.org' }] },
      socials: { mode: 'override', value: { web: 'https://example.org' } },
      brands: {
        mode: 'override',
        value: [{ names: { en: 'Books' }, identifiers: {} }],
      },
      accessibility: {
        mode: 'override',
        value: {
          wheelchair: 'yes',
          lift: 'yes',
          stepFreeEntrance: 'yes',
          toilet: 'yes',
        },
      },
    }
    const binding = required(previous.placement.location)
    binding.acceptancePolicy = { nameMode: 'independent' }
    binding.acceptedOverrides = {
      ...choices,
      names: {
        en: { mode: 'override', value: 'Bookshop' },
        fr: { mode: 'override', value: 'Private' },
      },
    }
    content.placement.location = structuredClone(binding)
    vi.mocked(readLocationResetSources).mockResolvedValueOnce({
      facts: base,
      locationFacts: base,
    } as never)
    vi.mocked(sharedLocationFacts)
      .mockResolvedValueOnce({ facts: base } as never)
      .mockResolvedValueOnce({ facts: base } as never)
    await prepareFeatureLocationFormCorrection(
      {
        get: async () => ({
          projectId: 'project',
          id: 'source',
          facts: JSON.stringify(base),
        }),
      } as unknown as Database,
      {
        featureId: 'feature',
        organisationId: 'org',
        actorId: 'actor',
        guard: sql`1`,
        previous,
        content,
        reset: {
          expectedRevision: binding.associationVersion,
          location: false,
          phoneNumber: false,
          names: [],
          propagate: {
            names: ['en'],
            fields: [
              'phoneNumber',
              'emails',
              'websites',
              'socials',
              'brands',
              'accessibility',
            ],
          },
        },
        authorizeOrganisation: async () => {},
        authorizeCommunity: async () => ({ canEdit: true, superAdmin: false }),
      },
    )
    expect(
      vi.mocked(prepareSharedLocationCorrection).mock.calls.at(-1)?.[1].patch,
    ).toEqual({
      ...choices,
      names: { mode: 'override', value: { en: 'Bookshop', fr: 'Communauté' } },
    })
    expect(content.placement.location.acceptedOverrides.names).toEqual({
      en: { mode: 'inherit' },
      fr: { mode: 'override', value: 'Private' },
    })
    for (const field of Object.keys(choices))
      expect(content.placement.location.acceptedOverrides[field]).toEqual({
        mode: 'inherit',
      })
    expect(content.translations).toEqual(previous.translations)
  })
  it('rejects an unapproved outward contribution before preparing a write', async () => {
    const { previous, content } = setup()
    const binding = required(previous.placement.location)
    binding.acceptedOverrides = { phoneNumber: { mode: 'clear' } }
    content.placement.location = structuredClone(binding)
    await expect(
      prepareFeatureLocationFormCorrection({} as Database, {
        featureId: 'feature',
        organisationId: 'org',
        actorId: 'actor',
        guard: sql`1`,
        previous,
        content,
        reset: {
          expectedRevision: binding.associationVersion,
          phoneNumber: false,
          location: false,
          names: [],
          propagate: { names: [], fields: ['phoneNumber'] },
        },
      }),
    ).rejects.toThrow('SHARED_LOCATION_EDIT_FORBIDDEN')
    expect(prepareSharedLocationCorrection).not.toHaveBeenCalled()
  })
  it('requires Organisation authority to change name inheritance', async () => {
    const { previous, content } = setup()
    await expect(
      prepareFeatureLocationFormCorrection({} as Database, {
        featureId: 'feature',
        organisationId: 'org',
        actorId: 'actor',
        guard: sql`1`,
        previous,
        content,
        nameMode: 'independent',
      }),
    ).rejects.toThrow('ORGANISATION_LOCATION_EDIT_FORBIDDEN')
  })
  it('retains custom languages when adopting the pinned Location name', async () => {
    const { previous, content } = setup()
    required(previous.placement.location).acceptancePolicy = { nameMode: 'independent' }
    required(content.placement.location).acceptancePolicy = { nameMode: 'independent' }
    for (const revision of [previous, content]) {
      revision.translations['zh-hant'] = structuredClone(revision.translations.en)
      revision.translations['zh-hans'] = structuredClone(revision.translations.en)
    }
    const facts = {
      names: { en: 'Breadline @ The One', 'zh-Hant': '商場' },
      phoneNumber: [],
      brands: [],
      location: {
        geometry: { type: 'Point', coordinates: [114, 22] },
        address: emptyFeatureAddress().source,
      },
    }
    vi.mocked(readLocationResetSources).mockResolvedValue({
      facts,
      locationFacts: facts,
    } as never)
    const authorizeOrganisation = vi.fn(async () => {})
    const result = await prepareFeatureLocationFormCorrection(
      {
        get: vi.fn(async () => ({ projectId: 'project' })),
      } as unknown as Database,
      {
        featureId: 'feature',
        organisationId: 'org',
        actorId: 'actor',
        guard: sql`1`,
        previous,
        content,
        nameMode: 'inherit',
        nameOverrides: { 'zh-Hant': 'Unsaved edit', 'zh-Hans': '' },
        authorizeOrganisation,
      },
    )
    expect(authorizeOrganisation).toHaveBeenCalledOnce()
    expect(content.translations.en.title.value).toBe('Breadline @ The One')
    expect(content.translations.en.nameOverride).toBeNull()
    expect(content.translations['zh-hant'].title.value).toBe('商場')
    expect(content.translations['zh-hant'].nameOverride).toBe('Unsaved edit')
    expect(content.translations['zh-hans'].nameOverride).toBe('')
    expect(content.profile.nameTemplate?.rule).toEqual({
      base: 'location',
      conditions: [],
    })
    expect(content.placement.location?.acceptancePolicy?.nameMode).toBe('inherit')
    expect(content.placement.location?.acceptedOverrides).toEqual(
      previous.placement.location?.acceptedOverrides,
    )
    expect(result.authorized).toBe(true)
    expect(result.comparison.translations.en.title).toEqual(
      content.translations.en.title,
    )
  })
  it.each(['whatsappNumber', 'contactPhone', 'phoneNumber'])(
    'saves %s with the correct ownership after a text-to-phone migration',
    async key => {
      const { previous, content } = setup()
      previous.properties.structured.selection.definition.key = key
      content.properties.structured.selection.definition.key = key
      content.properties.structured.selection.definition.component = 'PhoneField'
      content.properties.structured.selection.value = '["+85221234567"]'
      const authorizeOrganisation = vi.fn(async () => {})
      const get = vi.fn(async () => ({ id: 'source' }))
      const result = await prepareFeatureLocationFormCorrection(
        { get } as unknown as Database,
        {
          featureId: 'feature',
          organisationId: 'org',
          actorId: 'actor',
          guard: sql`1`,
          previous,
          content,
          authorizeOrganisation,
        },
      )
      expect(authorizeOrganisation).toHaveBeenCalledTimes(key === 'phoneNumber' ? 1 : 0)
      expect(get).not.toHaveBeenCalled()
      expect(prepareSharedLocationCorrection).not.toHaveBeenCalled()
      if (key === 'phoneNumber') {
        expect(result.comparison.properties.structured).toEqual(
          content.properties.structured,
        )
        expect(content.placement.location?.acceptedOverrides.phoneNumber).toEqual({
          mode: 'override',
          value: ['+85221234567'],
        })
        expect(content.placement.location?.factsOrganisationRevision).toBe('org-next')
        expect(content.placement.location?.acceptancePolicy).toEqual(
          previous.placement.location?.acceptancePolicy,
        )
        expect(prepareOrganisationLocationWrite).toHaveBeenCalledWith(
          expect.anything(),
          expect.objectContaining({
            organisationId: 'org',
            locationId: content.placement.location?.locationId,
            actorId: 'actor',
          }),
        )
      } else {
        expect(content.placement.location).toEqual(previous.placement.location)
        expect(result.comparison.properties.structured).toEqual(
          previous.properties.structured,
        )
      }
    },
  )
  it('replaces only the phone override without advancing accepted community pins', async () => {
    const { previous, content } = setup()
    for (const value of [previous, content]) {
      value.properties.structured.selection.definition.key = 'phoneNumber'
      value.properties.structured.selection.value = '["+85220000000"]'
      required(value.placement.location).acceptedOverrides = {
        phoneNumber: { mode: 'override', value: ['+85220000000'] },
        brands: { mode: 'clear' },
      }
      required(value.placement.location).acceptancePolicy = {
        factsSharedFields: [{ field: 'phoneNumber', revision: 'accepted-shared' }],
      }
    }
    content.properties.structured.selection.value = '["+85221234567"]'
    await prepareFeatureLocationFormCorrection({} as Database, {
      featureId: 'feature',
      organisationId: 'org',
      actorId: 'actor',
      guard: sql`1`,
      previous,
      content,
      authorizeOrganisation: async () => {},
    })
    expect(prepareSharedLocationCorrection).not.toHaveBeenCalled()
    expect(content.placement.location?.acceptedOverrides).toEqual({
      phoneNumber: { mode: 'override', value: ['+85221234567'] },
      brands: { mode: 'clear' },
    })
    expect(content.placement.location?.acceptancePolicy).toEqual(
      previous.placement.location?.acceptancePolicy,
    )
  })
  it('saves mobility solely through community curation, with an accepted field pin', async () => {
    const { previous, content } = setup()
    const accessibility = {
      wheelchair: 'yes',
      stepFreeEntrance: 'yes',
      lift: 'not_needed',
      toilet: 'unknown',
    } as const
    await prepareFeatureLocationFormCorrection(
      { get: async () => ({ id: 'source' }) } as unknown as Database,
      {
        featureId: 'feature',
        organisationId: 'org',
        actorId: 'actor',
        guard: sql`1`,
        previous,
        content,
        profileEdit: {
          expectedRevision: required(previous.placement.location).associationVersion,
          values: { accessibility },
        },
        authorizeCommunity: async () => ({ canEdit: true, superAdmin: false }),
      },
    )
    expect(prepareSharedLocationCorrection).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        patch: { accessibility: { mode: 'override', value: accessibility } },
      }),
    )
    expect(prepareOrganisationLocationWrite).not.toHaveBeenCalled()
    expect(
      content.placement.location?.acceptancePolicy?.factsSharedFields,
    ).toContainEqual({ field: 'accessibility', revision: 'shared-next' })
  })
  it('keeps contact assignments independent and supports phone editing without a universal property', async () => {
    const { previous, content } = setup()
    await prepareFeatureLocationFormCorrection(
      { get: async () => ({ id: 'source' }) } as unknown as Database,
      {
        featureId: 'feature',
        organisationId: 'org',
        actorId: 'actor',
        guard: sql`1`,
        previous,
        content,
        profileEdit: {
          expectedRevision: required(previous.placement.location).associationVersion,
          values: {
            phoneNumber: ['+85221234567'],
            websites: ['https://example.com'],
            socials: { instagram: 'https://instagram.com/example' },
          },
        },
        fieldModes: {
          phoneNumber: 'community',
          websites: 'internal',
          socials: 'community',
        },
        authorizeCommunity: async () => ({ canEdit: true, superAdmin: false }),
        authorizeOrganisation: async () => {},
      },
    )
    expect(prepareSharedLocationCorrection).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        patch: {
          phoneNumber: { mode: 'override', value: ['+85221234567'] },
          socials: {
            mode: 'override',
            value: { instagram: 'https://instagram.com/example' },
          },
        },
      }),
    )
    expect(content.placement.location?.acceptedOverrides).toMatchObject({
      phoneNumber: { mode: 'inherit' },
      socials: { mode: 'inherit' },
    })
    expect(content.placement.location?.acceptedOverrides.websites).toEqual({
      mode: 'override',
      value: ['https://example.com'],
    })
  })
  it.each(['phoneNumber', 'emails', 'websites', 'socials'] as const)(
    'follows shared %s after contributing but rejects a concurrent private change',
    async field => {
      const { previous, content } = setup()
      const values = {
        phoneNumber: ['+85221234567'],
        emails: [{ address: 'book@example.org', label: 'Bookings' }],
        websites: ['https://example.org'],
        socials: { instagram: 'https://instagram.com/example' },
      }
      const run = () =>
        prepareFeatureLocationFormCorrection(
          { get: async () => ({ id: 'source' }) } as unknown as Database,
          {
            previous,
            content: structuredClone(content),
            featureId: 'feature',
            organisationId: 'org',
            actorId: 'actor',
            guard: sql`1`,
            profileEdit: {
              expectedRevision: required(previous.placement.location)
                .associationVersion,
              values: { [field]: values[field] },
            },
            fieldModes: { [field]: 'community' },
            authorizeCommunity: async () => ({ canEdit: true, superAdmin: false }),
            authorizeOrganisation: async () => {},
          },
        )
      const result = await run()
      expect(result.comparison.placement.location?.acceptedOverrides[field]).toEqual({
        mode: 'inherit',
      })
      expect(
        result.comparison.placement.location?.acceptancePolicy?.factsSharedFields,
      ).toContainEqual({ field, revision: 'shared-next' })
      vi.mocked(readOrganisationLocation).mockResolvedValueOnce({
        revision: 'concurrent',
        overrides: { [field]: { mode: 'clear' } },
      })
      await expect(run()).rejects.toThrow('LOCATION_CHANGED')
    },
  )
  it('rejects stale profile edits before preparing any writes', async () => {
    const { previous, content } = setup()
    await expect(
      prepareFeatureLocationFormCorrection({} as Database, {
        featureId: 'feature',
        organisationId: 'org',
        actorId: 'actor',
        guard: sql`1`,
        previous,
        content,
        profileEdit: { expectedRevision: 'outdated', values: { websites: [] } },
      }),
    ).rejects.toThrow('LOCATION_CHANGED')
    expect(prepareSharedLocationCorrection).not.toHaveBeenCalled()
    expect(prepareOrganisationLocationWrite).not.toHaveBeenCalled()
  })
  it('pins shared phone edits without masking later automatic revisions', async () => {
    const { previous, content } = setup()
    for (const value of [previous, content]) {
      value.properties.structured.selection.definition.key = 'phoneNumber'
      value.properties.structured.selection.value = '["+85220000000"]'
    }
    content.properties.structured.selection.value = '+85221234567'
    const rights = vi.fn(async () => ({ canEdit: true, superAdmin: false }))
    await prepareFeatureLocationFormCorrection(
      { get: async () => ({ id: 'source' }) } as unknown as Database,
      {
        featureId: 'feature',
        organisationId: 'org',
        actorId: 'actor',
        guard: sql`1`,
        previous,
        content,
        defaultFieldMode: 'community',
        authorizeCommunity: rights,
        authorizeOrganisation: async () => {},
      },
    )
    expect(rights).toHaveBeenCalledOnce()
    expect(prepareSharedLocationCorrection).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        patch: { phoneNumber: { mode: 'override', value: ['+85221234567'] } },
        provenance: expect.objectContaining({ authorOrganisationId: 'org' }),
      }),
    )
    expect(prepareOrganisationLocationWrite).toHaveBeenCalledOnce()
    expect(content.placement.location?.acceptedOverrides.phoneNumber).toEqual({
      mode: 'inherit',
    })
    expect(
      content.placement.location?.acceptancePolicy?.factsSharedFields,
    ).toContainEqual({ field: 'phoneNumber', revision: 'shared-next' })
  })
  it('preserves another Feature’s current Organisation field choices when editing a phone', async () => {
    const { previous, content } = setup()
    for (const value of [previous, content])
      value.properties.structured.selection.definition.key = 'phoneNumber'
    content.properties.structured.selection.value = '+85221234567'
    vi.mocked(readOrganisationLocation).mockResolvedValueOnce({
      revision: 'latest',
      overrides: {
        brands: { mode: 'clear' },
        names: { en: { mode: 'override', value: 'Other Feature name' } },
      },
    })
    await prepareFeatureLocationFormCorrection({} as Database, {
      featureId: 'feature',
      organisationId: 'org',
      actorId: 'actor',
      guard: sql`1`,
      previous,
      content,
      authorizeOrganisation: async () => {},
    })
    expect(content.placement.location?.acceptedOverrides).toEqual({
      phoneNumber: { mode: 'override', value: ['+85221234567'] },
      brands: { mode: 'clear' },
      names: { en: { mode: 'override', value: 'Other Feature name' } },
    })
  })
  it.each([
    ['address', {}],
    ['address', { locationDisplayMode: 'automatic', accessHints: { en: 'Gate A' } }],
    ['geometry', {}],
  ] as const)(
    'shares only %s and preserves Feature preferences %j',
    async (part, preferences) => {
      const { previous, content } = setup()
      const base = {
        names: { en: 'Shared' },
        phoneNumber: [],
        brands: [],
        location: {
          geometry: { type: 'Point', coordinates: [114, 22] },
          address: emptyFeatureAddress().source,
        },
      }
      for (const item of [previous, content]) {
        const binding = required(item.placement.location)
        binding.occupancyRevisionId = null
        binding.addressRevisionId = null
        binding.acceptedOverrides = {}
      }
      content.placement.geometry = { type: 'Point', coordinates: [115, 23] }
      content.placement.addressMeta = {
        address: JSON.parse(
          JSON.stringify({
            ...emptyFeatureAddress(),
            ...preferences,
            overrides: { en: { buildingNumberExpression: '12' } },
          }),
        ),
      }
      vi.mocked(readLocationResetSources).mockResolvedValueOnce({
        facts: base,
        locationFacts: base,
      } as never)
      vi.mocked(sharedLocationFacts).mockResolvedValueOnce({ facts: base } as never)
      await prepareFeatureLocationFormCorrection(
        {
          get: async () => ({
            projectId: 'project',
            id: 'source',
            facts: JSON.stringify(base),
          }),
        } as unknown as Database,
        {
          featureId: 'feature',
          organisationId: 'org',
          actorId: 'actor',
          guard: sql`1`,
          previous,
          content,
          fieldModes: {
            location: part === 'address' ? 'community' : 'internal',
            geometry: part === 'geometry' ? 'community' : 'internal',
          },
          authorizeCommunity: async () => ({ canEdit: true, superAdmin: false }),
          authorizeOrganisation: async () => {},
        },
      )
      const patch = vi.mocked(prepareSharedLocationCorrection).mock.calls.at(-1)?.[1]
        .patch.location
      expect(patch).toMatchObject({
        mode: 'override',
        value: {
          geometry:
            part === 'geometry' ? content.placement.geometry : base.location.geometry,
          address:
            part === 'address'
              ? expect.objectContaining({ authored: expect.anything() })
              : base.location.address,
        },
      })
      // Validate the in-memory payload before serialization can hide undefined keys.
      z.json().parse(content.placement.addressMeta)
      expect(content.placement.addressMeta?.address).toMatchObject(preferences)
      expect(content.placement.addressMeta?.address).toMatchObject(
        part === 'address'
          ? { source: { authored: expect.anything() }, overrides: {} }
          : { overrides: { en: { buildingNumberExpression: '12' } } },
      )
      expect(content.placement.location?.acceptedOverrides.location).toMatchObject({
        mode: 'override',
        scope: part === 'address' ? 'geometry' : 'address',
      })
    },
  )
  it.each([['studio'], ['gallery', 'studio'], []].map(areaIds => ({ areaIds })))(
    'updates only selected venue targets and the local floor for $areaIds',
    async ({ areaIds }) => {
      const { previous } = setup()
      const binding = required(previous.placement.location)
      binding.acceptancePolicy = { nameMode: 'independent', areaIds: ['gallery'] }
      binding.acceptedOverrides = { phoneNumber: { mode: 'override', value: [] } }
      const content = structuredClone(previous)
      content.translations['zh-hant'].address.generated = false
      const authorizeOrganisation = vi.fn(async () => {})
      await prepareFeatureLocationFormCorrection({} as Database, {
        featureId: 'feature',
        organisationId: 'org',
        actorId: 'actor',
        guard: sql`1`,
        previous,
        content,
        areaEdit: { expectedRevision: binding.associationVersion, areaIds },
        authorizeOrganisation,
      })
      const next = required(content.placement.location)
      expect(authorizeOrganisation).toHaveBeenCalled()
      expect(next.acceptancePolicy?.areaIds ?? []).toEqual(areaIds)
      expect(content.translations['zh-hant'].address.generated).toBe(true)
      expect(content.translations.en.address).toEqual(previous.translations.en.address)
      expect(next.acceptancePolicy?.nameMode).toBe('independent')
      expect(next.acceptedOverrides).toEqual(binding.acceptedOverrides)
      expect(next.occupancyRevisionId).toBe(binding.occupancyRevisionId)
      expect(next.addressRevisionId).toBe(binding.addressRevisionId)
      expect(next.locationId).toBe(binding.locationId)
      expect(next.associationVersion).not.toBe(binding.associationVersion)
      expect(next.memberships[0].bindingVersion).toBe(next.associationVersion)
      expect(prepareOrganisationLocationWrite).not.toHaveBeenCalled()
      expect(prepareSharedLocationCorrection).not.toHaveBeenCalled()
      if (areaIds.length === 1)
        expect(content.placement.addressMeta?.address).toMatchObject({
          unitDetails: { floorRef: '27' },
        })
    },
  )
  it.each([
    { expectedRevision: 'stale', areaIds: ['studio'] },
    { expectedRevision: 'association-v1', areaIds: ['expired'] },
    { expectedRevision: 'association-v1', areaIds: ['elsewhere'] },
    { expectedRevision: 'association-v1', areaIds: ['studio', 'studio'] },
  ])('rejects an invalid Area choice %j', async areaEdit => {
    await expect(
      prepareFeatureLocationFormCorrection({} as Database, {
        featureId: 'feature',
        organisationId: 'org',
        actorId: 'actor',
        guard: sql`1`,
        ...setup(),
        areaEdit,
        authorizeOrganisation: async () => {},
      }),
    ).rejects.toThrow('LOCATION_CHANGED')
  })
  it('saves sparse policy and draft edits together without replacing current overrides', async () => {
    const { previous, content } = setup()
    const binding = required(previous.placement.location)
    const custom = { community: { address: 'review' as const } }
    await prepareFeatureLocationFormCorrection({} as Database, {
      featureId: 'feature',
      organisationId: 'org',
      actorId: 'actor',
      guard: sql`1`,
      previous,
      content,
      fieldModes: { phoneNumber: 'community' },
      policyEdit: { expectedRevision: binding.associationVersion, custom },
      authorizeOrganisation: async () => {},
    })
    const next = required(content.placement.location)
    expect(next.acceptancePolicy).toMatchObject({
      fieldEditModes: { phoneNumber: 'community' },
      linkRules: custom,
    })
    expect(next.acceptedOverrides).toEqual(binding.acceptedOverrides)
    expect(next.associationVersion).not.toBe(binding.associationVersion)
    expect(next.memberships[0].bindingVersion).toBe(next.associationVersion)
    expect(prepareOrganisationLocationWrite).not.toHaveBeenCalled()
  })
  it('rejects a stale policy draft before preparing other edits', async () => {
    await expect(
      prepareFeatureLocationFormCorrection({} as Database, {
        featureId: 'feature',
        organisationId: 'org',
        actorId: 'actor',
        guard: sql`1`,
        ...setup(),
        policyEdit: { expectedRevision: 'previous-link', custom: {} },
      }),
    ).rejects.toThrow('LOCATION_CHANGED')
  })
  it('persists field choices without publishing an unchanged field', async () => {
    const { previous, content } = setup()
    await prepareFeatureLocationFormCorrection({} as Database, {
      featureId: 'feature',
      organisationId: 'org',
      actorId: 'actor',
      guard: sql`1`,
      previous,
      content,
      fieldModes: { phoneNumber: 'community' },
      authorizeOrganisation: async () => {},
    })
    expect(content.placement.location?.acceptancePolicy?.fieldEditModes).toEqual({
      phoneNumber: 'community',
    })
    expect(prepareSharedLocationCorrection).not.toHaveBeenCalled()
    expect(prepareOrganisationLocationWrite).not.toHaveBeenCalled()
  })
  it('does not publish other internal locales when contributing a name', async () => {
    const { previous, content } = setup()
    for (const value of [previous, content])
      required(value.placement.location).acceptedOverrides = {
        names: { fr: { mode: 'override', value: 'Private' } },
      }
    await prepareFeatureLocationFormCorrection(
      {
        get: async () => ({
          id: 'source',
          facts: JSON.stringify({
            names: { en: 'Community', fr: 'Communauté' },
            phoneNumber: [],
            brands: [],
            location: {
              geometry: { type: 'Point', coordinates: [114, 22] },
              address: emptyFeatureAddress().source,
            },
          }),
        }),
      } as unknown as Database,
      {
        featureId: 'feature',
        organisationId: 'org',
        actorId: 'actor',
        guard: sql`1`,
        previous,
        content,
        names: { en: 'New community name' },
        fieldModes: { names: 'community' },
        authorizeCommunity: async () => ({ canEdit: true, superAdmin: false }),
        authorizeOrganisation: async () => {},
      },
    )
    expect(content.placement.location?.acceptedOverrides.names).toMatchObject({
      en: { mode: 'inherit' },
      fr: { mode: 'override', value: 'Private' },
    })
    expect(prepareSharedLocationCorrection).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        patch: {
          names: {
            mode: 'override',
            value: { en: 'New community name', fr: 'Communauté' },
          },
        },
      }),
    )
  })
  it.each(['same', 'empty-divisions', 'newer', 'different', 'stale-link'] as const)(
    'validates the retained Feature address reset (%s)',
    async state => {
      const { previous, content } = setup()
      const link = required(previous.placement.location)
      const geometry = {
        type: 'Point' as const,
        coordinates: [114, 22] as [number, number],
      }
      const address = emptyFeatureAddress({ en: 'Shared street' }).source
      const facts = {
        names: { en: 'Place' },
        phoneNumber: [],
        brands: [],
        location: { geometry, address },
      }
      link.occupancyRevisionId = null
      link.addressRevisionId = null
      link.memberships = []
      link.locationOrganisationRevision = 'accepted'
      const stored = {
        mode: 'override' as const,
        scope: 'address' as const,
        value: {
          geometry,
          address: emptyFeatureAddress({ en: 'Private street' }).source,
        },
      }
      const retained = structuredClone(stored)
      if (state === 'empty-divisions') retained.value.address.divisionOverrides = {}
      link.acceptedOverrides = {
        location: JSON.parse(JSON.stringify(retained)),
        phoneNumber: { mode: 'override', value: [] },
      }
      content.placement.location = structuredClone(link)
      content.placement.addressMeta = {
        address: JSON.parse(
          JSON.stringify(emptyFeatureAddress({ en: 'Unsaved draft' })),
        ),
      }
      const sources = { facts, locationFacts: facts }
      vi.mocked(readLocationResetSources).mockResolvedValue(sources as never)
      vi.mocked(readOrganisationLocation).mockResolvedValue({
        revision: state === 'newer' ? 'changed' : 'accepted',
        overrides: {
          location:
            state === 'empty-divisions'
              ? stored
              : state === 'different'
                ? { mode: 'override', scope: 'address', value: { geometry, address } }
                : { mode: 'inherit' },
        },
      })
      const run = () =>
        prepareFeatureLocationFormCorrection(
          { get: async () => ({ projectId: 'project' }) } as unknown as Database,
          {
            featureId: 'feature',
            organisationId: 'org',
            actorId: 'actor',
            guard: sql`1`,
            previous,
            content,
            reset: {
              expectedRevision:
                state === 'stale-link' ? 'old' : link.associationVersion,
              names: [],
              phoneNumber: false,
              location: false,
              address: true,
            },
            authorizeOrganisation: async () => {},
          },
        )
      try {
        if (state !== 'same' && state !== 'empty-divisions') {
          await expect(run()).rejects.toThrow('LOCATION_CHANGED')
          expect(prepareOrganisationLocationWrite).not.toHaveBeenCalled()
          return
        }
        await run()
        expect(content.placement.location.acceptedOverrides).toMatchObject({
          location: { mode: 'inherit' },
          phoneNumber: { mode: 'override', value: [] },
        })
        expect(content.placement.location.associationVersion).not.toBe(
          link.associationVersion,
        )
        expect(content.placement.addressMeta?.address).toMatchObject({
          source: address,
        })
        expect(content.placement.geometry).toEqual(previous.placement.geometry)
        expect(prepareSharedLocationCorrection).not.toHaveBeenCalled()
      } finally {
        vi.mocked(readOrganisationLocation).mockResolvedValue(null)
        vi.mocked(readLocationResetSources).mockReset()
      }
    },
  )
  it.each(
    (['phoneNumber', 'websites', 'emails', 'socials'] as const).flatMap(field =>
      ['accepted', 'newer'].map(revision => ({ field, revision })),
    ),
  )(
    'resets a Feature-only $field suppression against the $revision inheriting Organisation',
    async ({ revision, field }) => {
      const { previous, content } = setup()
      for (const data of [previous, content]) {
        const link = required(data.placement.location)
        link.factsOrganisationRevision = 'accepted'
        link.acceptedOverrides = {
          [field]: { mode: 'override', value: field === 'socials' ? {} : [] },
        }
      }
      vi.mocked(readOrganisationLocation).mockResolvedValueOnce({
        revision,
        overrides: { [field]: { mode: 'inherit' } },
      })
      const facts = {
        names: { en: 'Place' },
        phoneNumber: ['+85229999999'],
        brands: [],
        location: {
          geometry: { type: 'Point', coordinates: [114, 22] },
          address: emptyFeatureAddress().source,
        },
      }
      if (revision === 'accepted')
        vi.mocked(readLocationResetSources).mockResolvedValueOnce({
          facts,
          locationFacts: facts,
        } as never)
      const reset = prepareFeatureLocationFormCorrection(
        { get: async () => ({ projectId: 'project' }) } as unknown as Database,
        {
          featureId: 'feature',
          organisationId: 'org',
          actorId: 'actor',
          guard: sql`1`,
          previous,
          content,
          reset: {
            expectedRevision: required(previous.placement.location).associationVersion,
            names: [],
            location: false,
            phoneNumber: false,
            [field]: true,
          },
          authorizeOrganisation: async () => {},
        },
      )
      if (revision === 'newer') {
        await expect(reset).rejects.toThrow('LOCATION_CHANGED')
        expect(prepareOrganisationLocationWrite).not.toHaveBeenCalled()
        return
      }
      await reset
      expect(content.placement.location?.acceptedOverrides[field]).toEqual({
        mode: 'inherit',
      })
      expect(prepareOrganisationLocationWrite).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          overrides: expect.objectContaining({ [field]: { mode: 'inherit' } }),
        }),
      )
      expect(prepareSharedLocationCorrection).not.toHaveBeenCalled()
    },
  )
  it('rejects a reset when the organisation replaced that suppression after acceptance', async () => {
    const { previous, content } = setup()
    for (const data of [previous, content])
      required(data.placement.location).acceptedOverrides = {
        phoneNumber: { mode: 'override', value: [] },
      }
    vi.mocked(readOrganisationLocation).mockResolvedValueOnce({
      revision: 'concurrent',
      overrides: { phoneNumber: { mode: 'override', value: ['+85221111111'] } },
    })
    await expect(
      prepareFeatureLocationFormCorrection({} as Database, {
        featureId: 'feature',
        organisationId: 'org',
        actorId: 'actor',
        guard: sql`1`,
        previous,
        content,
        reset: {
          expectedRevision: required(previous.placement.location).associationVersion,
          names: [],
          location: false,
          phoneNumber: true,
        },
        authorizeOrganisation: async () => {},
      }),
    ).rejects.toThrow('LOCATION_CHANGED')
    expect(prepareOrganisationLocationWrite).not.toHaveBeenCalled()
  })
  it('inherits the reselected address and empty phone override without publishing or renaming', async () => {
    const { previous, content } = setup()
    const facts = {
      names: { en: 'Library' },
      phoneNumber: ['+85221234567'],
      brands: [],
      location: {
        geometry: {
          type: 'Point' as const,
          coordinates: [114, 22] as [number, number],
        },
        address: emptyFeatureAddress({ en: '35 Aberdeen Street' }).source,
      },
    }
    const binding = required(previous.placement.location)
    binding.occupancyRevisionId = null
    binding.addressRevisionId = null
    binding.acceptancePolicy = { nameMode: 'independent' }
    binding.acceptedOverrides = {
      phoneNumber: { mode: 'override', value: [] },
      location: {
        mode: 'override',
        scope: 'address',
        value: {
          ...facts.location,
          address: JSON.parse(
            JSON.stringify(emptyFeatureAddress({ en: 'PMQ' }).source),
          ),
        },
      },
    }
    content.placement.location = structuredClone(binding)
    vi.mocked(readOrganisationLocation).mockResolvedValueOnce({
      revision: 'newer',
      overrides: { location: { mode: 'inherit' }, phoneNumber: { mode: 'clear' } },
    })
    const reset = reselectLocation(
      {
        ...binding,
        version: binding.associationVersion,
        overrideFields: ['location', 'phoneNumber'],
        canRelease: true,
      },
      binding,
    )
    vi.mocked(readLocationResetSources).mockResolvedValue({
      facts,
      locationFacts: facts,
    } as never)
    await prepareFeatureLocationFormCorrection(
      { get: async () => ({ projectId: 'project' }) } as unknown as Database,
      {
        featureId: 'feature',
        organisationId: 'org',
        actorId: 'actor',
        guard: sql`1`,
        previous,
        content,
        reset: required(reset),
        authorizeOrganisation: async () => {},
      },
    )
    expect(content.placement.location?.acceptedOverrides).toMatchObject({
      location: { mode: 'inherit' },
      phoneNumber: { mode: 'inherit' },
    })
    expect(content.placement.location?.acceptancePolicy).toEqual(
      binding.acceptancePolicy,
    )
    expect(content.translations.en.title).toEqual(previous.translations.en.title)
    expect(prepareOrganisationLocationWrite).not.toHaveBeenCalled()
    expect(prepareSharedLocationCorrection).not.toHaveBeenCalled()
  })
  it('keeps the inherited phone when a subsequent private address edit merges a newer head', async () => {
    const { previous, content } = setup()
    for (const data of [previous, content]) {
      const binding = required(data.placement.location)
      binding.occupancyRevisionId = null
      binding.addressRevisionId = null
      binding.acceptedOverrides = {
        location: { mode: 'inherit' },
        phoneNumber: { mode: 'inherit' },
      }
    }
    content.placement.addressMeta = {
      address: JSON.parse(
        JSON.stringify(emptyFeatureAddress({ en: '35B Aberdeen Street' })),
      ),
    }
    vi.mocked(readOrganisationLocation).mockResolvedValueOnce({
      revision: 'other-feature',
      overrides: {
        location: { mode: 'inherit' },
        phoneNumber: { mode: 'override', value: [] },
      },
    })
    const facts = {
      names: {},
      phoneNumber: ['+85221234567'],
      brands: [],
      location: {
        geometry: { type: 'Point', coordinates: [114, 22] },
        address: emptyFeatureAddress().source,
      },
    }
    vi.mocked(readLocationResetSources).mockResolvedValue({
      facts,
      locationFacts: facts,
    } as never)
    await prepareFeatureLocationFormCorrection(
      { get: async () => ({ projectId: 'project' }) } as unknown as Database,
      {
        featureId: 'feature',
        organisationId: 'org',
        actorId: 'actor',
        guard: sql`1`,
        previous,
        content,
        fieldModes: { location: 'internal' },
        authorizeOrganisation: async () => {},
      },
    )
    expect(content.placement.location?.acceptedOverrides).toMatchObject({
      location: { mode: 'override', scope: 'address' },
      phoneNumber: { mode: 'inherit' },
    })
    expect(prepareSharedLocationCorrection).not.toHaveBeenCalled()
  })
  it('resets the phone override to accepted source evidence without adopting a new shared head', async () => {
    const { previous, content } = setup()
    for (const value of [previous, content]) {
      value.properties.structured.selection.definition.key = 'phoneNumber'
      value.properties.structured.selection.value = '["+85220000000"]'
      required(value.placement.location).acceptedOverrides = {
        phoneNumber: { mode: 'override', value: ['+85220000000'] },
      }
      required(value.placement.location).acceptancePolicy = {
        factsSharedFields: [{ field: 'phoneNumber', revision: 'accepted-shared' }],
      }
    }
    const facts = {
      names: { en: 'Place' },
      phoneNumber: ['+85229999999'],
      brands: [],
      location: {
        geometry: { type: 'Point', coordinates: [114, 22] },
        address: emptyFeatureAddress().source,
      },
    }
    vi.mocked(readLocationResetSources).mockResolvedValueOnce({
      facts,
      locationFacts: facts,
    } as never)
    vi.mocked(readOrganisationLocation).mockResolvedValueOnce({
      revision: 'newer',
      overrides: {
        phoneNumber: { mode: 'override', value: ['+85220000000'] },
        websites: { mode: 'clear' },
      },
    })
    const result = await prepareFeatureLocationFormCorrection(
      { get: async () => ({ projectId: 'project' }) } as unknown as Database,
      {
        featureId: 'feature',
        organisationId: 'org',
        actorId: 'actor',
        guard: sql`1`,
        previous,
        content,
        reset: {
          expectedRevision: required(previous.placement.location).associationVersion,
          names: [],
          location: false,
          phoneNumber: true,
        },
        authorizeOrganisation: async () => {},
      },
    )
    expect(content.placement.location?.acceptedOverrides.phoneNumber).toEqual({
      mode: 'inherit',
    })
    expect(content.placement.location?.acceptedOverrides.websites).toBeUndefined()
    expect(prepareOrganisationLocationWrite).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        overrides: expect.objectContaining({ websites: { mode: 'clear' } }),
      }),
    )
    expect(content.properties.structured.selection.value).toBe('["+85229999999"]')
    expect(result.comparison.properties.structured).toEqual(
      content.properties.structured,
    )
    expect(readLocationResetSources).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({
        factsRevisionId: previous.placement.location?.factsRevisionId,
        acceptancePolicy: previous.placement.location?.acceptancePolicy,
      }),
    )
    expect(prepareSharedLocationCorrection).not.toHaveBeenCalled()
  })
  it.each(['', '[]'])(
    'retains an explicit empty phone override for %j',
    async value => {
      const { previous, content } = setup()
      for (const item of [previous, content])
        item.properties.structured.selection.definition.key = 'phoneNumber'
      previous.properties.structured.selection.value = '["+85221234567"]'
      content.properties.structured.selection.value = value
      await prepareFeatureLocationFormCorrection({} as Database, {
        featureId: 'feature',
        organisationId: 'org',
        actorId: 'actor',
        guard: sql`1`,
        previous,
        content,
        authorizeOrganisation: async () => {},
      })
      expect(content.placement.location?.acceptedOverrides.phoneNumber).toEqual({
        mode: 'override',
        value: [],
      })
      expect(prepareSharedLocationCorrection).not.toHaveBeenCalled()
    },
  )
  it('keeps unlinked phone edits Feature-owned', async () => {
    const { previous, content } = setup()
    previous.placement.location = null
    content.placement.location = null
    content.properties.structured.selection.definition.key = 'phoneNumber'
    content.properties.structured.selection.value = '["+85221234567"]'
    const authorizeOrganisation = vi.fn()
    const result = await prepareFeatureLocationFormCorrection({} as Database, {
      featureId: 'feature',
      organisationId: 'org',
      actorId: 'actor',
      guard: sql`1`,
      previous,
      content,
      authorizeOrganisation,
    })
    expect(result.queries).toEqual([])
    expect(authorizeOrganisation).not.toHaveBeenCalled()
    expect(prepareSharedLocationCorrection).not.toHaveBeenCalled()
  })
  it('requires Organisation override authority for a linked universal phone field', async () => {
    const { previous, content } = setup()
    previous.properties.structured.selection.definition.key = 'phoneNumber'
    content.properties.structured.selection.definition.key = 'phoneNumber'
    content.properties.structured.selection.definition.component = 'PhoneField'
    content.properties.structured.selection.value = '["+85221234567"]'
    await expect(
      prepareFeatureLocationFormCorrection({} as Database, {
        featureId: 'feature',
        organisationId: 'org',
        actorId: 'actor',
        guard: sql`1`,
        previous,
        content,
      }),
    ).rejects.toThrow('ORGANISATION_LOCATION_EDIT_FORBIDDEN')
  })
  it('keeps display preferences Feature-owned without association or Organisation writes', async () => {
    const { previous, content } = setup()
    content.placement.addressMeta = {
      address: JSON.parse(
        JSON.stringify({
          ...emptyFeatureAddress(),
          locationDisplayMode: 'plus_code',
          markerCoordinates: [114, 22],
        }),
      ),
    }
    const authorizeOrganisation = vi.fn()
    const result = await prepareFeatureLocationFormCorrection({} as Database, {
      featureId: 'feature',
      organisationId: 'org',
      actorId: 'actor',
      guard: sql`1`,
      previous,
      content,
      authorizeOrganisation,
    })
    expect(authorizeOrganisation).not.toHaveBeenCalled()
    expect(result.queries).toEqual([])
    expect(content.placement.location).toEqual(previous.placement.location)
    expect(result.authorized).toBe(true)
  })
  it('retains the pinned Location point for address edits without provider coordinates', async () => {
    const { previous, content } = setup()
    content.placement.addressMeta = {
      address: JSON.parse(
        JSON.stringify({
          ...emptyFeatureAddress(),
          overrides: { en: { buildingNumberExpression: '1B' } },
          markerCoordinates: [115, 23],
        }),
      ),
    }
    const facts = {
      names: {},
      phoneNumber: [],
      brands: [],
      location: {
        geometry: { type: 'Point', coordinates: [114, 22] },
        address: emptyFeatureAddress().source,
      },
    }
    vi.mocked(readLocationResetSources).mockResolvedValue({
      facts,
      locationFacts: facts,
    } as never)
    await prepareFeatureLocationFormCorrection(
      {
        get: vi.fn(async () => ({ projectId: 'project' })),
      } as unknown as Database,
      {
        featureId: 'feature',
        organisationId: 'org',
        actorId: 'actor',
        guard: sql`1`,
        previous,
        content,
        authorizeOrganisation: async () => {},
      },
    )
    expect(content.placement.location?.acceptedOverrides.location).toMatchObject({
      mode: 'override',
      value: { geometry: { coordinates: [114, 22] } },
    })
  })
  it('rotates the association and membership tokens when accepted evidence changes', async () => {
    const { previous, content } = setup()
    content.translations.en.title.value = 'Corrected name'
    await prepareFeatureLocationFormCorrection({} as Database, {
      featureId: 'feature',
      organisationId: 'org',
      actorId: 'actor',
      guard: sql`1`,
      previous,
      content,
      authorizeOrganisation: async () => {},
    })
    expect(content.placement.location?.associationVersion).not.toBe(
      previous.placement.location?.associationVersion,
    )
    expect(content.placement.location?.memberships[0].bindingVersion).toBe(
      content.placement.location?.associationVersion,
    )
    expect(content.placement.location?.factsOrganisationRevision).toBe('org-next')
  })
})
