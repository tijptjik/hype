// BACKGROUND TRANSLATIONS
import {
  scheduleAutomaticTranslations,
  schedulePropertyTranslations,
} from '#lib/api/services/automaticTranslations.js'
// AUTOMATIC TRANSLATIONS
import {
  prepareAutomaticTranslationSubmission,
  preparePropertyTranslationSubmission,
} from '#lib/db/services/automaticTranslation.js'
import { FeatureIntentPolicyError } from '#lib/db/services/featureIntentPolicy.js'
import { getFeatureIntentSettings } from './featureIntents.remote.js'
import { suppliedModelTab } from '#lib/forms/modelTabs.js'
// CONTENT LOCALES
import { applyContentLocaleSettingsPatch } from '#lib/content-locales/settings.js'
// PRESENTATION
import { DEFAULT_CARD_STYLE } from '#lib/features/cardStyle.js'
import { error } from '@sveltejs/kit'
import type {
  ProjectProfile,
  ProjectListParamsByProfile,
  ProjectListByProfile,
  ProjectGetParamsByProfile,
  ProjectEntityByProfile,
} from '#lib/db/zod/schema/project.types.js'
import type { ListResponse, EntityResponse } from '#lib/types.js'
// Register panel query families for bounded single-flight mutation refreshes.
import './resources.remote'
// SVELTE
import type { RemoteQuery } from '$app/server'
// REMOTE
import { guardedCommand, guardedForm, guardedQuery } from '#lib/api/server/guarded.js'

// I18N
import { getLocale } from '#lib/i18n.js'
// DRIZZLE
import { eq } from 'drizzle-orm'
// API
import { publicationPreviewConditions } from './services/publicationPreview.js'
import { getValidQueryParams as validateQueryParams } from '#lib/api/index.js'
import {
  getDuplicateValues,
  hasRoleMembershipChanged,
  requireValue,
  toBooleanStateResponseShape,
  toCreatedResponseShape,
  validateUniqueNonReservedCode,
} from '#lib/api/services/index.js'
import {
  getProjectWithRelations,
  mergeProjectInheritedPropertySyncItems,
  normalizeSubmittedPropertyRanks,
  resolveCanonicalScopeByPropertyId,
  splitSubmittedPropertiesByScope,
  toEntityResponseShape,
  toListResponseShape,
  toPreservedLocalPropertiesForProject,
  toSubmittedLocalPropertiesWithProjectId,
  toSubmittedPropertyIdSet,
  sanitizeSubmittedRoleCapabilities,
  toLookupConditions,
  toQueryConditions,
  toProjectProfile,
  toRequestedListState,
} from '#lib/api/services/project.js'
import {
  isAssessmentProperty,
  isAssessmentAnnotationProperty,
  normalizeProjectCapabilities,
  normalizeProjectRoleCapabilities,
} from '#lib/capabilities.js'
// AUTHORIZATION
import {
  authorizeProjectAssignCapabilitiesForSubmission,
  authorizeProjectCreateForSubmission,
  authorizeProjectDeleteForSubmission,
  authorizeProjectListForContext,
  authorizeProjectManageCapabilitiesForSubmission,
  authorizeProjectManageRolesForSubmission,
  normalizeProjectI18nForFormInput,
  authorizeProjectPublishForSubmission,
  authorizeProjectReadForProbe,
  authorizeOrganisationReadForProbe,
  toProjectStableAuthzSignature,
  authorizeProjectUpdateForSubmission,
  ensureProjectCommandAllowed,
  isReservedCode,
  toAuthMessage,
  toIssueDetailMessage,
  toProjectUserRoleCapabilitiesSignature,
  toProjectUserRoleSignature,
} from '#lib/api/services/authz/index.js'
// DB
import {
  createProject,
  getProject as loadProject,
  listUserRoleAssignments,
  listProjects,
  mergeOrganisationCapabilities,
  probeOrganisationHubForProject,
  probeExistingProject,
  probeProjectQuery,
  probeProjectForUpdate,
  resolveProjectCommandProbe,
  toUserRoles,
  updateProjectArchivedStateById,
  updateProjectByIdWithConcurrency,
  updateProjectPublishedStateById,
} from '#lib/db/services/project.js'
import { probeOrganisationQuery } from '#lib/db/services/organisation.js'
import { hasProjectLayersCondition } from '#lib/db/services/layer.js'
import { listResolvedProjectProperties } from '#lib/db/services/property.js'
import {
  getOrganisationMapStyleScope,
  listMapStylesForScope,
  syncMapStyleCatalog,
  isProjectMapStyleUnavailable,
} from '#lib/db/services/map.js'
import {
  appendProjectLicenseHistory,
  normalizeProjectLicense,
} from '#lib/db/services/licence.js'
import { isMapStyleKey } from '#lib/map/styles/metadata.js'
import { resolveMapStyleRenderPathForKey } from '#lib/map/styles/render.shared.js'
// SCHEMA
import {
  GetProjectMapStylesSchema,
  GetQueryParamsSchema,
  ListQueryParamsSchema,
  ProjectFormData,
  type ProjectEntityFormData,
  PublishProjectSchema,
  RemoveProjectSchema,
} from '#lib/db/zod/index.js'
// UTILS
import { nanoid } from 'nanoid'
// SCHEMA
import { project } from '#lib/db/schema/index.js'
// TYPES
import type { Id, Prisms, QueryParams } from '#lib/types.js'

import type { ProjectAuthorizationField } from '#lib/api/services/authz/authorization.types.js'
import type { ProjectAdminDBRaw, ProjectDB } from '#lib/db/zod/schema/project.types.js'
import type { MapStyleResolvedDB } from '#lib/db/zod/schema/map.types.js'

// ═══════════════════════
// TABLE OF CONTENTS
// ═══════════════════════
//
// GET
// - getProjects
// - getProjectsWhichHaveLayers
// - getProject
// - getProjectMapStyles
//
// FORM
// - projectForm
//
// COMMAND
// - publishProject
// - archiveProject

/**
 * Returns a role-aware project collection for guarded remote callers.
 *
 * @param params - List query params validated by `ListQueryParamsSchema`.
 * @param params.conditions - Optional typed filters for project columns.
 * @param params.prisms - Optional prism filters (`organisation`, `project`, `layer`).
 * @param params.pagination - Optional pagination controls (`limit`, `offset`).
 * @param params.sorting - Optional sorting controls.
 * @param params.q - Optional full-text search string.
 * @param params.meta - Optional request metadata.
 * @param params.meta.profile - Optional response profile (`list`, `card`, `detail`, `admin`).
 * @returns A promise resolving to list response `{ data, limit, offset, totalCount }`.
 * @remarks
 * Authorization is evaluated against requested visibility state first; only then are
 * role-scoped query conditions and prisms applied to fetch rows.
 */
const getProjectsQuery = guardedQuery(ListQueryParamsSchema, async (params, ctx) => {
  const { db, user, userRoles, event } = ctx
  // Resolve desired `profile`.
  const profile = toProjectProfile(params.meta?.profile, 'list')

  if ((user.isAnonymous || params.meta?.publicationPreview) && profile === 'admin')
    throw error(403, 'ACCOUNT_REQUIRED')

  // Resolve desired `query params`.
  const queryParams = validateQueryParams<ProjectDB>(
    project,
    params.conditions as Partial<ProjectDB> | undefined,
  )
  // Resolve requested visibility state from query params.
  const requestedListState = toRequestedListState(queryParams as Partial<ProjectDB>)

  // Apply role-based authorization.
  const listDecision = authorizeProjectListForContext({
    user,
    userRoles,
    hub: event.locals.hub,
    requestedListState,
  })
  if (!params.meta?.publicationPreview && !listDecision.allowed) {
    throw error(403, toAuthMessage(listDecision.code ?? 'INSUFFICIENT_ROLE'))
  }

  // Resolve query conditions.
  const { conditions, filtersToApply } = params.meta?.publicationPreview
    ? await publicationPreviewConditions(
        ctx,
        params.meta.publicationPreview,
        'project',
        queryParams,
        params.prisms,
      )
    : toQueryConditions(
        db,
        user,
        ctx.isAdminRequest,
        queryParams,
        userRoles,
        (params.prisms as Prisms | undefined) ?? {
          organisation: [],
          project: [],
          layer: [],
        },
        event.locals.hub?.isCore ? null : (event.locals.hub?.id ?? null),
      )

  // Load records from DB.
  const result = await listProjects(
    db,
    getProjectWithRelations(profile) as never,
    conditions,
    {
      ...event.locals.hub,
      isSuperAdmin: user.superAdmin || false,
      isAdminRequest: ctx.isAdminRequest,
    },
    params.pagination,
    params.sorting,
    {
      q: params.q,
      indexFilters: params.indexFilters,
      includeCount: params.includeCount,
      countOnly: params.countOnly,
      filtersToApply: filtersToApply as QueryParams,
      locale: getLocale(),
    },
  )

  // Return loaded records with desired profile.
  return toListResponseShape(result, user, profile)
})

export const getProjects = getProjectsQuery as unknown as <
  P extends ProjectProfile = 'list',
>(
  params: ProjectListParamsByProfile<P>,
) => RemoteQuery<ListResponse<ProjectListByProfile<P>>>

const getProjectsWhichHaveLayersQuery = guardedQuery(
  ListQueryParamsSchema,
  async (params, ctx) => {
    const { db, user, userRoles, event } = ctx
    const profile = toProjectProfile(params.meta?.profile, 'list')

    if ((user.isAnonymous || params.meta?.publicationPreview) && profile === 'admin')
      throw error(403, 'ACCOUNT_REQUIRED')

    const queryParams = validateQueryParams<ProjectDB>(
      project,
      params.conditions as Partial<ProjectDB> | undefined,
    )
    const requestedListState = toRequestedListState(queryParams as Partial<ProjectDB>)
    const listDecision = authorizeProjectListForContext({
      user,
      userRoles,
      hub: event.locals.hub,
      requestedListState,
    })

    if (!params.meta?.publicationPreview && !listDecision.allowed) {
      throw error(403, toAuthMessage(listDecision.code ?? 'INSUFFICIENT_ROLE'))
    }

    const { conditions, filtersToApply } = params.meta?.publicationPreview
      ? await publicationPreviewConditions(
          ctx,
          params.meta.publicationPreview,
          'project',
          queryParams,
          params.prisms,
        )
      : toQueryConditions(
          db,
          user,
          ctx.isAdminRequest,
          queryParams,
          userRoles,
          (params.prisms as Prisms | undefined) ?? {
            organisation: [],
            project: [],
            layer: [],
          },
          event.locals.hub?.isCore ? null : (event.locals.hub?.id ?? null),
        )

    conditions.push(
      hasProjectLayersCondition({
        requirePublished: !ctx.isAdminRequest,
        requireNonArchived: !ctx.isAdminRequest,
      }),
    )

    const result = await listProjects(
      db,
      getProjectWithRelations(profile) as never,
      conditions,
      {
        ...event.locals.hub,
        isSuperAdmin: user.superAdmin || false,
        isAdminRequest: ctx.isAdminRequest,
      },
      params.pagination,
      params.sorting,
      {
        q: params.q,
        filtersToApply: filtersToApply as QueryParams,
        locale: getLocale(),
      },
    )

    return toListResponseShape(result, user, profile)
  },
)

export const getProjectsWhichHaveLayers =
  getProjectsWhichHaveLayersQuery as unknown as <P extends ProjectProfile = 'list'>(
    params: ProjectListParamsByProfile<P>,
  ) => RemoteQuery<ListResponse<ProjectListByProfile<P>>>

/**
 * Returns a role-aware project record for guarded remote callers.
 *
 * @param params - Lookup params validated by `GetQueryParamsSchema`.
 * @param params.ref - Project identifier value.
 * @param params.refKey - Optional lookup column (`id` or `code`), defaults to `id`.
 * @param params.meta - Optional request metadata.
 * @param params.meta.profile - Optional response profile (`list`, `card`, `detail`, `admin`).
 * @returns A promise resolving to `{ data }`, where `data` is the matched project.
 * @remarks
 * Performs a minimal probe query first (`id`, `organisationId`, `hubId`, `isPublished`,
 * `isArchived`) so authorization can evaluate persisted visibility and scope before the
 * full relation shape is loaded.
 */
const getProjectQuery = guardedQuery(GetQueryParamsSchema, async (params, ctx) => {
  const { db, user, userRoles, isAdminRequest, event } = ctx
  // Resolve desired `profile`.
  const profile = toProjectProfile(params.meta?.profile, 'detail')

  if ((user.isAnonymous || params.meta?.publicationPreview) && profile === 'admin')
    throw error(403, 'ACCOUNT_REQUIRED')

  // Probe the requested project for flags.
  const probe = await probeProjectQuery(db, {
    ref: params.ref,
    refKey: params.refKey,
  })
  if (!probe) {
    return {
      data: null,
    }
  }

  // Apply role-based authorization.
  const readDecision = authorizeProjectReadForProbe({
    user,
    userRoles,
    probe,
  })
  if (!params.meta?.publicationPreview && !readDecision.allowed) {
    throw error(403, toAuthMessage(readDecision.code ?? 'INSUFFICIENT_ROLE'))
  }

  // Resolve desired `query params`.
  const queryParams = validateQueryParams<ProjectDB>(
    project,
    toLookupConditions(params),
    {
      isPublished: probe.isPublished,
      isArchived: probe.isArchived,
    } as Partial<ProjectDB>,
  )

  const { conditions } = params.meta?.publicationPreview
    ? await publicationPreviewConditions(
        ctx,
        params.meta.publicationPreview,
        'project',
        queryParams,
      )
    : toQueryConditions(
        db,
        user,
        isAdminRequest,
        queryParams,
        userRoles,
        undefined,
        event.locals.hub?.isCore ? null : (event.locals.hub?.id ?? null),
      )

  // Load record from DB.
  const result = await loadProject(
    db,
    getProjectWithRelations(profile) as never,
    conditions,
    {
      ...event.locals.hub,
      isSuperAdmin: user.superAdmin || false,
      isAdminRequest,
    },
  )

  const normalizedResult = result
    ? {
        ...result,
        properties:
          profile === 'admin'
            ? await listResolvedProjectProperties(db, result.id)
            : 'properties' in result
              ? result.properties
              : undefined,
        capabilities: await mergeOrganisationCapabilities(
          db,
          probe.organisationId as Id,
          result.capabilities,
        ),
      }
    : null

  // Return loaded record with desired profile.
  return toEntityResponseShape(normalizedResult ?? null, profile)
})

export const getProject = getProjectQuery as unknown as <
  P extends ProjectProfile = 'detail',
>(
  params: ProjectGetParamsByProfile<P>,
) => RemoteQuery<EntityResponse<ProjectEntityByProfile<P>>>

export const getProjectMapStylesQuery = guardedQuery(
  GetProjectMapStylesSchema,
  async (params, ctx): Promise<{ data: MapStyleResolvedDB[] }> => {
    const { db, event } = ctx
    const environment = event.locals.platform?.env?.ENVIRONMENT
    let authorizedProjectScope:
      | { id: string; organisationId: string; hubId: string | null }
      | undefined

    if (params.projectId && params.organisationId) {
      throw error(400, 'Only one map style scope may be requested')
    }

    if (params.projectId) {
      // Admin routes may identify an existing project by its public code.
      const probe =
        (await probeProjectQuery(db, { ref: params.projectId, refKey: 'id' })) ??
        (await probeProjectQuery(db, { ref: params.projectId, refKey: 'code' }))

      if (!probe) return { data: [] }

      const decision = authorizeProjectReadForProbe({
        user: ctx.user,
        userRoles: ctx.userRoles,
        probe,
      })

      if (!decision.allowed) {
        throw error(403, toAuthMessage(decision.code ?? 'INSUFFICIENT_ROLE'))
      }
      // Bind catalog visibility to the exact identity and ancestry that were authorized.
      authorizedProjectScope = {
        id: probe.id,
        organisationId: probe.organisationId,
        hubId: probe.hubId,
      }
    } else if (params.organisationId) {
      const probe = await probeOrganisationQuery(db, {
        ref: params.organisationId,
        refKey: 'id',
      })

      if (!probe) return { data: [] }

      const decision = authorizeOrganisationReadForProbe({
        user: ctx.user,
        userRoles: ctx.userRoles,
        probe,
      })

      if (!decision.allowed) {
        throw error(403, toAuthMessage(decision.code ?? 'INSUFFICIENT_ROLE'))
      }
    } else {
      return { data: [] }
    }

    await syncMapStyleCatalog(db)

    const withResolvedPreviewPath = async (
      rows: MapStyleResolvedDB[],
    ): Promise<MapStyleResolvedDB[]> =>
      await Promise.all(
        rows.map(async row => ({
          ...row,
          previewImagePath: isMapStyleKey(row.code)
            ? await resolveMapStyleRenderPathForKey(environment, row.code)
            : null,
        })),
      )

    if (authorizedProjectScope) {
      return {
        data: await withResolvedPreviewPath(
          await listMapStylesForScope(db, authorizedProjectScope),
        ),
      }
    }

    if (params.organisationId) {
      const scope = await getOrganisationMapStyleScope(db, params.organisationId)
      return {
        data: scope
          ? await withResolvedPreviewPath(await listMapStylesForScope(db, scope))
          : [],
      }
    }

    return { data: [] }
  },
)

export const getProjectMapStyles = getProjectMapStylesQuery

/**
 * Creates or updates a project and related i18n/role/property rows from form payloads.
 *
 * @param input - Form payload parsed by `ProjectFormData`.
 * @returns A promise resolving to `{ data: { id, modifiedAt } }`.
 * @remarks
 * - `mode` must be explicitly `create` or `update`.
 * - `create` submissions cannot include `meta.id`.
 * - `update` submissions must include `meta.id` and pass optimistic concurrency
 *   via `meta.updatedAt`.
 * - Role membership changes, role capability assignment changes, and project capability
 *   config changes are authorized independently (`manageProjectRoles`,
 *   `assignCapabilities`, `manageCapabilities`).
 */
export const projectForm = guardedForm('unchecked', async (input, ctx) => {
  /* ----------------- */
  // FORM INPUT NORMALIZATION
  /* -------- */

  // Parse and normalize submitted form input.
  const params = ProjectFormData.parse(input)
  /** Validate signed metadata only after the owning authorization check. */
  async function prepareTranslations(): Promise<void> {
    await preparePropertyTranslationSubmission({
      db: ctx.db,
      properties: params.data.properties,
      actorId: ctx.user.id,
      secret: ctx.event.locals.platform?.env.AUTH_SECRET,
    })
    await prepareAutomaticTranslationSubmission({
      db: ctx.db,
      resource: 'project',
      id: params.meta?.id,
      rows: params.data.i18n,
      actorId: ctx.user.id,
      secret: ctx.event.locals.platform?.env.AUTH_SECRET,
    })
  }

  const { db, user, userRoles, invalid } = ctx
  const issue = ctx.issue
  const { meta, data } = params
  const projectId = meta?.id?.trim()
  const mode = meta?.mode
  const isSupportedMode = mode === 'create' || mode === 'update'

  if (!isSupportedMode) {
    invalid(issue(toIssueDetailMessage('INVALID_MODE')))
  }

  // Location settings are edited only after the Project identity has been created.
  if (mode === 'create' && data.locationUpdatePolicy) {
    invalid(issue('LOCATION_POLICY_REQUIRES_EXISTING_PROJECT'))
  }
  const normalizedCode = data.code?.trim()
  const hasSubmittedUserRoles = suppliedModelTab(params, 'members', 'userRoles')
  const submittedRoles =
    hasSubmittedUserRoles && Array.isArray(data.userRoles) ? data.userRoles : []
  const hasSubmittedProperties = suppliedModelTab(params, 'fields', 'properties')
  const submittedProperties =
    hasSubmittedProperties && Array.isArray(data.properties) ? data.properties : []
  const hasSubmittedLayers = suppliedModelTab(params, 'layers', 'layers')
  const submittedLayers =
    hasSubmittedLayers && Array.isArray(data.layers) ? data.layers : []
  const toSubmittedDefaultVisible = (input: unknown): boolean =>
    input === true || input === 'true'

  const normalizedSubmittedLayers = submittedLayers
    .map((layer, index) => ({ layer, index }))
    .filter(
      entry => typeof entry.layer?.id === 'string' && entry.layer.id.trim().length > 0,
    )
    .sort((left, right) => {
      const leftRank =
        typeof left.layer.rank === 'number' && Number.isFinite(left.layer.rank)
          ? left.layer.rank
          : left.index
      const rightRank =
        typeof right.layer.rank === 'number' && Number.isFinite(right.layer.rank)
          ? right.layer.rank
          : right.index

      if (leftRank !== rightRank) return leftRank - rightRank

      return left.index - right.index
    })
    .map(({ layer }, rank) => ({
      id: layer.id as Id,
      rank,
      isDefaultVisible: toSubmittedDefaultVisible(layer.isDefaultVisible),
    }))
  const normalizedSubmittedProperties =
    normalizeSubmittedPropertyRanks(submittedProperties)
  const duplicateSubmittedRoleUserIds = hasSubmittedUserRoles
    ? getDuplicateValues(submittedRoles.map(role => role.userId))
    : []

  const duplicateSubmittedPropertyKeys = getDuplicateValues(
    normalizedSubmittedProperties
      .map(property => property?.key)
      .filter((key): key is string => typeof key === 'string' && key.trim().length > 0),
  )

  /* ----------------- */
  // INVARIANT VALIDATION
  /* -------- */

  // Validate payload invariants.
  if (hasSubmittedUserRoles && submittedRoles.length === 0) {
    invalid(issue(toIssueDetailMessage('USER_ROLES_REQUIRED')))
  }
  if (duplicateSubmittedRoleUserIds.length > 0) {
    invalid(
      issue.data.userRoles(
        `INVALID: Duplicate user roles submitted (${Array.from(new Set(duplicateSubmittedRoleUserIds)).join(', ')})`,
      ),
    )
  }
  if (duplicateSubmittedPropertyKeys.length > 0) {
    invalid(
      issue.data.properties(
        `INVALID: Duplicate property keys submitted (${Array.from(new Set(duplicateSubmittedPropertyKeys)).join(', ')})`,
      ),
    )
  }

  if (
    hasSubmittedLayers &&
    normalizedSubmittedLayers.length > 0 &&
    !normalizedSubmittedLayers.some(layer => layer.isDefaultVisible)
  ) {
    // Preserve explicit defaults; otherwise use the first layer in submitted rank order.
    normalizedSubmittedLayers[0].isDefaultVisible = true
  }
  if (mode === 'create' && projectId) {
    invalid(issue('CREATE_MODE_CANNOT_INCLUDE_ID'))
  }
  if (mode === 'update' && !projectId) {
    invalid(issue('MISSING_PROJECT_ID'))
  }

  // Create/update mode is explicit and validated above.
  const isCreateMode = mode === 'create'

  /**
   * Resolves DB-backed project capabilities and property scope only after the
   * target project or organisation has passed its initial authorization check.
   *
   * @param organisationId - Persisted or authorized target organisation id.
   * @returns Normalized capability, role, and property relation inputs.
   */
  const resolveSubmittedProjectRelations = async (
    organisationId: Id,
    retainedCapabilities?: typeof data.capabilities,
  ) => {
    const submittedProjectCapabilities =
      data.capabilities === undefined && retainedCapabilities !== undefined
        ? retainedCapabilities
        : await mergeOrganisationCapabilities(db, organisationId, data.capabilities)
    const submittedRolesWithCapabilities = sanitizeSubmittedRoleCapabilities(
      submittedRoles,
      submittedProjectCapabilities,
    )
    const canonicalScopeByPropertyId = await resolveCanonicalScopeByPropertyId(
      db,
      normalizedSubmittedProperties,
    )

    const { local: submittedLocalProperties, inherited: submittedInheritedProperties } =
      splitSubmittedPropertiesByScope(
        normalizedSubmittedProperties,
        canonicalScopeByPropertyId,
      )

    return {
      submittedProjectCapabilities,
      submittedRolesWithCapabilities,
      submittedLocalProperties,
      submittedInheritedProperties,
    }
  }

  /* ----------------- */
  // CREATE FLOW
  /* -------- */

  if (isCreateMode) {
    // Creation was validated against the complete entity schema.
    const createData = data as ReturnType<typeof ProjectEntityFormData.parse>
    // Apply role-based authorization.
    const organisationScope = requireValue(
      await probeOrganisationHubForProject(db, createData.organisationId as Id),
      () => invalid(issue('ORGANISATION_NOT_FOUND')),
    )

    const createDecision = authorizeProjectCreateForSubmission({
      user,
      userRoles,
      organisationId: createData.organisationId,
      resourceHubId: organisationScope.hubId,
      submittedData: createData,
    })
    if (!createDecision.allowed) {
      invalid(issue(toIssueDetailMessage(createDecision.code ?? 'INSUFFICIENT_ROLE')))
    }
    await prepareTranslations()

    const {
      submittedProjectCapabilities,
      submittedRolesWithCapabilities,
      submittedLocalProperties,
      submittedInheritedProperties,
    } = await resolveSubmittedProjectRelations(createData.organisationId as Id)

    if (
      submittedProjectCapabilities.assessmentPropertyId ||
      submittedProjectCapabilities.assessmentAnnotationPropertyId
    )
      invalid(
        issue('Save the project and its fields before binding assessment properties.'),
      )
    await validateUniqueNonReservedCode({
      code: createData.code.trim(),
      isReservedCode,
      probeExisting: code => probeExistingProject(db, code),
      onReserved: () => invalid(issue.data.code(toIssueDetailMessage('CODE_RESERVED'))),
      onConflict: () =>
        invalid(issue.data.code(toIssueDetailMessage('CODE_ALREADY_EXISTS'))),
    })

    // Create main record, translations, and roles in one transaction.
    const newProjectId = nanoid(12)
    const submittedPropertiesWithProjectId = toSubmittedLocalPropertiesWithProjectId(
      submittedLocalProperties,
      newProjectId,
    )
    const created = await createProject(
      db,
      {
        id: newProjectId,
        organisationId: createData.organisationId,
        code: createData.code.trim(),
        useAllInOrgContext: createData.useAllInOrgContext,
        settings: applyContentLocaleSettingsPatch(undefined, createData.settings),
        flags: createData.flags,
        cardStyleCode: createData.cardStyleCode,
        markerStyleCode: createData.markerStyleCode,
        license: createData.license,
        capabilities: submittedProjectCapabilities,
        isPublished: false,
        isArchived: false,
      },
      {
        i18n: createData.i18n,
        userRoles: toUserRoles(submittedRolesWithCapabilities, newProjectId),
        mapStyleCode: createData.mapStyleCode ?? null,
        ...(submittedPropertiesWithProjectId.length
          ? { properties: submittedPropertiesWithProjectId }
          : {}),
        ...(normalizedSubmittedProperties.length
          ? {
              inheritedProperties: mergeProjectInheritedPropertySyncItems(
                submittedPropertiesWithProjectId,
                submittedInheritedProperties,
              ),
            }
          : {}),
        seedInheritedDefaults: {
          hubId: organisationScope.hubId,
          startingRank: submittedLocalProperties.length,
        },
      },
      { actorId: user.id },
    ).catch(cause => {
      if (isProjectMapStyleUnavailable(cause)) invalid(issue('MAP_STYLE_NOT_AVAILABLE'))
      throw cause
    })

    scheduleAutomaticTranslations(ctx, 'project', created.id, params.data.i18n)
    schedulePropertyTranslations(ctx, params.data.properties)

    return toCreatedResponseShape(created)
  }

  /* ----------------- */
  // UPDATE FLOW
  /* -------- */

  const targetProjectId = requireValue(projectId, () =>
    invalid(issue('MISSING_PROJECT_ID')),
  ) as Id

  // Load current record for update flow.
  const current = requireValue(await probeProjectForUpdate(db, targetProjectId), () =>
    invalid(issue('PROJECT_NOT_FOUND')),
  )

  // Merge only submitted settings keys so old clients and unrelated preferences survive.
  const nextSettings = applyContentLocaleSettingsPatch(current.settings, data.settings)

  // Authorize persisted scalar changes before loading the relation-heavy admin shape.
  const submittedDataBeforeHydration: Partial<
    Record<ProjectAuthorizationField, unknown>
  > = data.i18n === undefined ? {} : { i18n: data.i18n }
  if (normalizedCode !== undefined && normalizedCode !== current.code)
    submittedDataBeforeHydration.code = normalizedCode
  if (
    data.organisationId !== undefined &&
    data.organisationId !== current.organisationId
  ) {
    submittedDataBeforeHydration.organisationId = data.organisationId
  }
  if (
    data.capabilities !== undefined &&
    toProjectStableAuthzSignature(data.capabilities) !==
      toProjectStableAuthzSignature(normalizeProjectCapabilities(current.capabilities))
  ) {
    submittedDataBeforeHydration.capabilities = data.capabilities
  }
  if (
    data.useAllInOrgContext !== undefined &&
    data.useAllInOrgContext !== current.useAllInOrgContext
  ) {
    submittedDataBeforeHydration.useAllInOrgContext = data.useAllInOrgContext
  }
  if (
    data.flags !== undefined &&
    toProjectStableAuthzSignature(data.flags) !==
      toProjectStableAuthzSignature(current.flags ?? {})
  ) {
    submittedDataBeforeHydration.flags = data.flags ?? current.flags
  }
  if (
    data.settings !== undefined &&
    toProjectStableAuthzSignature(nextSettings) !==
      toProjectStableAuthzSignature(current.settings ?? {})
  ) {
    submittedDataBeforeHydration.settings = data.settings
  }
  if (
    data.cardStyleCode !== undefined &&
    data.cardStyleCode !== (current.cardStyleCode ?? DEFAULT_CARD_STYLE)
  ) {
    submittedDataBeforeHydration.cardStyleCode = data.cardStyleCode
  }
  if (
    data.markerStyleCode !== undefined &&
    data.markerStyleCode !== (current.markerStyleCode ?? null)
  ) {
    submittedDataBeforeHydration.markerStyleCode = data.markerStyleCode
  }
  if (data.license !== undefined && meta?.licenseTouched === true) {
    submittedDataBeforeHydration.license = data.license
  }

  if (data.locationUpdatePolicy) {
    submittedDataBeforeHydration.locationUpdatePolicy = data.locationUpdatePolicy
  }
  if (data.featureIntentSettings)
    submittedDataBeforeHydration.flags = data.flags ?? current.flags
  if (data.imageIntentSettings)
    submittedDataBeforeHydration.imageIntentSettings = data.imageIntentSettings
  const preliminaryUpdateDecision = authorizeProjectUpdateForSubmission({
    user,
    userRoles,
    resource: {
      id: current.id,
      organisationId: current.organisationId,
      hubId: current.hubId,
    },
    submittedData: submittedDataBeforeHydration,
  })
  if (!preliminaryUpdateDecision.allowed) {
    invalid(
      issue(
        toIssueDetailMessage(preliminaryUpdateDecision.code ?? 'INSUFFICIENT_ROLE'),
      ),
    )
  }
  await prepareTranslations()

  const {
    submittedProjectCapabilities,
    submittedRolesWithCapabilities,
    submittedLocalProperties,
    submittedInheritedProperties,
  } = await resolveSubmittedProjectRelations(
    (data.organisationId ?? current.organisationId) as Id,
    current.capabilities ?? {},
  )

  // Load the full persisted entity so field-level auth can compare against real DB state.
  const currentWithRelations = requireValue(
    await loadProject<ProjectAdminDBRaw>(
      db,
      getProjectWithRelations('admin') as never,
      [eq(project.id, current.id)],
      {
        ...ctx.event.locals.hub,
        isSuperAdmin: user.superAdmin || false,
        isAdminRequest: ctx.isAdminRequest,
      },
    ),
    () => invalid(issue('PROJECT_NOT_FOUND')),
  )

  const currentEntity = requireValue(
    (await toEntityResponseShape(currentWithRelations, 'admin')).data,
    () => invalid(issue('PROJECT_NOT_FOUND')),
  )

  currentEntity.properties = await listResolvedProjectProperties(db, current.id)

  if (
    data.capabilities?.assessmentPropertyId &&
    data.capabilities.assessmentPropertyId !==
      current.capabilities?.assessmentPropertyId &&
    !currentEntity.properties.some(
      field =>
        field.id === data.capabilities?.assessmentPropertyId &&
        isAssessmentProperty(field),
    )
  ) {
    invalid(issue('Choose a boolean field owned by this project.'))
  }

  if (
    data.capabilities?.assessmentAnnotationPropertyId &&
    data.capabilities.assessmentAnnotationPropertyId !==
      current.capabilities?.assessmentAnnotationPropertyId &&
    !currentEntity.properties.some(
      field =>
        field.id === data.capabilities?.assessmentAnnotationPropertyId &&
        isAssessmentAnnotationProperty(field),
    )
  ) {
    invalid(issue('Choose a plain text field owned by this project for annotations.'))
  }

  const licenseTouched = data.license !== undefined && meta?.licenseTouched === true

  /* ----------------- */
  // UPDATE FLOW: DIFF DETECTION
  /* -------- */

  // Read current role assignments so membership/capability changes can be authorized separately.
  const existingRoleRows = hasSubmittedUserRoles
    ? await listUserRoleAssignments(db, current.id)
    : []
  // Detect membership changes (add/remove/swap users or roles) for manage-roles auth checks.
  const roleMembershipChanged = hasSubmittedUserRoles
    ? hasRoleMembershipChanged(
        submittedRoles,
        existingRoleRows,
        toProjectUserRoleSignature,
      )
    : false
  // Detect per-role capability assignment changes for assign-capabilities auth checks.
  const roleCapabilityAssignmentsChanged = hasSubmittedUserRoles
    ? toProjectUserRoleCapabilitiesSignature(
        submittedRolesWithCapabilities.map(role => ({
          userId: role.userId,
          capabilities: role.capabilities,
        })),
      ) !==
      toProjectUserRoleCapabilitiesSignature(
        existingRoleRows.map(role => ({
          userId: role.userId,
          capabilities: normalizeProjectRoleCapabilities(role.capabilities),
        })),
      )
    : false

  // Compare normalized i18n payloads so translator-only submissions resolve to i18n field auth.
  const i18nChanged =
    data.i18n !== undefined &&
    toProjectStableAuthzSignature(data.i18n) !==
      toProjectStableAuthzSignature(
        normalizeProjectI18nForFormInput(currentEntity.i18n),
      )
  const licenseChanged =
    licenseTouched &&
    toProjectStableAuthzSignature(data.license) !==
      toProjectStableAuthzSignature(currentEntity.license)
  const persistedLicense =
    licenseChanged && data.license && currentEntity.isPublished
      ? appendProjectLicenseHistory(data.license, new Date().toISOString())
      : licenseChanged
        ? normalizeProjectLicense(data.license)
        : undefined
  const organisationChanged =
    data.organisationId !== undefined && data.organisationId !== current.organisationId
  const projectCapabilitiesChanged =
    data.capabilities !== undefined &&
    toProjectStableAuthzSignature(submittedProjectCapabilities) !==
      toProjectStableAuthzSignature(normalizeProjectCapabilities(current.capabilities))
  const authResource = {
    id: current.id,
    organisationId: current.organisationId,
    hubId: current.hubId,
  }

  // Build the submitted field set from actual diffs so authz checks changed fields only.
  const submittedDataForUpdate: Partial<Record<ProjectAuthorizationField, unknown>> = {}
  if (normalizedCode !== undefined && normalizedCode !== current.code)
    submittedDataForUpdate.code = normalizedCode
  if (i18nChanged) submittedDataForUpdate.i18n = data.i18n
  if (
    data.useAllInOrgContext !== undefined &&
    data.useAllInOrgContext !== current.useAllInOrgContext
  ) {
    submittedDataForUpdate.useAllInOrgContext = data.useAllInOrgContext
  }
  if (
    data.flags !== undefined &&
    toProjectStableAuthzSignature(data.flags) !==
      toProjectStableAuthzSignature(current.flags ?? {})
  ) {
    submittedDataForUpdate.flags = data.flags ?? current.flags
  }
  if (
    data.settings !== undefined &&
    toProjectStableAuthzSignature(nextSettings) !==
      toProjectStableAuthzSignature(current.settings ?? {})
  ) {
    submittedDataForUpdate.settings = data.settings
  }
  if (
    data.cardStyleCode !== undefined &&
    data.cardStyleCode !== (current.cardStyleCode ?? DEFAULT_CARD_STYLE)
  ) {
    submittedDataForUpdate.cardStyleCode = data.cardStyleCode
  }
  if (
    data.markerStyleCode !== undefined &&
    data.markerStyleCode !== (current.markerStyleCode ?? null)
  ) {
    submittedDataForUpdate.markerStyleCode = data.markerStyleCode
  }
  if (licenseChanged) submittedDataForUpdate.license = data.license
  if (projectCapabilitiesChanged) {
    submittedDataForUpdate.capabilities = submittedProjectCapabilities
  }
  if (roleMembershipChanged || roleCapabilityAssignmentsChanged) {
    submittedDataForUpdate.userRoles = submittedRolesWithCapabilities
  }
  if (hasSubmittedProperties) {
    submittedDataForUpdate.properties = normalizedSubmittedProperties
  }

  /* ----------------- */
  // UPDATE FLOW: AUTHORIZATION
  /* -------- */

  if (data.locationUpdatePolicy) {
    submittedDataForUpdate.locationUpdatePolicy = data.locationUpdatePolicy
  }
  // Apply role-based authorization for core update fields.
  if (data.featureIntentSettings)
    submittedDataForUpdate.flags = data.flags ?? current.flags
  if (data.imageIntentSettings)
    submittedDataForUpdate.imageIntentSettings = data.imageIntentSettings
  const updateDecision = authorizeProjectUpdateForSubmission({
    user,
    userRoles,
    resource: authResource,
    submittedData: submittedDataForUpdate,
  })
  if (!updateDecision.allowed) {
    invalid(issue(toIssueDetailMessage(updateDecision.code ?? 'INSUFFICIENT_ROLE')))
  }

  // Apply role-management authorization only when role membership changed.
  if (roleMembershipChanged) {
    const roleDecision = authorizeProjectManageRolesForSubmission({
      user,
      userRoles,
      resource: authResource,
    })
    if (!roleDecision.allowed) {
      invalid(issue(toIssueDetailMessage(roleDecision.code ?? 'INSUFFICIENT_ROLE')))
    }
  }

  // Handle changes to role-based capabilities, respecting the new ones.
  if (roleCapabilityAssignmentsChanged) {
    const assignDecision = authorizeProjectAssignCapabilitiesForSubmission({
      user,
      userRoles,
      resource: authResource,
    })
    if (!assignDecision.allowed) {
      invalid(issue(toIssueDetailMessage(assignDecision.code ?? 'INSUFFICIENT_ROLE')))
    }
  }

  // Allow projects to be assigned to or moved between organisations.
  if (organisationChanged && data.organisationId !== undefined) {
    const targetOrganisationScope = requireValue(
      await probeOrganisationHubForProject(db, data.organisationId as Id),
      () => invalid(issue('ORGANISATION_NOT_FOUND')),
    )

    const createOnTargetDecision = authorizeProjectCreateForSubmission({
      user,
      userRoles,
      organisationId: data.organisationId,
      resourceHubId: targetOrganisationScope.hubId,
      submittedData: data,
    })
    if (!createOnTargetDecision.allowed) {
      invalid(
        issue(toIssueDetailMessage(createOnTargetDecision.code ?? 'INSUFFICIENT_ROLE')),
      )
    }

    const deleteOnSourceDecision = authorizeProjectDeleteForSubmission({
      user,
      userRoles,
      resource: authResource,
    })
    if (!deleteOnSourceDecision.allowed) {
      invalid(
        issue(toIssueDetailMessage(deleteOnSourceDecision.code ?? 'INSUFFICIENT_ROLE')),
      )
    }
  }
  // Perform additional auth checks if capabilities changed.
  if (projectCapabilitiesChanged) {
    const manageCapabilitiesDecision = authorizeProjectManageCapabilitiesForSubmission({
      user,
      userRoles,
      resource: authResource,
    })
    if (!manageCapabilitiesDecision.allowed) {
      invalid(
        issue(
          toIssueDetailMessage(manageCapabilitiesDecision.code ?? 'INSUFFICIENT_ROLE'),
        ),
      )
    }
  }

  /* ----------------- */
  // UPDATE FLOW: CONCURRENCY + UNIQUENESS
  /* -------- */

  // Enforce optimistic concurrency guard.
  const updatedAt = meta?.updatedAt
  if (!updatedAt || updatedAt !== current.modifiedAt) {
    invalid(issue(toIssueDetailMessage('STALE_WRITE')))
  }

  // Enforce uniqueness of code.
  if (normalizedCode !== undefined) {
    await validateUniqueNonReservedCode({
      code: normalizedCode,
      current,
      isReservedCode,
      probeExisting: code => probeExistingProject(db, code),
      onReserved: () => invalid(issue.data.code(toIssueDetailMessage('CODE_RESERVED'))),
      onConflict: () =>
        invalid(issue.data.code(toIssueDetailMessage('CODE_ALREADY_EXISTS'))),
    })
  }

  /* ----------------- */
  // UPDATE FLOW: PERSISTENCE
  /* -------- */

  let propertyRelations: Pick<
    Parameters<typeof updateProjectByIdWithConcurrency>[1],
    'properties' | 'inheritedProperties'
  > = {}
  if (hasSubmittedProperties) {
    const submittedPropertiesWithProjectId = toSubmittedLocalPropertiesWithProjectId(
      submittedLocalProperties,
      current.id,
    )
    const submittedLocalPropertyIds = toSubmittedPropertyIdSet(
      submittedPropertiesWithProjectId,
    )
    const existingLocalProperties = (currentEntity.properties ?? []).filter(
      property => property.scope === 'project',
    )
    const shouldPreserveExistingLocalProperties =
      !meta?.submittedTabs &&
      submittedPropertiesWithProjectId.length === 0 &&
      existingLocalProperties.length > 0

    const preservedLocalProperties = shouldPreserveExistingLocalProperties
      ? toPreservedLocalPropertiesForProject({
          existingLocalProperties,
          submittedLocalPropertyIds,
          projectId: current.id,
        })
      : []
    const localPropertiesToPersist = [
      ...submittedPropertiesWithProjectId,
      ...preservedLocalProperties,
    ]
    propertyRelations = {
      properties: localPropertiesToPersist,
      inheritedProperties: mergeProjectInheritedPropertySyncItems(
        localPropertiesToPersist,
        submittedInheritedProperties,
      ),
    }
  }

  // Persist main record atomically with optimistic concurrency.
  const persisted = requireValue(
    await updateProjectByIdWithConcurrency(db, {
      featureIntentSettings: data.featureIntentSettings,
      featureNameProperties: hasSubmittedProperties
        ? normalizedSubmittedProperties.map(property => ({
            id: property.id,
            dataType: property.dataType,
            component: property.component,
            audience: property.audience,
          }))
        : undefined,
      imageIntentSettings: data.imageIntentSettings,
      actorId: user.id,
      id: current.id as Id,
      updatedAt: updatedAt as string,
      i18n: data.i18n,
      ...(hasSubmittedUserRoles &&
      (roleMembershipChanged || roleCapabilityAssignmentsChanged)
        ? { userRoles: toUserRoles(submittedRolesWithCapabilities, current.id) }
        : {}),
      ...(data.mapStyleCode !== undefined
        ? { mapStyleCode: data.mapStyleCode || null }
        : {}),
      ...propertyRelations,
      ...(hasSubmittedLayers ? { layers: normalizedSubmittedLayers } : {}),
      locationUpdatePolicy: data.locationUpdatePolicy,
      data: {
        organisationId: data.organisationId,
        code: normalizedCode,
        useAllInOrgContext: data.useAllInOrgContext,
        ...(data.settings !== undefined ? { settings: nextSettings } : {}),
        flags: data.flags,
        cardStyleCode: data.cardStyleCode,
        markerStyleCode: data.markerStyleCode,
        ...(persistedLicense ? { license: persistedLicense } : {}),
        ...(data.capabilities !== undefined
          ? { capabilities: submittedProjectCapabilities }
          : {}),
      },
    }).catch(cause => {
      if (cause instanceof FeatureIntentPolicyError)
        invalid(issue.data.featureIntentSettings(cause.message))
      if (isProjectMapStyleUnavailable(cause)) invalid(issue('MAP_STYLE_NOT_AVAILABLE'))
      throw cause
    }),
    () => invalid(issue(toIssueDetailMessage('STALE_WRITE'))),
  )

  /* ----------------- */
  // UPDATE FLOW: COMMITTED RESPONSE
  /* -------- */

  if (data.featureIntentSettings)
    await getFeatureIntentSettings({ type: 'project', id: current.id }).refresh()
  scheduleAutomaticTranslations(ctx, 'project', persisted.id, params.data.i18n)
  schedulePropertyTranslations(ctx, params.data.properties)
  return toCreatedResponseShape(persisted)
})

/**
 * Toggles project publish state after role-based authorization.
 *
 * @param params - Command payload validated by `PublishProjectSchema`.
 * @param params.id - Target project id.
 * @param params.state - Next publish state.
 * @param params.publishChildren - Opts into publishing all associated descendant drafts.
 * @returns A promise resolving to `{ data: { id, isPublished } }`.
 */
export const publishProject = guardedCommand(
  PublishProjectSchema,
  async (params, ctx) => {
    const { db, user, userRoles } = ctx
    const projectId = params.id as Id

    // Probe target record existence.
    const probed = await resolveProjectCommandProbe(db, projectId, () => {
      throw error(404, 'PROJECT_NOT_FOUND')
    })
    // Apply role-based authorization.
    ensureProjectCommandAllowed(
      authorizeProjectPublishForSubmission({
        user,
        userRoles,
        resource: {
          id: probed.id,
          organisationId: probed.organisationId,
          hubId: probed.hubId,
        },
      }),
      toIssueDetailMessage,
    )

    // Persist publish state update.
    const publishedAt = new Date().toISOString()
    const nextLicense = params.state
      ? appendProjectLicenseHistory(
          normalizeProjectLicense(probed.license),
          publishedAt,
        )
      : undefined
    const persisted = requireValue(
      await updateProjectPublishedStateById(db, {
        actorId: user.id,
        id: projectId,
        state: params.state,
        expectedScope: probed,
        publishChildren: params.publishChildren,
        publisherId: user.id,
        publishedAt,
        ...(nextLicense
          ? { license: nextLicense, expectedLicense: probed.license }
          : { license: undefined, expectedLicense: undefined }),
      }),
      () => {
        throw error(409, 'STALE_PROJECT_PUBLICATION')
      },
    )

    // guardedCommand refreshes every requested editor and hierarchy query variant.
    // Do not consume only one variant here: skipped queries become client errors.

    return toBooleanStateResponseShape(persisted, 'isPublished')
  },
)

/**
 * Toggles project archive state after role-based authorization.
 *
 * @param params - Command payload validated by `RemoveProjectSchema`.
 * @param params.id - Target project id.
 * @param params.state - Next archive state.
 * @returns A promise resolving to `{ data: { id, isArchived } }`.
 */
export const archiveProject = guardedCommand(
  RemoveProjectSchema,
  async (params, ctx) => {
    const { db, user, userRoles } = ctx
    const projectId = params.id as Id
    const probed = await resolveProjectCommandProbe(db, projectId, () => {
      throw error(404, 'PROJECT_NOT_FOUND')
    })

    // Apply role-based authorization.
    ensureProjectCommandAllowed(
      authorizeProjectDeleteForSubmission({
        user,
        userRoles,
        resource: {
          id: probed.id,
          organisationId: probed.organisationId,
          hubId: probed.hubId,
        },
      }),
      toIssueDetailMessage,
    )

    // Persist archive state update.
    const persisted = requireValue(
      await updateProjectArchivedStateById(db, {
        actorId: user.id,
        id: projectId,
        state: params.state,
        expectedScope: probed,
      }),
      () => {
        throw error(404, 'PROJECT_NOT_FOUND')
      },
    )

    // guardedCommand refreshes every requested editor and hierarchy query variant.
    // Do not consume only one variant here: skipped queries become client errors.
    return toBooleanStateResponseShape(persisted, 'isArchived')
  },
)
