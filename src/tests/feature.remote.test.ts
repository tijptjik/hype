// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('#lib/db/services/automaticTranslation.js', () => ({
  prepareAutomaticTranslationSubmission: vi.fn(async () => {}),
  preparePropertyTranslationSubmission: vi.fn(async () => {}),
}))
vi.mock('#lib/api/services/automaticTranslations.js', () => ({
  scheduleAutomaticTranslations: vi.fn(),
  schedulePropertyTranslations: vi.fn(),
  scheduleFeaturePropertyTranslations: vi.fn(),
}))

import { readFeaturePresentationPolicy } from '#lib/db/services/featurePresentationPolicy.js'
vi.mock('#lib/db/services/featureParentTransfer.js', async importOriginal => ({
  ...(await importOriginal<
    typeof import('#lib/db/services/featureParentTransfer.js')
  >()),
  reconcileFeatureTransferProperties: vi.fn(
    async (_db, _id, _destination, properties) => ({
      properties,
      ids: [],
      unchanged: {},
    }),
  ),
}))
// Translation receipt validation has its own fixtures; this suite checks Feature authorization routing.
vi.mock('#lib/db/services/historicalLayers.js', () => ({
  historicalSourceLayerId: vi.fn(async () => null),
}))
vi.mock('#lib/db/services/featurePresentationPolicy.js', () => ({
  readFeaturePresentationPolicy: vi.fn(async () => ({
    allowDescriptions: true,
    locationBasedNames: false,
  })),
}))

const { previewConditions } = vi.hoisted(() => ({
  previewConditions: vi.fn(async () => ({ conditions: [], filtersToApply: {} })),
}))
vi.mock('#lib/api/services/publicationPreview.js', () => ({
  publicationPreviewConditions: previewConditions,
}))

// Panel query registration is isolated from this resource's authorization fixtures.
vi.mock('#lib/api/resources.remote.js', () => ({}))
import { z } from 'zod'
import { createAuthzMatrixReporter } from './authz-matrix-report'
import { mockedRemoteModule, withRemoteMeta } from './remote-function-mock'
// API
import * as remoteModule from '#lib/api/feature.remote.js'
const remote = mockedRemoteModule(remoteModule)
import { authorizeFeatureUpdateForSubmission } from '#lib/api/services/authz/feature.js'

const {
  mockAuthorizeFeatureListForContext,
  mockAuthorizeFeatureReadForProbe,
  mockAuthorizeFeatureAdminReadForProbe,
  mockAuthorizeFeatureCreateForSubmission,
  mockAuthorizeFeatureUpdateForSubmission,
  mockAuthorizeFeaturePublishForSubmission,
  mockAuthorizeFeatureDeleteForSubmission,
  mockProbeFeatureQuery,
  mockResolveFeatureCommandProbe,
  mockProbeFeatureForUpdate,
  mockProbeLayerForUpdate,
  mockListFeatures,
  mockLoadFeature,
  mockSaveFeatureFormRevision,
  mockSaveUnlinkedFeatureForm,
  mockSaveLinkedFeatureForm,
  mockCreateFeatureForm,
  mockCreateI18n,
  mockCreateProperties,
  mockUpdateFeatureByIdWithConcurrency,
  mockUpdateFeaturePublishedStateById,
  mockUpdateFeatureArchivedStateById,
  mockUpdateI18n,
  mockUpdateProperties,
  mockPublishAllFeatureImagesExceptResearch,
  mockPublishAllImagesWithPublicIntent,
  mockToQueryConditions,
  mockToLookupConditions,
  mockToRequestedListState,
  mockToFeatureProfile,
  mockGetFeatureWithRelations,
  mockToListResponseShape,
  mockToEntityResponseShape,
  mockToComparableFeatureProperties,
  mockGuardedContext,
} = vi.hoisted(() => ({
  mockAuthorizeFeatureListForContext: vi.fn(
    (): { allowed: boolean; code?: string } => ({ allowed: true }),
  ),
  mockAuthorizeFeatureReadForProbe: vi.fn((): { allowed: boolean; code?: string } => ({
    allowed: true,
  })),
  mockAuthorizeFeatureAdminReadForProbe: vi.fn(
    (): { allowed: boolean; code?: string } => ({ allowed: true }),
  ),
  mockAuthorizeFeatureCreateForSubmission: vi.fn(
    (): { allowed: boolean; code?: string } => ({ allowed: true }),
  ),
  mockAuthorizeFeatureUpdateForSubmission: vi.fn<
    typeof authorizeFeatureUpdateForSubmission
  >(() => ({ allowed: true })),
  mockAuthorizeFeaturePublishForSubmission: vi.fn(
    (): { allowed: boolean; code?: string } => ({ allowed: true }),
  ),
  mockAuthorizeFeatureDeleteForSubmission: vi.fn(
    (): { allowed: boolean; code?: string } => ({ allowed: true }),
  ),
  mockProbeFeatureQuery: vi.fn(async (): Promise<unknown> => null),
  mockResolveFeatureCommandProbe: vi.fn(),
  mockProbeFeatureForUpdate: vi.fn(async (): Promise<unknown> => null),
  mockProbeLayerForUpdate: vi.fn(async (): Promise<unknown> => null),
  mockListFeatures: vi.fn(async (..._args: unknown[]) => ({
    data: [],
    limit: 20,
    offset: 0,
    totalCount: 0,
  })),
  mockLoadFeature: vi.fn(async (): Promise<unknown> => null),
  mockSaveFeatureFormRevision: vi.fn<
    (
      ...args: unknown[]
    ) => Promise<
      | { status: 'legacy' }
      | { status: 'applied'; revisionId: string; modifiedAt: string }
    >
  >(async () => ({ status: 'legacy' })),
  mockSaveUnlinkedFeatureForm: vi.fn(
    async (): Promise<unknown> => ({
      id: 'feature-1',
      modifiedAt: '2026-03-18T00:00:01.000Z',
    }),
  ),
  mockSaveLinkedFeatureForm: vi.fn(
    async (): Promise<
      import('#lib/db/services/locationEdit.js').LinkedFeatureSaveResult
    > => ({ status: 'unlinked' }),
  ),
  mockCreateFeatureForm: vi.fn(async () => ({
    id: 'feature-1',
    modifiedAt: '2026-03-18T00:00:01.000Z',
  })),
  mockCreateI18n: vi.fn(async () => undefined),
  mockCreateProperties: vi.fn(async () => undefined),
  mockUpdateFeatureByIdWithConcurrency: vi.fn(async (): Promise<unknown> => null),
  mockUpdateFeaturePublishedStateById: vi.fn(async (): Promise<unknown> => null),
  mockUpdateFeatureArchivedStateById: vi.fn(async (): Promise<unknown> => null),
  mockUpdateI18n: vi.fn(async () => undefined),
  mockUpdateProperties: vi.fn(async () => undefined),
  mockPublishAllFeatureImagesExceptResearch: vi.fn(async () => true),
  mockPublishAllImagesWithPublicIntent: vi.fn(async () => undefined),
  mockToQueryConditions: vi.fn((..._args: unknown[]) => ({
    conditions: [],
    filtersToApply: {},
  })),
  mockToLookupConditions: vi.fn((params: unknown) => params),
  mockToRequestedListState: vi.fn(() => ({ isPublished: true, isArchived: false })),
  mockToFeatureProfile: vi.fn((value: unknown, fallback: string) =>
    typeof value === 'string' ? value : fallback,
  ),
  mockGetFeatureWithRelations: vi.fn(() => ({})),
  mockToListResponseShape: vi.fn(async (value: unknown) => value),
  mockToEntityResponseShape: vi.fn((value: unknown) => ({ data: value })),
  mockToComparableFeatureProperties: vi.fn((value: unknown) => value),
  mockGuardedContext: vi.fn(),
}))

vi.mock('#lib/api/server/guarded.js', () => ({
  guardedQuery: (_schema: unknown, handler: unknown) =>
    withRemoteMeta(async (input: unknown) => {
      return (handler as (payload: unknown, ctx: unknown) => Promise<unknown>)(
        input,
        await mockGuardedContext(),
      )
    }, 'query'),
  guardedBatchByIdQuery: (_schema: unknown, fn: unknown) =>
    withRemoteMeta(async (input: { id: string }) => {
      const resolver = await (
        fn as (params: {
          args: Array<{ id: string }>
          ids: string[]
          ctx: unknown
        }) => Promise<(arg: { id: string }) => unknown>
      )({
        args: [input],
        ids: [input.id],
        ctx: await mockGuardedContext(),
      })

      return resolver(input)
    }, 'query'),
  guardedBatchQuery: (_schema: unknown, fn: unknown) =>
    withRemoteMeta(async (input: Record<string, unknown>) => {
      const resolver = await (
        fn as (
          payloads: Array<Record<string, unknown>>,
          ctx: unknown,
        ) => Promise<(arg: Record<string, unknown>) => unknown>
      )([input], await mockGuardedContext())

      return resolver(input)
    }, 'query'),
  guardedCommand: (_schema: unknown, handler: unknown) =>
    withRemoteMeta(async (input: unknown) => {
      return (handler as (payload: unknown, ctx: unknown) => Promise<unknown>)(
        input,
        await mockGuardedContext(),
      )
    }, 'command'),
  guardedForm: (_schema: unknown, handler: unknown) =>
    withRemoteMeta(async (input: unknown, invalid: (message: string) => never) => {
      const issue = (() => {
        const issueBuilder = (message: string) => message
        issueBuilder.data = new Proxy(
          {},
          {
            get: () => (message: string) => message,
          },
        )
        return issueBuilder
      })()

      return (
        handler as (
          payload: unknown,
          ctx: {
            db: unknown
            user: Record<string, unknown>
            userRoles: unknown[]
            invalid: (message: string) => never
            issue: unknown
            isAdminRequest: boolean
            event: { locals: { hub: { id: string | null } }; url: URL }
          },
        ) => Promise<unknown>
      )(input, {
        ...(await mockGuardedContext()),
        invalid,
        issue,
      })
    }, 'form'),
}))

vi.mock('@sveltejs/kit', () => ({
  error: (status: number, message: string) => {
    const err = new Error(message) as Error & { status: number }
    err.status = status
    throw err
  },
}))

vi.mock('#lib/api/index.js', () => ({
  getValidQueryParams: (_table: unknown, params: object, defaults?: object) => ({
    ...defaults,
    ...params,
  }),
}))

vi.mock('#lib/api/services/index.js', () => ({
  getDuplicateValues: (values: string[]) => {
    const seen = new Set<string>()
    const duplicates: string[] = []
    for (const value of values) {
      if (seen.has(value)) duplicates.push(value)
      seen.add(value)
    }
    return duplicates
  },
  requireValue: <T>(value: T | null | undefined, onEmpty: () => never): T => {
    if (value === null || value === undefined) return onEmpty()
    return value
  },
  toBooleanStateResponseShape: (
    value: Record<string, unknown>,
    stateKey: 'isPublished' | 'isArchived',
  ) => ({
    data: {
      id: value.id,
      [stateKey]: value[stateKey],
    },
  }),
  toCreatedResponseShape: (value: { id: string; modifiedAt: string }) => ({
    data: {
      id: value.id,
      modifiedAt: value.modifiedAt,
    },
  }),
}))

vi.mock('#lib/api/services/feature.js', () => ({
  getFeatureWithRelations: mockGetFeatureWithRelations,
  toComparableFeatureProperties: mockToComparableFeatureProperties,
  toEntityResponseShape: mockToEntityResponseShape,
  toFeatureProfile: mockToFeatureProfile,
  toListResponseShape: mockToListResponseShape,
  toLookupConditions: mockToLookupConditions,
  toQueryConditions: mockToQueryConditions,
  toRequestedListState: mockToRequestedListState,
}))

vi.mock('#lib/api/services/authz/index.js', async importOriginal => ({
  ...(await importOriginal<typeof import('#lib/api/services/authz/index.js')>()),
  authorizeFeatureAdminReadForProbe: mockAuthorizeFeatureAdminReadForProbe,
  authorizeFeatureCreateForSubmission: mockAuthorizeFeatureCreateForSubmission,
  authorizeFeatureDeleteForSubmission: mockAuthorizeFeatureDeleteForSubmission,
  authorizeFeatureListForContext: mockAuthorizeFeatureListForContext,
  authorizeFeaturePublishForSubmission: mockAuthorizeFeaturePublishForSubmission,
  authorizeFeatureReadForProbe: mockAuthorizeFeatureReadForProbe,
  authorizeFeatureUpdateForSubmission: mockAuthorizeFeatureUpdateForSubmission,
  ensureFeatureCommandAllowed: (
    decision: { allowed: boolean; code?: string },
    toIssueDetailMessage?: (code: string) => string,
  ) => {
    if (decision.allowed) return
    const err = new Error(
      toIssueDetailMessage?.(decision.code ?? 'INSUFFICIENT_ROLE') ??
        decision.code ??
        'INSUFFICIENT_ROLE',
    ) as Error & { status: number }
    err.status = 403
    throw err
  },
  toAuthMessage: (code: string) => code,
  toIssueDetailMessage: (code: string) => code,
}))

vi.mock('#lib/db/services/featureFormRevision.js', () => ({
  saveFeatureFormRevision: mockSaveFeatureFormRevision,
}))
vi.mock('#lib/db/services/featureCommandScope.js', () => ({
  buildFeatureCommandScopeGuard: vi.fn(() => true),
}))

vi.mock('#lib/db/services/featureFormSave.js', () => ({
  createFeatureForm: mockCreateFeatureForm,
  saveUnlinkedFeatureForm: mockSaveUnlinkedFeatureForm,
}))

vi.mock('#lib/db/services/locationEdit.js', () => ({
  saveLinkedFeatureForm: mockSaveLinkedFeatureForm,
}))

vi.mock('#lib/db/services/feature.js', () => ({
  createFeature: mockCreateFeatureForm,
  createI18n: mockCreateI18n,
  createProperties: mockCreateProperties,
  getFeature: mockLoadFeature,
  listFeatures: mockListFeatures,
  probeFeatureForUpdate: mockProbeFeatureForUpdate,
  probeFeatureQuery: mockProbeFeatureQuery,
  resolveFeatureCommandProbe: mockResolveFeatureCommandProbe,
  updateFeatureArchivedStateById: mockUpdateFeatureArchivedStateById,
  updateFeatureByIdWithConcurrency: mockUpdateFeatureByIdWithConcurrency,
  updateFeaturePublishedStateById: mockUpdateFeaturePublishedStateById,
  updateI18n: mockUpdateI18n,
  updateProperties: mockUpdateProperties,
}))

vi.mock('#lib/db/services/layer.js', () => ({
  probeLayerForUpdate: mockProbeLayerForUpdate,
}))

vi.mock('#lib/db/services/image.js', () => ({
  publishAllFeatureImagesExceptResearch: mockPublishAllFeatureImagesExceptResearch,
  publishAllImagesWithPublicIntent: mockPublishAllImagesWithPublicIntent,
}))

vi.mock('#lib/db/schema/index.js', async importOriginal => await importOriginal())

vi.mock('#lib/db/zod/index.js', () => ({
  FeatureFormData: {
    safeParse: vi.fn((value: unknown) => ({ success: true, data: value })),
  },
  GetQueryParamsSchema: {},
  ListQueryParamsSchema: {},
  PublishFeatureImagesSchema: {},
  PublishFeatureSchema: {},
  RemoveFeatureSchema: {},
}))

vi.mock('#lib/db/zod/form.js', () => ({
  FormBoolean: z.coerce.boolean<boolean>(),
}))

vi.mock('#lib/i18n.js', async importOriginal => {
  const actual = await importOriginal<typeof import('#lib/i18n.js')>()
  return {
    ...actual,
    getLocale: vi.fn(() => 'en'),
  }
})

const matrix = createAuthzMatrixReporter('feature.remote')

const recordMatrix = (row: {
  action: string
  scenario: string
  actor: string
  expected: boolean
  actual: boolean
  code?: string
}): void => {
  matrix.record(row)
  expect(row.actual).toBe(row.expected)
}

const throwingInvalid = (message: string): never => {
  throw new Error(message)
}

afterAll(() => {
  matrix.flush()
})

describe('feature.remote authz matrix', () => {
  beforeEach(() => {
    // Reuse the stateless handlers; reset their mocked dependencies for each case.
    vi.clearAllMocks()
    vi.mocked(readFeaturePresentationPolicy).mockResolvedValue({
      allowDescriptions: true,
      locationBasedNames: false,
    })
    mockSaveFeatureFormRevision.mockResolvedValue({ status: 'legacy' })
    mockSaveLinkedFeatureForm.mockResolvedValue({ status: 'unlinked' })

    mockAuthorizeFeatureListForContext.mockReturnValue({ allowed: true })
    mockAuthorizeFeatureReadForProbe.mockReturnValue({ allowed: true })
    mockAuthorizeFeatureAdminReadForProbe.mockReturnValue({ allowed: true })
    mockAuthorizeFeatureCreateForSubmission.mockReturnValue({ allowed: true })
    mockAuthorizeFeatureUpdateForSubmission.mockReturnValue({ allowed: true })
    mockAuthorizeFeaturePublishForSubmission.mockReturnValue({ allowed: true })
    mockAuthorizeFeatureDeleteForSubmission.mockReturnValue({ allowed: true })
    mockToQueryConditions.mockReturnValue({ conditions: [], filtersToApply: {} })
    mockToRequestedListState.mockReturnValue({
      isPublished: true,
      isArchived: false,
    })
    mockToFeatureProfile.mockImplementation((value: unknown, fallback: string) =>
      typeof value === 'string' ? value : fallback,
    )
    mockToEntityResponseShape.mockImplementation((value: unknown) => ({ data: value }))
    mockToListResponseShape.mockImplementation(async (value: unknown) => value)

    mockGuardedContext.mockResolvedValue({
      db: {
        get: vi.fn(async () => ({
          n: 0,
          definition: null,
          namingRules: '{}',
          version: 0,
        })),
        query: { property: { findMany: vi.fn().mockResolvedValue([]) } },
      },
      user: { id: 'u-1', isAnonymous: false, superAdmin: false },
      userRoles: [],
      isAdminRequest: true,
      event: {
        locals: { hub: { id: 'hub-a' } },
        url: new URL('https://example.test/admin/features'),
      },
    })

    mockProbeFeatureQuery.mockResolvedValue({
      id: 'feature-1',
      organisationId: 'org-1',
      projectId: 'project-1',
      layerId: 'layer-1',
      resourceHubId: 'hub-a',
      isPublished: true,
      isArchived: false,
    })
    mockResolveFeatureCommandProbe.mockResolvedValue({
      id: 'feature-1',
      organisationId: 'org-1',
      projectId: 'project-1',
      layerId: 'layer-1',
      resourceHubId: 'hub-a',
    })
    mockProbeFeatureForUpdate.mockResolvedValue({
      id: 'feature-1',
      organisationId: 'org-1',
      projectId: 'project-1',
      layerId: 'layer-1',
      resourceHubId: 'hub-a',
      contributorId: 'u-2',
      geometry: { type: 'Point', coordinates: [114.1, 22.3] },
      addressMeta: { street: 'Main' },
      isPendingReview: false,
      isIntangible: false,
      isVisitable: true,
      modifiedAt: '2026-03-18T00:00:00.000Z',
    })
    mockProbeLayerForUpdate.mockResolvedValue({
      id: 'layer-1',
      organisationId: 'org-1',
      projectId: 'project-1',
      hubId: 'hub-a',
    })
    mockLoadFeature.mockResolvedValue({
      id: 'feature-1',
      i18n: { en: { name: 'Feature' } },
      properties: [],
    })
    mockUpdateFeatureByIdWithConcurrency.mockResolvedValue({
      id: 'feature-1',
      modifiedAt: '2026-03-18T00:00:01.000Z',
    })
    mockUpdateFeaturePublishedStateById.mockResolvedValue({
      id: 'feature-1',
      isPublished: true,
    })
    mockUpdateFeatureArchivedStateById.mockResolvedValue({
      id: 'feature-1',
      isArchived: true,
    })
  }, 15_000)

  it('getFeatures denies when list authz denies', async () => {
    mockAuthorizeFeatureListForContext.mockReturnValue({
      allowed: false,
      code: 'INSUFFICIENT_ROLE',
    })

    await expect(
      remote.getFeatures({ conditions: { isPublished: false } }),
    ).rejects.toMatchObject({ status: 403 })

    recordMatrix({
      action: 'getFeatures',
      scenario: 'list denied',
      actor: 'unauthorized',
      expected: false,
      actual: false,
      code: 'INSUFFICIENT_ROLE',
    })
    expect(mockListFeatures).not.toHaveBeenCalled()
  })

  it('ID traversal enforces list authorization before reading and caps every page', async () => {
    mockAuthorizeFeatureListForContext.mockReturnValueOnce({
      allowed: false,
      code: 'INSUFFICIENT_ROLE',
    })
    await expect(
      remote.getFeatureIds({ meta: { isAdminRequest: true, profile: 'card' } }),
    ).rejects.toMatchObject({ status: 403 })
    expect(mockListFeatures).not.toHaveBeenCalled()
    await remote.getFeatureIds({
      pagination: { limit: 999, offset: 250 },
      meta: { isAdminRequest: true, profile: 'card' },
    })
    expect(mockListFeatures).toHaveBeenCalledWith(
      expect.anything(),
      {},
      expect.any(Array),
      expect.anything(),
      { limit: 250, offset: 250 },
      undefined,
      expect.objectContaining({ idsOnly: true }),
    )
    expect(mockGetFeatureWithRelations).not.toHaveBeenCalled()
    expect(mockToListResponseShape).not.toHaveBeenCalled()
  })

  it('forwards authorized preview intent to list galleries and rejects denied previews before reading', async () => {
    const publicationPreview = {
      type: 'feature' as const,
      id: 'feature-1',
      publishChildren: false,
    }
    await remote.getFeatures({ meta: { publicationPreview } })
    expect(previewConditions).toHaveBeenCalled()
    expect(mockListFeatures.mock.calls.at(-1)?.[3]).toMatchObject({
      isAdminRequest: false,
    })
    expect(mockListFeatures.mock.calls.at(-1)?.[6]).toMatchObject({
      publicationPreview: true,
    })
    mockListFeatures.mockClear()
    previewConditions.mockRejectedValueOnce(
      Object.assign(new Error('INSUFFICIENT_ROLE'), { status: 403 }),
    )
    await expect(
      remote.getFeatures({ meta: { publicationPreview } }),
    ).rejects.toMatchObject({ status: 403 })
    expect(mockListFeatures).not.toHaveBeenCalled()
  })

  it('getFeatures allows admin-scoped unpublished list requests', async () => {
    await remote.getFeatures({
      conditions: { isPublished: false, isArchived: false },
      meta: { isAdminRequest: true },
    })
    expect(mockListFeatures.mock.calls.at(-1)?.[3]).toMatchObject({
      isAdminRequest: true,
    })

    expect(mockToQueryConditions).toHaveBeenCalledWith(
      expect.any(Object),
      expect.any(Object),
      true,
      expect.objectContaining({ isPublished: false, isArchived: false }),
      expect.any(Array),
      undefined,
      'hub-a',
    )
    recordMatrix({
      action: 'getFeatures',
      scenario: 'list allowed',
      actor: 'authorized',
      expected: true,
      actual: true,
    })
  })

  it('getFeature denies when read authz denies', async () => {
    mockAuthorizeFeatureReadForProbe.mockReturnValue({
      allowed: false,
      code: 'INSUFFICIENT_ROLE',
    })

    await expect(
      remote.getFeature({ ref: 'feature-1', refKey: 'id' }),
    ).rejects.toMatchObject({ status: 403 })

    recordMatrix({
      action: 'getFeature',
      scenario: 'read denied',
      actor: 'unauthorized',
      expected: false,
      actual: false,
      code: 'INSUFFICIENT_ROLE',
    })
    expect(mockLoadFeature).not.toHaveBeenCalled()
  })

  it('matches persisted drafts only for scoped admin detail reads', async () => {
    const ref = 'feature-1'
    mockProbeFeatureQuery.mockResolvedValue({
      id: ref,
      isDraft: true,
      isArchived: false,
      isPublished: false,
    })
    const admin = { ref, meta: { isAdminRequest: true, profile: 'admin' as const } }
    mockAuthorizeFeatureAdminReadForProbe.mockReturnValueOnce({
      allowed: false,
      code: 'INSUFFICIENT_ROLE',
    })
    await expect(remote.getFeature(admin)).rejects.toMatchObject({ status: 403 })
    expect(mockLoadFeature).not.toHaveBeenCalled()
    await remote.getFeature(admin)
    expect(mockToQueryConditions.mock.calls.at(-1)?.[3]).toMatchObject({
      isDraft: true,
    })
    await remote.getFeature({ ref, meta: { profile: 'detail' } })
    expect(mockToQueryConditions.mock.calls.at(-1)?.[3]).toMatchObject({
      isDraft: false,
    })
    mockGuardedContext.mockResolvedValue({
      ...(await mockGuardedContext()),
      isAdminRequest: false,
    })
    await remote.getFeature({ ref, meta: { profile: 'admin' } })
    expect(mockToQueryConditions.mock.calls.at(-1)?.[3]).toMatchObject({
      isDraft: false,
    })
  })

  it('rejects import hydration without explicit admin intent', async () => {
    mockGuardedContext.mockResolvedValue({
      ...(await mockGuardedContext()),
      isAdminRequest: false,
    })

    await expect(remote.getFeatureForImport({ id: 'feature-1' })).rejects.toThrow(
      'INSUFFICIENT_ROLE',
    )
    expect(mockProbeFeatureQuery).not.toHaveBeenCalled()
  })

  it('does not hydrate an out-of-scope feature into the admin profile', async () => {
    mockAuthorizeFeatureAdminReadForProbe.mockReturnValue({
      allowed: false,
      code: 'INSUFFICIENT_ROLE',
    })

    const result = await remote.getFeatureForImport({ id: 'feature-1' })

    expect(result).toEqual({ data: null })
    expect(mockListFeatures).not.toHaveBeenCalled()
  })

  it('returns field validation issues for an incomplete form before any writes', async () => {
    const { FeatureFormData } = await import('#lib/db/zod/index.js')
    vi.mocked(FeatureFormData.safeParse).mockReturnValueOnce({
      success: false,
      error: { issues: [{ path: ['data', 'layerId'], message: 'Choose a layer' }] },
    } as never)
    const invalid = vi.fn((..._issues: unknown[]): never => {
      throw new Error('FORM_VALIDATION')
    })
    await expect(
      remote.featureForm(
        { meta: { mode: 'update' }, data: { i18n: { en: { name: '' } } } },
        invalid,
      ),
    ).rejects.toThrow('FORM_VALIDATION')
    expect(invalid).toHaveBeenCalled()
    expect(
      invalid.mock.calls[0].some(
        issue => typeof issue === 'object' && issue !== null && 'path' in issue,
      ),
    ).toBe(true)
    expect(mockCreateFeatureForm).not.toHaveBeenCalled()
  })

  it('featureForm create denies when create authz denies', async () => {
    mockAuthorizeFeatureCreateForSubmission.mockReturnValue({
      allowed: false,
      code: 'INSUFFICIENT_ROLE',
    })

    await expect(
      remote.featureForm(
        {
          meta: { mode: 'create' },
          data: {
            layerId: 'layer-1',
            contributorId: null,
            i18n: { en: { name: 'Feature' } },
            properties: [],
            geometry: { type: 'Point', coordinates: [114.1, 22.3] },
            addressMeta: {},
            isIntangible: false,
            isVisitable: true,
          },
        },
        throwingInvalid,
      ),
    ).rejects.toThrow('INSUFFICIENT_ROLE')

    recordMatrix({
      action: 'featureForm',
      scenario: 'create denied',
      actor: 'unauthorized',
      expected: false,
      actual: false,
      code: 'INSUFFICIENT_ROLE',
    })
    expect(mockCreateFeatureForm).not.toHaveBeenCalled()
  })

  it('rejects invalid persisted phone properties before creating a feature', async () => {
    mockGuardedContext.mockResolvedValue({
      ...(await mockGuardedContext()),
      db: {
        query: {
          property: {
            findMany: vi
              .fn()
              .mockResolvedValue([
                { id: 'phone', component: 'PhoneField', dataType: 'text' },
              ]),
          },
        },
      },
    })
    await expect(
      remote.featureForm(
        {
          meta: { mode: 'create' },
          data: {
            layerId: 'layer-1',
            i18n: { en: { name: 'Feature' } },
            properties: [{ propertyId: 'phone', value: 'not a phone number' }],
            geometry: { type: 'Point', coordinates: [114.1, 22.3] },
            addressMeta: {},
            isIntangible: false,
            isVisitable: true,
          },
        },
        throwingInvalid,
      ),
    ).rejects.toThrow()
    expect(mockCreateFeatureForm).not.toHaveBeenCalled()
    expect(mockCreateI18n).not.toHaveBeenCalled()
    expect(mockCreateProperties).not.toHaveBeenCalled()
  })

  it.each(['saved', 'conflict', 'review'] as const)(
    'routes linked form result %s without legacy relation writes',
    async status => {
      mockSaveLinkedFeatureForm.mockResolvedValue(
        status === 'saved'
          ? {
              status,
              geometryChanged: false,
              feature: {
                id: 'feature-1',
                modifiedAt: '2026-03-18T00:00:02.000Z',
              } as import('#lib/db/zod/schema/feature.types.js').FeatureDB,
            }
          : status === 'review'
            ? { status, reason: 'invalid-brand' }
            : { status },
      )
      const request = remote.featureForm(
        {
          meta: {
            id: 'feature-1',
            mode: 'update',
            updatedAt: '2026-03-18T00:00:00.000Z',
          },
          data: {
            organisationId: 'org-1',
            projectId: 'project-1',
            layerId: 'layer-1',
            contributorId: null,
            i18n: { en: { title: 'Edited feature' } },
            properties: [],
            geometry: { type: 'Point', coordinates: [114.2, 22.4] },
            addressMeta: {},
            isIntangible: false,
            isVisitable: true,
            isPendingReview: false,
          },
        },
        throwingInvalid,
      )
      if (status === 'saved')
        expect(await request).toEqual({
          data: { id: 'feature-1', modifiedAt: '2026-03-18T00:00:02.000Z' },
        })
      else
        await expect(request).rejects.toThrow(
          status === 'conflict' ? 'STALE_WRITE' : 'requires review',
        )
      expect(mockAuthorizeFeatureUpdateForSubmission).toHaveBeenCalled()
      expect(mockSaveLinkedFeatureForm).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          featureId: 'feature-1',
          projectId: 'project-1',
          actorId: 'u-1',
        }),
      )
      expect(mockUpdateFeatureByIdWithConcurrency).not.toHaveBeenCalled()
      expect(mockSaveUnlinkedFeatureForm).not.toHaveBeenCalled()
      expect(mockUpdateI18n).not.toHaveBeenCalled()
      expect(mockUpdateProperties).not.toHaveBeenCalled()
    },
  )

  it('preserves disabled descriptions and forces persisted Location naming on save', async () => {
    vi.mocked(readFeaturePresentationPolicy).mockResolvedValue({
      allowDescriptions: false,
      locationBasedNames: true,
    })
    mockLoadFeature.mockResolvedValue({
      id: 'feature-1',
      i18n: {
        en: { title: 'Venue', description: 'Retain this', descriptionGen: false },
      },
      properties: [],
    })
    await remote.featureForm(
      {
        meta: {
          id: 'feature-1',
          mode: 'update',
          updatedAt: '2026-03-18T00:00:00.000Z',
        },
        data: {
          organisationId: 'org-1',
          projectId: 'project-1',
          layerId: 'layer-1',
          contributorId: null,
          i18n: { en: { title: 'Venue', description: 'Discard this edit' } },
          properties: [],
          geometry: { type: 'Point', coordinates: [114.1, 22.3] },
          addressMeta: { street: 'Main' },
          isIntangible: false,
          isVisitable: true,
          isPendingReview: false,
          locationNameMode: 'independent',
        },
      },
      throwingInvalid,
    )
    expect(mockSaveLinkedFeatureForm).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        locationNameMode: 'inherit',
        i18n: {
          en: expect.objectContaining({
            description: 'Retain this',
            descriptionGen: false,
          }),
        },
      }),
    )
  })

  it('passes omitted Feature tabs through revision saving without clearing them or looking up a new parent', async () => {
    mockSaveFeatureFormRevision.mockResolvedValueOnce({
      status: 'applied',
      revisionId: 'partial',
      modifiedAt: '2026-03-18T00:00:01.000Z',
    })
    await remote.featureForm(
      {
        meta: {
          id: 'feature-1',
          updatedAt: '2026-03-18T00:00:00.000Z',
          mode: 'update',
          submittedTabs: ['fields'],
        },
        data: { properties: [] },
      },
      throwingInvalid,
    )
    expect(mockProbeLayerForUpdate).not.toHaveBeenCalled()
    expect(mockSaveFeatureFormRevision).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        expectedScope: expect.objectContaining({
          organisationId: 'org-1',
          projectId: 'project-1',
          layerId: 'layer-1',
        }),
        data: expect.objectContaining({ properties: [] }),
      }),
    )
    const saved = mockSaveFeatureFormRevision.mock.calls[0]?.[1] as
      | Parameters<
          typeof import('#lib/db/services/featureFormRevision.js').saveFeatureFormRevision
        >[1]
      | undefined
    expect(saved).not.toHaveProperty('authorizeSharedCorrection')
    expect(saved?.authorizeLocationCorrection).toBeTypeOf('function')
    expect(saved?.data.i18n).toBeUndefined()
    expect(saved?.data.geometry).toBeUndefined()
    expect(saved?.data.addressMeta).toBeUndefined()
    expect(saved?.data.isVisitable).toBeUndefined()
  })
  it('enrolled staff form saves return the accepted revision without rerunning legacy writers', async () => {
    mockSaveFeatureFormRevision.mockResolvedValueOnce({
      status: 'applied',
      revisionId: 'accepted',
      modifiedAt: '2026-03-18T00:00:01.000Z',
    })
    const result = await remote.featureForm(
      {
        meta: {
          id: 'feature-1',
          mode: 'update',
          updatedAt: '2026-03-18T00:00:00.000Z',
        },
        data: {
          organisationId: 'org-1',
          projectId: 'project-1',
          layerId: 'layer-1',
          contributorId: null,
          i18n: { en: { name: 'Feature 2' } },
          properties: [],
          geometry: { type: 'Point', coordinates: [114.2, 22.4] },
          addressMeta: { street: 'Changed' },
          isIntangible: true,
          isVisitable: false,
          isPendingReview: true,
        },
      },
      throwingInvalid,
    )

    expect(result).toEqual({
      data: { id: 'feature-1', modifiedAt: '2026-03-18T00:00:01.000Z' },
      revisionApplied: 'accepted',
    })
    expect(mockSaveLinkedFeatureForm).not.toHaveBeenCalled()
    expect(mockSaveUnlinkedFeatureForm).not.toHaveBeenCalled()
  })

  it('featureForm update allows changed field submission', async () => {
    const result = await remote.featureForm(
      {
        meta: {
          id: 'feature-1',
          mode: 'update',
          updatedAt: '2026-03-18T00:00:00.000Z',
        },
        data: {
          organisationId: 'org-1',
          projectId: 'project-1',
          layerId: 'layer-1',
          contributorId: null,
          i18n: { en: { name: 'Feature 2' } },
          properties: [],
          geometry: { type: 'Point', coordinates: [114.2, 22.4] },
          addressMeta: { street: 'Changed' },
          isIntangible: true,
          isVisitable: false,
          isPendingReview: true,
        },
      },
      throwingInvalid,
    )

    expect(mockAuthorizeFeatureUpdateForSubmission).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: expect.objectContaining({
          id: 'feature-1',
          projectId: 'project-1',
        }),
      }),
    )
    expect(result).toEqual({
      data: {
        id: 'feature-1',
        modifiedAt: '2026-03-18T00:00:01.000Z',
      },
    })
    recordMatrix({
      action: 'featureForm',
      scenario: 'update allowed',
      actor: 'authorized',
      expected: true,
      actual: true,
    })
  })

  it.each([false, true])(
    'translator feature update checks actual property changes (changed=%s)',
    async propertiesChanged => {
      mockAuthorizeFeatureUpdateForSubmission.mockImplementation(
        authorizeFeatureUpdateForSubmission,
      )
      mockGuardedContext.mockResolvedValue({
        ...(await mockGuardedContext()),
        userRoles: [{ type: 'project', role: 'translator', projectId: 'project-1' }],
      })
      const properties = [{ propertyId: 'property-1', value: 'original' }]
      mockLoadFeature.mockResolvedValue({
        id: 'feature-1',
        i18n: { en: { name: 'Feature' } },
        properties,
      })
      const submission = remote.featureForm(
        {
          meta: {
            id: 'feature-1',
            mode: 'update',
            updatedAt: '2026-03-18T00:00:00.000Z',
          },
          data: {
            organisationId: 'org-1',
            projectId: 'project-1',
            layerId: 'layer-1',
            i18n: { en: { name: 'Translated feature' } },
            properties: propertiesChanged
              ? [{ propertyId: 'property-1', value: 'changed' }]
              : properties,
            geometry: { type: 'Point', coordinates: [114.1, 22.3] },
            addressMeta: { street: 'Main' },
            isIntangible: false,
            isVisitable: true,
            isPendingReview: false,
          },
        },
        throwingInvalid,
      )

      if (propertiesChanged) {
        await expect(submission).rejects.toThrow('FIELD_FORBIDDEN')
        expect(mockUpdateFeatureByIdWithConcurrency).not.toHaveBeenCalled()
        expect(mockSaveUnlinkedFeatureForm).not.toHaveBeenCalled()
        expect(mockUpdateProperties).not.toHaveBeenCalled()
      } else {
        await expect(submission).resolves.toMatchObject({ data: { id: 'feature-1' } })
        expect(mockSaveUnlinkedFeatureForm).toHaveBeenCalledWith(
          expect.anything(),
          expect.objectContaining({ properties: undefined }),
        )
        expect(mockUpdateI18n).not.toHaveBeenCalled()
        expect(mockUpdateProperties).not.toHaveBeenCalled()
      }
    },
  )

  it.each(['inherit', 'clear', 'override'] as const)(
    'rejects translator Location brand %s before persistence',
    async mode => {
      mockAuthorizeFeatureUpdateForSubmission.mockImplementation(
        authorizeFeatureUpdateForSubmission,
      )
      mockGuardedContext.mockResolvedValue({
        ...(await mockGuardedContext()),
        userRoles: [{ type: 'project', role: 'translator', projectId: 'project-1' }],
      })
      await expect(
        remote.featureForm(
          {
            meta: {
              id: 'feature-1',
              mode: 'update',
              updatedAt: '2026-03-18T00:00:00.000Z',
            },
            data: {
              organisationId: 'org-1',
              projectId: 'project-1',
              layerId: 'layer-1',
              i18n: { en: { name: 'Translated feature' } },
              properties: [],
              geometry: { type: 'Point', coordinates: [114.1, 22.3] },
              addressMeta: { street: 'Main' },
              isIntangible: false,
              isVisitable: true,
              isPendingReview: false,
              locationBrandEdit: {
                expectedRevision: 'accepted',
                choice: mode === 'override' ? { mode, value: [] } : { mode },
              },
            },
          },
          throwingInvalid,
        ),
      ).rejects.toThrow('FIELD_FORBIDDEN')
      expect(mockLoadFeature).not.toHaveBeenCalled()
      expect(mockSaveLinkedFeatureForm).not.toHaveBeenCalled()
      expect(mockSaveUnlinkedFeatureForm).not.toHaveBeenCalled()
    },
  )

  it.each(['phoneNumber', 'location'] as const)(
    'rejects translator Location %s reset before source reads',
    async field => {
      mockAuthorizeFeatureUpdateForSubmission.mockImplementation(
        authorizeFeatureUpdateForSubmission,
      )
      mockGuardedContext.mockResolvedValue({
        ...(await mockGuardedContext()),
        userRoles: [{ type: 'project', role: 'translator', projectId: 'project-1' }],
      })
      await expect(
        remote.featureForm(
          {
            meta: {
              id: 'feature-1',
              mode: 'update',
              updatedAt: '2026-03-18T00:00:00.000Z',
            },
            data: {
              organisationId: 'org-1',
              projectId: 'project-1',
              layerId: 'layer-1',
              i18n: { en: { name: 'Translated feature' } },
              properties: [],
              geometry: { type: 'Point', coordinates: [114.1, 22.3] },
              addressMeta: { street: 'Main' },
              isIntangible: false,
              isVisitable: true,
              isPendingReview: false,
              locationReset: {
                expectedRevision: 'accepted',
                names: [],
                phoneNumber: false,
                location: false,
                [field]: true,
              },
            },
          },
          throwingInvalid,
        ),
      ).rejects.toThrow('FIELD_FORBIDDEN')
      expect(mockLoadFeature).not.toHaveBeenCalled()
      expect(mockSaveLinkedFeatureForm).not.toHaveBeenCalled()
    },
  )

  it('featureForm update authorizes before loading the relation graph', async () => {
    mockAuthorizeFeatureUpdateForSubmission.mockReturnValue({
      allowed: false,
      code: 'FIELD_FORBIDDEN',
    })

    await expect(
      remote.featureForm(
        {
          meta: {
            id: 'feature-1',
            mode: 'update',
            updatedAt: '2026-03-18T00:00:00.000Z',
          },
          data: {
            organisationId: 'org-1',
            projectId: 'project-1',
            layerId: 'layer-1',
            contributorId: null,
            i18n: { en: { name: 'Feature' } },
            properties: [],
            geometry: { type: 'Point', coordinates: [114.1, 22.3] },
            addressMeta: { street: 'Main' },
            isIntangible: false,
            isVisitable: true,
            isPendingReview: true,
          },
        },
        throwingInvalid,
      ),
    ).rejects.toThrow('FIELD_FORBIDDEN')

    expect(mockAuthorizeFeatureUpdateForSubmission).toHaveBeenCalledWith(
      expect.objectContaining({
        submittedData: expect.objectContaining({ isPendingReview: true }),
      }),
    )
    expect(mockLoadFeature).not.toHaveBeenCalled()
    expect(mockUpdateFeatureByIdWithConcurrency).not.toHaveBeenCalled()
    expect(mockSaveUnlinkedFeatureForm).not.toHaveBeenCalled()
  })

  it('featureForm update rejects forged destination parent IDs', async () => {
    mockProbeLayerForUpdate.mockResolvedValue({
      id: 'foreign-layer',
      organisationId: 'org-1',
      projectId: 'other-project',
      hubId: 'hub-a',
    })
    await expect(
      remote.featureForm(
        {
          meta: {
            id: 'feature-1',
            mode: 'update',
            updatedAt: '2026-03-18T00:00:00.000Z',
          },
          data: {
            organisationId: 'org-1',
            projectId: 'project-1',
            layerId: 'foreign-layer',
            contributorId: null,
            i18n: { en: { name: 'Feature' } },
            properties: [],
            geometry: { type: 'Point', coordinates: [114.2, 22.4] },
            addressMeta: {},
            isIntangible: false,
            isVisitable: true,
            isPendingReview: false,
          },
        },
        throwingInvalid,
      ),
    ).rejects.toThrow('FIELD_FORBIDDEN')

    expect(mockProbeLayerForUpdate).toHaveBeenCalled()
    expect(mockLoadFeature).not.toHaveBeenCalled()
    expect(mockSaveLinkedFeatureForm).not.toHaveBeenCalled()
  })

  it('featureForm update allows a destination layer in the same project', async () => {
    mockProbeLayerForUpdate.mockResolvedValue({
      id: 'foreign-layer',
      organisationId: 'org-1',
      projectId: 'project-1',
      hubId: 'hub-a',
    })
    await expect(
      remote.featureForm(
        {
          meta: {
            id: 'feature-1',
            mode: 'update',
            updatedAt: '2026-03-18T00:00:00.000Z',
          },
          data: {
            organisationId: 'org-1',
            projectId: 'project-1',
            layerId: 'foreign-layer',
            contributorId: null,
            i18n: { en: { name: 'Feature' } },
            properties: [],
            geometry: { type: 'Point', coordinates: [114.2, 22.4] },
            addressMeta: {},
            isIntangible: false,
            isVisitable: true,
            isPendingReview: false,
          },
        },
        throwingInvalid,
      ),
    ).resolves.toBeDefined()

    expect(mockProbeLayerForUpdate).toHaveBeenCalled()
    expect(mockLoadFeature).toHaveBeenCalled()
    expect(mockAuthorizeFeatureUpdateForSubmission).toHaveBeenLastCalledWith(
      expect.objectContaining({
        submittedData: expect.objectContaining({ layerId: 'foreign-layer' }),
      }),
    )
    expect(mockSaveUnlinkedFeatureForm).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        data: expect.objectContaining({ layerId: 'foreign-layer' }),
      }),
    )
  })

  it('featureForm update allows a destination layer in another authorized project', async () => {
    mockProbeLayerForUpdate.mockResolvedValue({
      id: 'foreign-layer',
      organisationId: 'org-1',
      projectId: 'other-project',
      hubId: 'hub-a',
    })
    await expect(
      remote.featureForm(
        {
          meta: {
            id: 'feature-1',
            mode: 'update',
            updatedAt: '2026-03-18T00:00:00.000Z',
          },
          data: {
            organisationId: 'org-1',
            projectId: 'other-project',
            layerId: 'foreign-layer',
            contributorId: null,
            i18n: { en: { name: 'Feature' } },
            properties: [],
            geometry: { type: 'Point', coordinates: [114.2, 22.4] },
            addressMeta: {},
            isIntangible: false,
            isVisitable: true,
            isPendingReview: false,
          },
        },
        throwingInvalid,
      ),
    ).resolves.toBeDefined()

    expect(mockAuthorizeFeatureCreateForSubmission).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: expect.objectContaining({
          projectId: 'other-project',
          layerId: 'foreign-layer',
        }),
      }),
    )
    expect(mockSaveFeatureFormRevision).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        expectedScope: expect.objectContaining({ projectId: 'project-1' }),
        destinationScope: expect.objectContaining({ projectId: 'other-project' }),
        data: expect.objectContaining({ projectId: 'other-project' }),
      }),
    )
    expect(mockProbeLayerForUpdate).toHaveBeenCalled()
    expect(mockLoadFeature).toHaveBeenCalled()
    expect(mockAuthorizeFeatureUpdateForSubmission).toHaveBeenLastCalledWith(
      expect.objectContaining({
        submittedData: expect.objectContaining({ layerId: 'foreign-layer' }),
      }),
    )
    expect(mockSaveUnlinkedFeatureForm).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        data: expect.objectContaining({ layerId: 'foreign-layer' }),
      }),
    )
  })

  it.each(['source', 'destination'])(
    'featureForm transfer requires %s authority',
    async deniedScope => {
      mockProbeLayerForUpdate.mockResolvedValue({
        id: 'foreign-layer',
        organisationId: 'org-1',
        projectId: 'other-project',
        hubId: 'hub-a',
      })
      const denied = { allowed: false, code: 'INSUFFICIENT_ROLE' } as const
      if (deniedScope === 'source')
        mockAuthorizeFeatureUpdateForSubmission.mockReturnValue(denied)
      else mockAuthorizeFeatureCreateForSubmission.mockReturnValue(denied)
      await expect(
        remote.featureForm(
          {
            meta: {
              id: 'feature-1',
              mode: 'update',
              updatedAt: '2026-03-18T00:00:00.000Z',
            },
            data: {
              organisationId: 'org-1',
              projectId: 'other-project',
              layerId: 'foreign-layer',
              contributorId: null,
              i18n: { en: { name: 'Feature' } },
              properties: [],
              geometry: { type: 'Point', coordinates: [114.2, 22.4] },
              addressMeta: {},
              isIntangible: false,
              isVisitable: true,
              isPendingReview: false,
            },
          },
          throwingInvalid,
        ),
      ).rejects.toThrow('INSUFFICIENT_ROLE')

      expect(mockSaveFeatureFormRevision).not.toHaveBeenCalled()
      expect(mockSaveUnlinkedFeatureForm).not.toHaveBeenCalled()
      if (deniedScope === 'source')
        expect(mockProbeLayerForUpdate).not.toHaveBeenCalled()
    },
  )

  it('featureForm create allows a caller-supplied id', async () => {
    await remote.featureForm(
      {
        meta: {
          id: 'import-feature-1',
          mode: 'create',
        },
        data: {
          featureType: 'object',
          layerId: 'layer-1',
          contributorId: null,
          i18n: { en: { name: 'Imported feature' } },
          properties: [],
          geometry: { type: 'Point', coordinates: [114.2, 22.4] },
          addressMeta: {},
          isIntangible: false,
          isVisitable: true,
          isPendingReview: false,
        },
      },
      throwingInvalid,
    )

    expect(mockCreateFeatureForm).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({
        data: expect.objectContaining({ id: 'import-feature-1' }),
      }),
    )
  })

  it('publishFeature denies when publish authz denies', async () => {
    mockAuthorizeFeaturePublishForSubmission.mockReturnValue({
      allowed: false,
      code: 'INSUFFICIENT_ROLE',
    })

    await expect(
      remote.publishFeature({ id: 'feature-1', state: true }),
    ).rejects.toMatchObject({ status: 403 })

    recordMatrix({
      action: 'publishFeature',
      scenario: 'publish denied',
      actor: 'unauthorized',
      expected: false,
      actual: false,
      code: 'INSUFFICIENT_ROLE',
    })
  })

  it('publishFeature publishes state and public images when allowed', async () => {
    const result = await remote.publishFeature({ id: 'feature-1', state: true })

    expect(mockUpdateFeaturePublishedStateById).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({
        id: 'feature-1',
        state: true,
        expectedScope: expect.objectContaining({
          organisationId: 'org-1',
          projectId: 'project-1',
          layerId: 'layer-1',
        }),
        publisherId: 'u-1',
      }),
    )
    // The database publication command owns image policy enforcement.
    expect(mockPublishAllImagesWithPublicIntent).not.toHaveBeenCalled()
    expect(result).toEqual({
      data: {
        id: 'feature-1',
        isPublished: true,
      },
    })
    recordMatrix({
      action: 'publishFeature',
      scenario: 'publish allowed',
      actor: 'authorized',
      expected: true,
      actual: true,
    })
  })

  it('publishFeatureImages publishes active non-research images when allowed', async () => {
    const result = await remote.publishFeatureImages({ id: 'feature-1' })

    expect(mockPublishAllFeatureImagesExceptResearch).toHaveBeenCalledWith(
      expect.any(Object),
      'feature-1',
      'u-1',
      expect.objectContaining({
        organisationId: 'org-1',
        projectId: 'project-1',
        layerId: 'layer-1',
      }),
    )
    expect(result).toEqual({ data: { id: 'feature-1' } })
  })

  it('rejects image publication when its authorized scope changed', async () => {
    mockPublishAllFeatureImagesExceptResearch.mockResolvedValueOnce(false)
    await expect(
      remote.publishFeatureImages({ id: 'feature-1' }),
    ).rejects.toMatchObject({ status: 409 })
  })

  it('declares bulk writes as commands rather than refreshable queries', () => {
    expect(
      (remote.updateFeatureBulkState as unknown as { __: { type: string } }).__.type,
    ).toBe('command')
  })

  it('preserves input order and independent failures for a bulk command', async () => {
    mockAuthorizeFeaturePublishForSubmission.mockReturnValueOnce({
      allowed: false,
      code: 'INSUFFICIENT_ROLE',
    })
    const result = await remote.updateFeatureBulkState([
      {
        id: 'denied',
        field: 'isPublished',
        value: true,
        meta: { isAdminRequest: true },
      },
      {
        id: 'allowed',
        field: 'isPublished',
        value: true,
        meta: { isAdminRequest: true },
      },
    ])
    expect(result).toEqual([
      expect.objectContaining({ id: 'denied', ok: false }),
      expect.objectContaining({ id: 'allowed', ok: true }),
    ])
    expect(mockUpdateFeaturePublishedStateById).toHaveBeenCalledOnce()
  })

  it('updateFeatureBulkState publishes through dedicated publish flow', async () => {
    const result = await remote.updateFeatureBulkState([
      {
        id: 'feature-1',
        field: 'isPublished',
        value: true,
        meta: { isAdminRequest: true },
      },
    ])

    expect(mockUpdateFeaturePublishedStateById).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({
        id: 'feature-1',
        state: true,
        expectedScope: expect.objectContaining({
          organisationId: 'org-1',
          projectId: 'project-1',
          layerId: 'layer-1',
        }),
        publisherId: 'u-1',
      }),
    )
    // The database publication command owns image policy enforcement.
    expect(mockPublishAllImagesWithPublicIntent).not.toHaveBeenCalled()
    expect(result).toEqual([
      {
        id: 'feature-1',
        ok: true,
        data: {
          id: 'feature-1',
          isPublished: true,
        },
      },
    ])
  })

  it.each(['direct', 'bulk'])(
    'forwards the authorized archive scope through %s commands',
    async route => {
      if (route === 'bulk') {
        const context = await mockGuardedContext()
        mockGuardedContext.mockResolvedValue({
          ...context,
          user: { ...context.user, superAdmin: true },
        })
      }
      if (route === 'direct')
        await remote.archiveFeature({ id: 'feature-1', state: true })
      else
        await remote.updateFeatureBulkState([
          {
            id: 'feature-1',
            field: 'isArchived',
            value: true,
            meta: { isAdminRequest: true },
          },
        ])
      expect(mockUpdateFeatureArchivedStateById).toHaveBeenCalledWith(
        expect.any(Object),
        expect.objectContaining({
          id: 'feature-1',
          actorId: 'u-1',
          state: true,
          expectedScope: expect.objectContaining({
            organisationId: 'org-1',
            projectId: 'project-1',
            layerId: 'layer-1',
          }),
        }),
      )
    },
  )

  it('archiveFeature denies when delete authz denies', async () => {
    mockAuthorizeFeatureDeleteForSubmission.mockReturnValue({
      allowed: false,
      code: 'INSUFFICIENT_ROLE',
    })

    await expect(
      remote.archiveFeature({ id: 'feature-1', state: true }),
    ).rejects.toMatchObject({ status: 403 })

    recordMatrix({
      action: 'archiveFeature',
      scenario: 'archive denied',
      actor: 'unauthorized',
      expected: false,
      actual: false,
      code: 'INSUFFICIENT_ROLE',
    })
  })

  it('updateFeatureState denies when update authz denies', async () => {
    mockAuthorizeFeatureUpdateForSubmission.mockReturnValue({
      allowed: false,
      code: 'FIELD_FORBIDDEN',
    })

    await expect(
      remote.updateFeatureState({
        id: 'feature-1',
        data: { isPendingReview: true },
      }),
    ).rejects.toMatchObject({ status: 403 })

    recordMatrix({
      action: 'updateFeatureState',
      scenario: 'patch denied',
      actor: 'unauthorized',
      expected: false,
      actual: false,
      code: 'FIELD_FORBIDDEN',
    })
  })

  it('updateFeatureState allows partial state mutation', async () => {
    mockUpdateFeatureByIdWithConcurrency.mockResolvedValue({
      id: 'feature-1',
      isPublished: true,
      isPendingReview: false,
    })

    const result = await remote.updateFeatureState({
      id: 'feature-1',
      data: { isPublished: true },
    })

    expect(mockPublishAllImagesWithPublicIntent).toHaveBeenCalledWith(
      expect.any(Object),
      'feature-1',
      'u-1',
    )
    expect(result).toEqual({
      data: {
        id: 'feature-1',
        isPublished: true,
        isPendingReview: false,
      },
    })
    recordMatrix({
      action: 'updateFeatureState',
      scenario: 'patch allowed',
      actor: 'authorized',
      expected: true,
      actual: true,
    })
  })
})
