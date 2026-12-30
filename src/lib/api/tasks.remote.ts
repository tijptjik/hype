// REMOTE
import { guardedCommand, guardedForm, guardedQuery } from '#lib/api/server/guarded.js'
import { error } from '@sveltejs/kit'
// SYSTEM TASKS
import { listSystemTasks } from '#lib/db/services/systemTask.js'
import { systemTasksOnly } from '#lib/tasks.system.js'
// SERVICES
import { resolveContributionPlace } from '#lib/api/services/contributionPlace.js'
// LIFECYCLE
import { hasFeatureLifecycleStorage } from '#lib/db/services/featureLifecycle.js'
import {
  submitFeatureCreationTask,
  readFeatureCreationTask,
  reviewFeatureCreationTask,
  featureCreationTaskFormData,
} from '#lib/db/services/featureLifecycleCreationTask.js'
import { saveUserContributedCreationTask } from '#lib/api/services/feature.js'
// I18N
import { getLocale } from '#lib/i18n.js'
// DRIZZLE
import { and, eq, sql } from 'drizzle-orm'
import { isLocationTaskId } from '#lib/locations/tasks.js'
import { canManageSharedLocationIdentity } from '#lib/api/services/authz/location.js'
import { isRelevantHubAdmin } from '#lib/api/services/authz/index.js'
import { chunkedInArray } from '#lib/utils/batch-query.js'
// ANALYTICS
import { recordTaskContribution } from '#lib/analytics/productUsage.server.js'
// API
import { scheduleFeatureMtr } from '#lib/api/services/feature-mtr.js'
import { getValidQueryParams as validateQueryParams } from '#lib/api/index.js'
import {
  authorizeTaskListForContext,
  authorizeTaskReadForProbe,
  authorizeTaskReassignForProbe,
  authorizeFeatureCreateForSubmission,
  toAuthMessage,
} from '#lib/api/services/authz/index.js'
import {
  feature,
  layer,
  organisation,
  project,
  task as taskTable,
} from '#lib/db/schema/index.js'
import { hasFeatureTaskTransfer } from '#lib/db/services/featureUploadEvidence.js'
import { taskLifecycleScopeCondition } from '#lib/db/services/task-scope.js'
import {
  BeginMissingReportDraftSchema,
  BeginNewFeatureDraftSchema,
  BeginNewPhotosDraftSchema,
  FinalizeTaskDraftSchema,
  GetTaskEditorDataSchema,
  GetTasksSchema,
  ReassignTaskLayerSchema,
  ReviewTaskSchema,
  SubmitMissingReportSchema,
  SubmitNewFeatureSchema,
  SubmitNewPhotosSchema,
} from '#lib/db/zod/schema/task.js'
import {
  createTask,
  loadTask,
  listTasks,
  probeTaskQuery,
  commitTaskImageReview,
  commitTaskFeatureReview,
  commitTaskFeatureDraftFinalization,
  commitTaskDraftFinalization,
  createTaskWithDependencies,
} from '#lib/db/services/task.js'
import {
  probeFeatureForUpdate,
  updateFeatureByIdWithConcurrency,
} from '#lib/db/services/feature.js'
import {
  listAssignableTaskLayers,
  probeLayerForUpdate,
} from '#lib/db/services/layer.js'
import {
  assertUserContributedFeatureDraftIsSubmittable,
  createUserContributedFeatureTask,
  updateUserContributedFeatureTaskDraft,
} from '#lib/api/services/feature.js'
// API SERVICES
import { assignInitialTaskHistoricalLayer } from '#lib/db/services/taskLayerAssignment.js'
import {
  getTaskWithRelations,
  toEntityResponseShape,
  toListResponseShape,
  toTaskProfile,
  toQueryConditions,
  toTaskPrisms,
} from '#lib/api/services/task.js'
// TYPES
import type { EntityResponse, Id, ListResponse } from '#lib/types.js'
import type {
  GuardedBaseContext,
  GuardedCommandContext,
  GuardedFormContext,
} from '#lib/api/guarded.types.js'
import type { TaskDB } from '#lib/db/zod/schema/task.types.js'
import type {
  BeginMissingReportDraftInput,
  BeginNewFeatureDraftInput,
  BeginNewPhotosDraftInput,
  SubmitMissingReportInput,
  SubmitNewFeatureInput,
  SubmitNewPhotosInput,
  TaskAdminProfile,
  TaskEntityByProfile,
  TaskGetParamsByProfile,
  TaskListByProfile,
  TaskListParamsByProfile,
  TaskProfile,
} from '#lib/db/zod/schema/task.types.js'

// +++ Table Of Contents
// ═══════════════════════
// TABLE OF CONTENTS
// ═══════════════════════
//
// GET
// - getTasks
// - getTask
//
// COMMAND
// - beginMissingReportDraft
// - beginNewFeatureDraft
// - beginNewPhotosDraft
// - finalizeTaskDraft
// - submitMissingReport
// - submitNewFeature
// - submitNewPhotos
// - reviewTask
// - reassignTaskLayer
//

/**
 * Rejects contribution writes from an anonymous session.
 *
 * @param user - Authenticated user resolved for the remote request.
 * @returns Nothing when the session belongs to a durable account.
 * @remarks Treat a missing anonymous marker as untrusted so a partial or stale
 * session object cannot turn a guest into a contributor.
 */
const assertContributionAccount = (
  user: GuardedCommandContext['user'] | GuardedFormContext['user'],
): void => {
  if (user.isAnonymous !== false) throw error(403, 'ACCOUNT_REQUIRED')
}

/**
 * Verifies that a contribution target resolves to a currently public layer,
 * project, and organisation chain.
 *
 * @param db Database handle.
 * @param target Submitted layer ancestry identifiers.
 * @returns Resolves when the target chain is valid for public contribution.
 * @throws 400 for an inconsistent or missing resource chain, otherwise 403 for
 * a non-public target.
 */
const assertPublicContributionScope = async (
  db: GuardedCommandContext['db'],
  target: {
    layerId: string
    projectId: string
    organisationId: string
  },
): Promise<void> => {
  const [scope] = await db
    .select({
      layerId: layer.id,
      layerProjectId: layer.projectId,
      layerOrganisationId: layer.organisationId,
      layerIsPublished: layer.isPublished,
      layerIsArchived: layer.isArchived,
      projectId: project.id,
      projectOrganisationId: project.organisationId,
      projectIsPublished: project.isPublished,
      projectIsArchived: project.isArchived,
      organisationId: organisation.id,
      organisationIsPublished: organisation.isPublished,
      organisationIsArchived: organisation.isArchived,
    })
    .from(layer)
    .innerJoin(project, eq(layer.projectId, project.id))
    .innerJoin(organisation, eq(project.organisationId, organisation.id))
    .where(
      and(
        eq(layer.id, target.layerId as Id),
        eq(layer.projectId, target.projectId as Id),
        eq(layer.organisationId, target.organisationId as Id),
        eq(project.id, target.projectId as Id),
        eq(project.organisationId, target.organisationId as Id),
        eq(organisation.id, target.organisationId as Id),
      ),
    )
    .limit(1)

  if (!scope) throw error(400, 'TASK_FEATURE_SCOPE_MISMATCH')
  if (
    !scope.layerIsPublished ||
    scope.layerIsArchived ||
    !scope.projectIsPublished ||
    scope.projectIsArchived ||
    !scope.organisationIsPublished ||
    scope.organisationIsArchived
  ) {
    throw error(403, 'FEATURE_NOT_AVAILABLE')
  }
}

/**
 * Verifies that a contribution target is a currently public feature in the
 * submitted layer/project/organisation chain.
 *
 * @param db Database handle.
 * @param target Submitted feature ancestry identifiers.
 * @returns Resolves when the target is valid for public contribution.
 * @throws 400 for an inconsistent or missing resource chain, otherwise 403 for
 * a non-public target.
 * @remarks The submitted layer id is checked against the persisted feature so
 * callers cannot attach a contribution to an unrelated layer identifier.
 */
const assertPublicContributionTarget = async (
  db: GuardedCommandContext['db'],
  target: {
    featureId: string
    layerId: string
    projectId: string
    organisationId: string
  },
): Promise<void> => {
  const [scope] = await db
    .select({
      featureId: feature.id,
      featureLayerId: feature.layerId,
      featureIsPublished: feature.isPublished,
      featureIsArchived: feature.isArchived,
      featureIsDraft: feature.isDraft,
      layerIsPublished: layer.isPublished,
      layerIsArchived: layer.isArchived,
      projectIsPublished: project.isPublished,
      projectIsArchived: project.isArchived,
      organisationIsPublished: organisation.isPublished,
      organisationIsArchived: organisation.isArchived,
    })
    .from(feature)
    .innerJoin(layer, eq(feature.layerId, layer.id))
    .innerJoin(project, eq(feature.projectId, project.id))
    .innerJoin(organisation, eq(project.organisationId, organisation.id))
    .where(
      and(
        eq(feature.id, target.featureId as Id),
        eq(feature.layerId, target.layerId as Id),
        eq(feature.projectId, target.projectId as Id),
        eq(feature.organisationId, target.organisationId as Id),
        eq(layer.projectId, target.projectId as Id),
        eq(layer.organisationId, target.organisationId as Id),
        eq(project.organisationId, target.organisationId as Id),
      ),
    )
    .limit(1)

  if (!scope) throw error(400, 'TASK_FEATURE_SCOPE_MISMATCH')
  if (
    !scope.featureIsPublished ||
    scope.featureIsArchived ||
    scope.featureIsDraft ||
    !scope.layerIsPublished ||
    scope.layerIsArchived ||
    !scope.projectIsPublished ||
    scope.projectIsArchived ||
    !scope.organisationIsPublished ||
    scope.organisationIsArchived
  ) {
    throw error(403, 'FEATURE_NOT_AVAILABLE')
  }
}

/** Keep identity and merge tasks within the same ownership authority as their source review APIs.
 * @param ctx Authenticated request context. @returns A narrowing condition for the combined queue.
 * @remarks Project maintenance alone cannot administer shared Location identities.
 */
function locationIdentityTaskCondition(ctx: GuardedBaseContext) {
  if (
    canManageSharedLocationIdentity({
      isAnonymous: ctx.user.isAnonymous,
      userRoles: ctx.userRoles,
    })
  )
    return sql`1`
  const owners = ctx.userRoles.flatMap(role =>
    role.type === 'organisation' && role.role === 'owner' && role.organisationId
      ? [role.organisationId]
      : [],
  )
  const ownsScope =
    ctx.user.superAdmin ||
    isRelevantHubAdmin(ctx.userRoles, ctx.event.locals.hub.id ?? null)
      ? sql`1`
      : chunkedInArray(taskTable.organisationId, owners)
  return sql`(task.type NOT IN ('locationIdentity','locationMerge') OR (${ownsScope} AND EXISTS (
    SELECT 1 FROM location owned WHERE owned.id=json_extract(task.locationTask,'$.locationId') AND owned.ownerOrganisationId=task.organisationId)))`
}

/**
 * Returns a role-scoped task list for admin callers.
 *
 * @param params List query params validated by `GetTasksSchema`.
 * @param params.conditions Optional task filters.
 * @param params.prisms Optional organisation/project/layer prisms.
 * @param params.pagination Optional pagination controls.
 * @param params.sorting Optional sorting controls.
 * @param params.q Optional text query.
 * @param params.meta Optional request metadata.
 * @returns Paged task list response.
 */
const getTasksQuery = guardedQuery(GetTasksSchema, async (params, ctx) => {
  const { db, event, user, userRoles, isAdminRequest } = ctx
  const profile = toTaskProfile(params.meta?.profile, 'list')
  const systemOnly = systemTasksOnly(params.resource)
  if (params.resource && (!isAdminRequest || !user.superAdmin || user.isAnonymous))
    error(403, 'INSUFFICIENT_ROLE')
  const normalizedConditions = Object.fromEntries(
    Object.entries(params.conditions ?? {}).filter(
      ([, value]) => value !== null && value !== undefined,
    ),
  )

  const queryParams = validateQueryParams<TaskDB>(
    taskTable,
    normalizedConditions as Partial<TaskDB>,
    { isDraft: false } as Partial<TaskDB>,
  )
  const normalizedPrisms = toTaskPrisms(params.prisms)

  const listDecision = authorizeTaskListForContext({
    user,
    userRoles,
    isAdminRequest,
    organisationIds: normalizedPrisms?.organisation ?? [],
    projectIds: normalizedPrisms?.project ?? [],
    resourceHubId: event.locals.hub.id ?? null,
  })
  if (!listDecision.allowed) {
    throw error(403, toAuthMessage(listDecision.code ?? 'INSUFFICIENT_ROLE'))
  }

  const { conditions, filtersToApply } = toQueryConditions(
    db,
    user,
    isAdminRequest,
    queryParams,
    userRoles,
    normalizedPrisms,
    event.locals.hub.id ?? null,
  )

  conditions.push(locationIdentityTaskCondition(ctx))
  if (params.locationOnly)
    conditions.push(
      sql`task.type IN ('locationFacts','locationPosition','locationIdentity','locationMerge')`,
    )
  if (params.resource === 'feature')
    conditions.push(
      sql`task.type NOT IN ('locationFacts','locationPosition','locationIdentity','locationMerge')`,
    )
  if (params.resource === 'location')
    conditions.push(
      sql`task.type IN ('locationFacts','locationPosition','locationIdentity','locationMerge')`,
    )
  const includeSystem = Boolean(
    isAdminRequest &&
      user.superAdmin &&
      !user.isAnonymous &&
      !params.locationOnly &&
      params.resource !== 'feature' &&
      (systemOnly ||
        (!params.conditions?.type &&
          !params.conditions?.reviewAction &&
          !params.conditions?.featureId &&
          !Object.values(normalizedPrisms ?? {}).some(ids => ids.length))),
  )
  const systemRows = includeSystem
    ? await listSystemTasks(db, {
        resource: params.resource,
        isReviewed: params.conditions?.isReviewed,
        reviewOutcome: params.conditions?.reviewOutcome,
        q: params.q,
      })
    : []
  const result = systemOnly
    ? { data: [], totalCount: 0 }
    : await listTasks(
        db,
        getTaskWithRelations(profile),
        conditions,
        {
          ...event.locals.hub,
          isSuperAdmin: Boolean(user.superAdmin),
          includeLocationReviews: true,
          mockLocationFeatureId: import.meta.env.DEV
            ? params.mockLocationFeatureId
            : undefined,
        },
        includeSystem ? undefined : params.pagination,
        params.sorting,
        {
          q: params.q,
          filtersToApply,
          locale: getLocale(),
        },
      )

  const response = await toListResponseShape(result, profile)
  if (!includeSystem) return { ...response, systemTasks: [] }
  // Page both resource families together so totals and offsets describe the same queue.
  const sortBy = params.sorting?.sortBy ?? 'modifiedAt'
  const direction = params.sorting?.sortOrder === 'asc' ? 1 : -1
  const combined = [
    ...response.data.map(row => ({
      id: row.id,
      row,
      system: false,
      key:
        sortBy === 'title'
          ? (Object.values(row.feature?.i18n ?? {})[0]?.title ?? '')
          : String(row[sortBy as 'modifiedAt' | 'createdAt' | 'type'] ?? ''),
    })),
    ...systemRows.map(row => ({
      id: row.id,
      row,
      system: true,
      key: String(
        row[sortBy as 'title' | 'modifiedAt' | 'createdAt' | 'type'] ?? row.modifiedAt,
      ),
    })),
  ].sort((a, b) => direction * a.key.localeCompare(b.key) || a.id.localeCompare(b.id))
  const offset = params.pagination?.offset ?? 0
  const limit = params.pagination?.limit
  const selected = combined.slice(offset, limit == null ? undefined : offset + limit)
  const hasMore = offset + selected.length < combined.length
  return {
    ...response,
    data: selected
      .filter(item => !item.system)
      .map(item => item.row) as typeof response.data,
    systemTasks: selected
      .filter(item => item.system)
      .map(item => item.row) as typeof systemRows,
    totalCount: combined.length,
    offset,
    limit,
    hasMore,
    nextOffset: hasMore ? offset + selected.length : null,
  }
})
export const getTasks = getTasksQuery as typeof getTasksQuery &
  (<P extends TaskProfile = 'list'>(
    params: TaskListParamsByProfile<P>,
  ) => Promise<ListResponse<TaskListByProfile<P>>>)

/**
 * Returns the task editor payload for the admin task page.
 *
 * @param params Query params containing the task id.
 * @param ctx Guarded remote context.
 * @returns Task editor data with optional reassignment options.
 */
const getTaskQuery = guardedQuery(GetTaskEditorDataSchema, async (params, ctx) => {
  const { db, user, userRoles, isAdminRequest, event } = ctx
  const profile = toTaskProfile(params.meta?.profile, 'admin')
  const taskId = params.id as Id

  const probe = await probeTaskQuery(db, {
    ref: taskId,
  })
  if (!probe) {
    return toEntityResponseShape(null, profile)
  }

  const readDecision = authorizeTaskReadForProbe({
    user,
    userRoles,
    isAdminRequest,
    probe,
  })
  if (!readDecision.allowed) {
    throw error(403, toAuthMessage(readDecision.code ?? 'INSUFFICIENT_ROLE'))
  }

  const queryParams = validateQueryParams<TaskDB>(taskTable, { id: taskId }, {
    isReviewed: probe.isReviewed,
  } as Partial<TaskDB>)
  const { conditions } = toQueryConditions(
    db,
    user,
    isAdminRequest,
    queryParams,
    userRoles,
    {
      organisation: [probe.organisationId],
      project: [probe.projectId],
      layer: [],
    },
    event.locals.hub.id ?? null,
  )

  if (isLocationTaskId(taskId)) conditions.push(locationIdentityTaskCondition(ctx))
  const rawTask = await loadTask(db, getTaskWithRelations(profile), conditions, {
    ...event.locals.hub,
    isSuperAdmin: Boolean(user.superAdmin),
    includeLocationReviews: isLocationTaskId(taskId),
    mockLocationFeatureId:
      import.meta.env.DEV && taskId.startsWith('mock:')
        ? taskId.split(':').slice(2).join(':')
        : undefined,
  })
  if (!rawTask) {
    return toEntityResponseShape(null, profile)
  }

  const canReassignLayer =
    rawTask.type === 'newFeature' &&
    Boolean(rawTask.featureId) &&
    !(await hasFeatureTaskTransfer(db, rawTask.id)) &&
    authorizeTaskReassignForProbe({
      user,
      userRoles,
      isAdminRequest,
      probe: {
        id: rawTask.id,
        organisationId: rawTask.organisationId,
        projectId: rawTask.projectId,
        resourceHubId: event.locals.hub.id ?? null,
      },
    }).allowed

  return toEntityResponseShape(rawTask, profile, {
    assignableLayers: canReassignLayer
      ? await listAssignableTaskLayers(db, rawTask.projectId as Id)
      : [],
    canReassignLayer,
  })
})
export const getTask = getTaskQuery as typeof getTaskQuery &
  (<P extends TaskProfile = 'admin'>(
    params: TaskGetParamsByProfile<P>,
  ) => Promise<EntityResponse<TaskEntityByProfile<P>>>)

/**
 * Creates a draft reported-missing task and returns its server-minted ID.
 *
 * @param input Draft task payload.
 * @param ctx Guarded remote context.
 * @returns Draft task row.
 */
export const beginMissingReportDraft = guardedCommand(
  BeginMissingReportDraftSchema,
  async (
    input: BeginMissingReportDraftInput,
    ctx: GuardedCommandContext,
  ): Promise<{ data: unknown }> => {
    assertContributionAccount(ctx.user)
    if (input.reason.trim().length < 5) {
      throw error(400, 'TASK_REASON_TOO_SHORT')
    }
    await assertPublicContributionTarget(ctx.db, input)

    const createdTask = await createTask(ctx.db, {
      type: 'reportedMissing',
      featureId: input.featureId,
      projectId: input.projectId,
      organisationId: input.organisationId,
      contributorId: ctx.userId,
      message: input.reason.trim(),
      isDraft: true,
      isReviewed: false,
    })

    return { data: createdTask }
  },
)

/**
 * Creates a draft new-feature task and its backing feature record.
 *
 * @param input Draft task payload.
 * @param ctx Guarded remote context.
 * @returns Draft task row and created feature identifiers.
 */
export const beginNewFeatureDraft = guardedCommand(
  BeginNewFeatureDraftSchema,
  async (
    input: BeginNewFeatureDraftInput,
    ctx: GuardedCommandContext,
  ): Promise<{ data: unknown }> => {
    assertContributionAccount(ctx.user)
    await assertPublicContributionScope(ctx.db, input.task)
    const region = ctx.event.locals.platform?.env?.PUBLIC_AZURE_TRANSLATION_REGION || ''
    const subscriptionKey = ctx.event.locals.platform?.env?.AZURE_TRANSLATION_KEY || ''
    const draftFeature = {
      ...input.task.feature,
      contributorId: ctx.userId,
    }

    if (await hasFeatureLifecycleStorage(ctx.db)) {
      const existing = input.task.taskId
        ? await ctx.db.get<{ featureId: string | null }>(
            sql`SELECT featureId FROM task WHERE id=${input.task.taskId} AND contributorId=${ctx.userId}`,
          )
        : null
      if (input.task.taskId && !existing) throw error(404, 'TASK_NOT_FOUND')
      if (!existing?.featureId)
        return {
          data: await saveUserContributedCreationTask(
            ctx.db,
            {
              feature: draftFeature,
              placeRef: input.task.placeRef,
              actorId: ctx.userId,
              taskId: input.task.taskId,
            },
            region,
            subscriptionKey,
          ),
        }
    }

    if (input.task.taskId) {
      const existingTask = await ctx.db.query.task.findFirst({
        where: and(
          eq(taskTable.id, input.task.taskId as Id),
          await taskLifecycleScopeCondition(ctx.db),
        ),
      })

      if (!existingTask) {
        throw error(404, 'TASK_NOT_FOUND')
      }

      if (existingTask.contributorId !== ctx.userId) {
        throw error(403, 'TASK_DRAFT_FORBIDDEN')
      }

      if (await hasFeatureTaskTransfer(ctx.db, existingTask.id))
        throw error(409, 'TASK_MOVED_REVIEW_DESTINATION')

      // Submitted contributions must not be reset to drafts by a stale editor.
      if (!existingTask.isDraft || existingTask.isReviewed) {
        throw error(409, 'TASK_DRAFT_ALREADY_SUBMITTED')
      }

      if (existingTask.type !== 'newFeature') {
        throw error(400, 'TASK_TYPE_MISMATCH')
      }

      if (!existingTask.featureId) {
        throw error(400, 'TASK_FEATURE_REQUIRED')
      }

      const { feature: updatedFeature, task: updatedTask } =
        await updateUserContributedFeatureTaskDraft(
          ctx.db,
          existingTask,
          { ...draftFeature, isDraft: true },
          region,
          subscriptionKey,
        )

      scheduleFeatureMtr(ctx.event.locals.platform, updatedFeature.id)

      return {
        data: {
          task: updatedTask,
          featureId: updatedFeature.id,
          layerId: updatedFeature.layerId,
          projectId: updatedFeature.projectId,
          organisationId: updatedFeature.organisationId,
        },
      }
    }

    const { feature: createdFeature, task: createdTask } =
      await createUserContributedFeatureTask(
        ctx.db,
        { ...draftFeature, isDraft: true },
        region,
        subscriptionKey,
        { contributorId: ctx.userId },
      )

    scheduleFeatureMtr(ctx.event.locals.platform, createdFeature.id)

    return {
      data: {
        task: createdTask,
        featureId: createdFeature.id,
        layerId: createdFeature.layerId,
        projectId: createdFeature.projectId,
        organisationId: createdFeature.organisationId,
      },
    }
  },
)

/**
 * Creates a draft new-photo task and returns its server-minted ID.
 *
 * @param input Draft task payload.
 * @param ctx Guarded remote context.
 * @returns Draft task row.
 */
export const beginNewPhotosDraft = guardedCommand(
  BeginNewPhotosDraftSchema,
  async (
    input: BeginNewPhotosDraftInput,
    ctx: GuardedCommandContext,
  ): Promise<{ data: unknown }> => {
    assertContributionAccount(ctx.user)
    await assertPublicContributionTarget(ctx.db, input)
    const createdTask = await createTask(ctx.db, {
      type: 'newPhoto',
      featureId: input.featureId,
      projectId: input.projectId,
      organisationId: input.organisationId,
      contributorId: ctx.userId,
      isDraft: true,
      isReviewed: false,
    })

    return { data: createdTask }
  },
)

/**
 * Marks a draft task as finalized after direct image uploads complete.
 *
 * @param params Draft task identifier.
 * @param ctx Guarded remote context.
 * @returns Updated task row.
 */
export const finalizeTaskDraft = guardedCommand(
  FinalizeTaskDraftSchema,
  async (params, ctx): Promise<{ data: unknown }> => {
    assertContributionAccount(ctx.user)
    const draftTask = await ctx.db.query.task.findFirst({
      with: {
        images: true,
      },
      where: and(
        eq(taskTable.id, params.id as Id),
        await taskLifecycleScopeCondition(ctx.db),
      ),
    })

    if (!draftTask) {
      throw error(404, 'TASK_NOT_FOUND')
    }

    if (draftTask.contributorId !== ctx.userId) {
      throw error(403, 'TASK_DRAFT_FORBIDDEN')
    }

    if (!draftTask.isDraft) {
      return { data: draftTask }
    }

    if (!draftTask.images || draftTask.images.length === 0) {
      throw error(400, 'TASK_IMAGE_REQUIRED')
    }

    if (
      draftTask.type === 'reportedMissing' &&
      (!draftTask.message || draftTask.message.trim().length < 5)
    ) {
      throw error(400, 'TASK_REASON_TOO_SHORT')
    }

    if (
      draftTask.type === 'newFeature' &&
      !draftTask.featureId &&
      (await hasFeatureLifecycleStorage(ctx.db))
    ) {
      if (
        !(await submitFeatureCreationTask(ctx.db, {
          taskId: draftTask.id,
          actorId: ctx.userId,
        }))
      )
        throw error(409, 'STALE_TASK_DRAFT')
      return { data: { ...draftTask, isDraft: false } }
    }

    if (draftTask.type === 'newFeature' && draftTask.featureId) {
      const featureProbe = await probeFeatureForUpdate(
        ctx.db,
        draftTask.featureId as Id,
      )

      if (!featureProbe) {
        throw error(404, 'FEATURE_NOT_FOUND')
      }

      // Validate content after capturing its revision so edits during validation conflict.
      if (!(await hasFeatureTaskTransfer(ctx.db, draftTask.id)))
        await assertUserContributedFeatureDraftIsSubmittable(
          ctx.db,
          draftTask.featureId as Id,
        )

      const finalized = await commitTaskFeatureDraftFinalization(ctx.db, {
        task: draftTask,
        feature: featureProbe,
      })
      if (!finalized) {
        throw error(409, 'STALE_TASK_DRAFT')
      }
      recordTaskContribution(ctx.event.locals, draftTask)
    } else {
      const finalizedTask = await commitTaskDraftFinalization(ctx.db, draftTask)
      if (!finalizedTask) throw error(409, 'STALE_TASK_DRAFT')
      recordTaskContribution(ctx.event.locals, finalizedTask)
      return { data: finalizedTask }
    }

    const finalizedTask = await loadTask(
      ctx.db,
      getTaskWithRelations('admin'),
      [eq(taskTable.id, params.id as Id)],
      { ...ctx.event.locals.hub, isSuperAdmin: Boolean(ctx.user.superAdmin) },
    )
    if (!finalizedTask) throw error(404, 'TASK_NOT_FOUND')
    return toEntityResponseShape(finalizedTask, 'admin')
  },
)

/**
 * Creates a reported-missing task without routing through the legacy REST endpoint.
 *
 * @param input Missing-report payload.
 * @param ctx Guarded remote context.
 * @returns Created task row.
 */
export const submitMissingReport = guardedForm(
  SubmitMissingReportSchema,
  async (
    input: SubmitMissingReportInput,
    ctx: GuardedFormContext,
  ): Promise<{ data: unknown }> => {
    assertContributionAccount(ctx.user)
    if (!Array.isArray(input.photos) || input.photos.length === 0) {
      ctx.invalid(ctx.issue('At least one image is required as evidence'))
    }

    if (input.reason.trim().length < 5) {
      ctx.invalid(ctx.issue('Reason must be at least 5 characters long'))
    }
    await assertPublicContributionTarget(ctx.db, input)

    const region = ctx.event.locals.platform?.env?.PUBLIC_AZURE_TRANSLATION_REGION || ''
    const subscriptionKey = ctx.event.locals.platform?.env?.AZURE_TRANSLATION_KEY || ''

    const createdTask = await createTaskWithDependencies(
      ctx.db,
      {
        type: 'reportedMissing',
        featureId: input.featureId,
        layerId: input.layerId,
        projectId: input.projectId,
        organisationId: input.organisationId,
        contributorId: ctx.userId,
        message: input.reason.trim(),
      },
      input.photos,
      ctx.userId,
      region,
      subscriptionKey,
      ctx.event.fetch,
    )

    recordTaskContribution(ctx.event.locals, createdTask)
    return { data: createdTask }
  },
)

/**
 * Creates a new-feature task through the remote command layer.
 *
 * @param input New-feature payload.
 * @param ctx Guarded remote context.
 * @returns Created task row.
 */
export const submitNewFeature = guardedCommand(
  SubmitNewFeatureSchema,
  async (
    input: SubmitNewFeatureInput,
    ctx: GuardedCommandContext,
  ): Promise<{ data: unknown }> => {
    assertContributionAccount(ctx.user)
    if (!Array.isArray(input.photos) || input.photos.length === 0) {
      throw error(400, 'TASK_IMAGE_REQUIRED')
    }
    await assertPublicContributionScope(ctx.db, input.task)

    const region = ctx.event.locals.platform?.env?.PUBLIC_AZURE_TRANSLATION_REGION || ''
    const subscriptionKey = ctx.event.locals.platform?.env?.AZURE_TRANSLATION_KEY || ''

    const createdTask = await createTaskWithDependencies(
      ctx.db,
      input.task,
      input.photos,
      ctx.userId,
      region,
      subscriptionKey,
      ctx.event.fetch,
    )

    recordTaskContribution(ctx.event.locals, createdTask)
    return { data: createdTask }
  },
)

/**
 * Creates a new-photo task through the remote command layer.
 *
 * @param input New-photo payload.
 * @param ctx Guarded remote context.
 * @returns Created task row.
 */
export const submitNewPhotos = guardedCommand(
  SubmitNewPhotosSchema,
  async (
    input: SubmitNewPhotosInput,
    ctx: GuardedCommandContext,
  ): Promise<{ data: unknown }> => {
    assertContributionAccount(ctx.user)
    if (!Array.isArray(input.photos) || input.photos.length === 0) {
      throw error(400, 'TASK_IMAGE_REQUIRED')
    }
    await assertPublicContributionTarget(ctx.db, input)

    const region = ctx.event.locals.platform?.env?.PUBLIC_AZURE_TRANSLATION_REGION || ''
    const subscriptionKey = ctx.event.locals.platform?.env?.AZURE_TRANSLATION_KEY || ''

    const createdTask = await createTaskWithDependencies(
      ctx.db,
      {
        type: 'newPhoto',
        featureId: input.featureId,
        layerId: input.layerId,
        projectId: input.projectId,
        organisationId: input.organisationId,
        contributorId: ctx.userId,
      },
      input.photos,
      ctx.userId,
      region,
      subscriptionKey,
      ctx.event.fetch,
    )

    recordTaskContribution(ctx.event.locals, createdTask)
    return { data: createdTask }
  },
)

/**
 * Reviews a task from the admin task editor.
 *
 * @param params Review command params.
 * @param ctx Guarded remote context.
 * @returns Updated task entity.
 */
export const reviewTask = guardedCommand(
  ReviewTaskSchema,
  async (params, ctx): Promise<EntityResponse<TaskAdminProfile>> => {
    const taskId = params.id as Id
    if (isLocationTaskId(params.id)) error(400, 'LOCATION_TASK_USE_SOURCE_REVIEW')
    const probe = await probeTaskQuery(ctx.db, {
      ref: taskId,
    })
    if (!probe) {
      return toEntityResponseShape(null, 'admin')
    }

    const readDecision = authorizeTaskReadForProbe({
      user: ctx.user,
      userRoles: ctx.userRoles,
      isAdminRequest: ctx.isAdminRequest,
      probe,
    })
    if (!readDecision.allowed) {
      throw error(403, toAuthMessage(readDecision.code ?? 'INSUFFICIENT_ROLE'))
    }

    const rawTask = await loadTask(
      ctx.db,
      getTaskWithRelations('admin'),
      [
        eq(taskTable.id, taskId),
        eq(taskTable.projectId, probe.projectId),
        eq(taskTable.organisationId, probe.organisationId),
      ],
      {
        ...ctx.event.locals.hub,
        isSuperAdmin: Boolean(ctx.user.superAdmin),
      },
    )
    if (!rawTask) {
      throw error(404, 'TASK_NOT_FOUND')
    }

    // A stale editor must not overwrite a completed review or its feature changes.
    if (rawTask.isReviewed) {
      throw error(409, 'TASK_ALREADY_REVIEWED')
    }

    // Contributors must finish validation and uploads before moderation can begin.
    if (rawTask.isDraft) {
      throw error(409, 'TASK_NOT_SUBMITTED')
    }

    if (
      rawTask.type === 'newFeature' &&
      !rawTask.featureId &&
      (await hasFeatureLifecycleStorage(ctx.db))
    ) {
      if (params.action !== 'accept' && params.action !== 'reject')
        throw error(400, 'INVALID_TASK_ACTION')
      const proposed = await readFeatureCreationTask(ctx.db, { taskId, guard: sql`1` })
      if (!proposed) throw error(409, 'STALE_TASK_REVIEW')
      if (
        params.imageReview &&
        (params.imageReview.taskId !== taskId ||
          params.imageReview.proposalVersion !== proposed.version)
      )
        throw error(409, 'STALE_TASK_REVIEW')
      const scope = await probeLayerForUpdate(ctx.db, proposed.scope.layerId)
      if (!scope) throw error(409, 'STALE_TASK_REVIEW')
      const decision = authorizeFeatureCreateForSubmission({
        user: ctx.user,
        userRoles: ctx.userRoles,
        resource: { ...proposed.scope, resourceHubId: scope.hubId },
        submittedData: featureCreationTaskFormData(proposed),
      })
      if (!decision.allowed) throw error(403, decision.code ?? 'INSUFFICIENT_ROLE')
      // Rejecting a proposal never imports an establishment or changes a Location.
      const place =
        params.action === 'accept' && proposed.scope.placeRef
          ? await resolveContributionPlace(ctx, proposed)
          : null
      const persisted = await reviewFeatureCreationTask(ctx.db, {
        acceptedPlace: place?.association,
        taskId,
        proposalId: proposed.proposalId,
        expectedVersion: proposed.version,
        expectedModifiedAt: rawTask.modifiedAt,
        imageReview: params.imageReview,
        actorId: ctx.userId,
        accept: params.action === 'accept',
        reason: params.reviewReason?.trim() || 'Creation contribution reviewed',
        guard: sql`(${place?.guard ?? sql`1`}) AND EXISTS(SELECT 1 FROM layer l JOIN project p ON p.id=l.projectId JOIN organisation o ON o.id=p.organisationId
          WHERE l.id=${proposed.scope.layerId} AND l.projectId=${probe.projectId} AND l.organisationId=${probe.organisationId}
          AND p.organisationId=${probe.organisationId} AND o.hubId IS ${probe.resourceHubId})`,
      })
      if (!persisted) throw error(409, 'STALE_TASK_REVIEW')
      if (persisted.featureId)
        scheduleFeatureMtr(ctx.event.locals.platform, persisted.featureId)
    } else if (rawTask.type === 'newFeature') {
      if (!rawTask.featureId) throw error(400, 'TASK_FEATURE_REQUIRED')
      if (params.action !== 'reject' && params.action !== 'accept') {
        throw error(400, 'INVALID_TASK_ACTION')
      }

      const featureProbe = await probeFeatureForUpdate(ctx.db, rawTask.featureId as Id)
      if (!featureProbe) throw error(404, 'FEATURE_NOT_FOUND')
      // Acceptance retains private content; the editor owns explicit publication.

      const persisted = await commitTaskFeatureReview(ctx.db, {
        imageReview: params.imageReview,
        task: rawTask,
        feature: featureProbe,
        resourceHubId: probe.resourceHubId,
        action: params.action,
        reviewerId: ctx.userId,
        reason: params.reviewReason,
      })
      if (!persisted) throw error(409, 'STALE_TASK_REVIEW')
    } else if (rawTask.type === 'newPhoto') {
      if (
        params.action !== 'reject' &&
        params.action !== 'acceptAll' &&
        params.action !== 'acceptClassified'
      ) {
        throw error(400, 'INVALID_TASK_ACTION')
      }
      const persisted = await commitTaskImageReview(ctx.db, {
        task: rawTask,
        resourceHubId: probe.resourceHubId,
        action: params.action,
        reviewerId: ctx.userId,
        reason: params.reviewReason,
      })
      if (!persisted) throw error(409, 'STALE_TASK_REVIEW')
    } else if (rawTask.type === 'reportedMissing') {
      if (!rawTask.featureId) throw error(400, 'TASK_FEATURE_REQUIRED')

      if (params.action === 'reject') {
        const persisted = await commitTaskImageReview(ctx.db, {
          task: rawTask,
          resourceHubId: probe.resourceHubId,
          action: 'reject',
          reviewerId: ctx.userId,
          reason: params.reviewReason,
        })
        if (!persisted) throw error(409, 'STALE_TASK_REVIEW')
      } else {
        const featureProbe = await probeFeatureForUpdate(
          ctx.db,
          rawTask.featureId as Id,
        )
        if (!featureProbe) throw error(404, 'FEATURE_NOT_FOUND')

        if (
          params.action !== 'setIntangible' &&
          params.action !== 'setUnpublished' &&
          params.action !== 'setArchived'
        ) {
          throw error(400, 'INVALID_TASK_ACTION')
        }

        const persisted = await commitTaskFeatureReview(ctx.db, {
          task: rawTask,
          feature: featureProbe,
          resourceHubId: probe.resourceHubId,
          action: params.action,
          reviewerId: ctx.userId,
          reason: params.reviewReason,
        })
        if (!persisted) throw error(409, 'STALE_TASK_REVIEW')
      }
    } else {
      throw error(400, 'UNSUPPORTED_TASK_TYPE')
    }

    // Every review branch has committed its resource changes and completion together.
    const updatedTask = await loadTask(
      ctx.db,
      getTaskWithRelations('admin'),
      [eq(taskTable.id, rawTask.id as Id)],
      {
        ...ctx.event.locals.hub,
        isSuperAdmin: Boolean(ctx.user.superAdmin),
      },
    )
    if (!updatedTask) {
      throw error(404, 'TASK_NOT_FOUND')
    }

    return toEntityResponseShape(updatedTask, 'admin')
  },
)

/**
 * Reassigns the layer for a pending new-feature task.
 *
 * @param params Reassignment command params.
 * @param ctx Guarded remote context.
 * @returns Updated task entity.
 */
export const reassignTaskLayer = guardedCommand(
  ReassignTaskLayerSchema,
  async (params, ctx): Promise<EntityResponse<TaskAdminProfile>> => {
    const taskId = params.id as Id
    const probe = await probeTaskQuery(ctx.db, {
      ref: taskId,
    })
    if (!probe) {
      return toEntityResponseShape(null, 'admin')
    }

    const readDecision = authorizeTaskReadForProbe({
      user: ctx.user,
      userRoles: ctx.userRoles,
      isAdminRequest: ctx.isAdminRequest,
      probe,
    })
    if (!readDecision.allowed) {
      throw error(403, toAuthMessage(readDecision.code ?? 'INSUFFICIENT_ROLE'))
    }

    const rawTask = await loadTask(
      ctx.db,
      getTaskWithRelations('admin'),
      [eq(taskTable.id, taskId)],
      {
        ...ctx.event.locals.hub,
        isSuperAdmin: Boolean(ctx.user.superAdmin),
      },
    )
    if (!rawTask) {
      throw error(404, 'TASK_NOT_FOUND')
    }

    // Layer reassignment is restricted to pending tasks, matching the read-only editor.
    if (rawTask.isReviewed) {
      throw error(409, 'TASK_ALREADY_REVIEWED')
    }

    if (rawTask.type !== 'newFeature') {
      throw error(400, 'TASK_LAYER_REASSIGN_UNSUPPORTED')
    }

    const reassignDecision = authorizeTaskReassignForProbe({
      user: ctx.user,
      userRoles: ctx.userRoles,
      isAdminRequest: ctx.isAdminRequest,
      probe: {
        id: rawTask.id,
        organisationId: rawTask.organisationId,
        projectId: rawTask.projectId,
        resourceHubId: ctx.event.locals.hub.id ?? null,
      },
    })
    if (!reassignDecision.allowed) {
      throw error(403, toAuthMessage(reassignDecision.code ?? 'INSUFFICIENT_ROLE'))
    }

    if (!rawTask.featureId) {
      throw error(400, 'TASK_FEATURE_REQUIRED')
    }

    const targetLayer = await probeLayerForUpdate(ctx.db, params.layerId as Id)
    if (!targetLayer) {
      throw error(404, 'LAYER_NOT_FOUND')
    }

    if (targetLayer.projectId !== rawTask.projectId) {
      throw error(400, 'TASK_LAYER_PROJECT_MISMATCH')
    }

    if (await hasFeatureTaskTransfer(ctx.db, rawTask.id))
      throw error(409, 'TASK_MOVED_REVIEW_DESTINATION')

    const featureProbe = await probeFeatureForUpdate(ctx.db, rawTask.featureId as Id)
    if (!featureProbe) {
      throw error(404, 'FEATURE_NOT_FOUND')
    }

    const reviewedAssignment = targetLayer.historicalSourceLayerId
      ? await assignInitialTaskHistoricalLayer(ctx.db, {
          taskId: rawTask.id,
          featureId: featureProbe.id,
          layerId: targetLayer.id,
          projectId: rawTask.projectId,
          organisationId: rawTask.organisationId,
          updatedAt: featureProbe.modifiedAt,
          actorId: ctx.userId,
        })
      : null
    const persisted =
      reviewedAssignment ??
      (await updateFeatureByIdWithConcurrency(ctx.db, {
        id: featureProbe.id as Id,
        updatedAt: featureProbe.modifiedAt,
        data: {
          layerId: targetLayer.id as Id,
          // Historical membership requires its status in the same write as the destination.
          ...(targetLayer.historicalSourceLayerId ? { isIntangible: true } : {}),
        },
      }))
    if (!persisted) {
      throw error(409, 'STALE_FEATURE_WRITE')
    }

    const updatedTask = await loadTask(
      ctx.db,
      getTaskWithRelations('admin'),
      [eq(taskTable.id, rawTask.id as Id)],
      {
        ...ctx.event.locals.hub,
        isSuperAdmin: Boolean(ctx.user.superAdmin),
      },
    )
    if (!updatedTask) {
      throw error(404, 'TASK_NOT_FOUND')
    }

    return toEntityResponseShape(updatedTask, 'admin')
  },
)
