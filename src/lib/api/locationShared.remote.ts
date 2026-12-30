// FRAMEWORK
import { error } from '@sveltejs/kit'
import { z } from 'zod'
import { sql } from 'drizzle-orm'
// API / AUTHORIZATION
import {
  requireLocationOrganisationManager,
  sharedLocationEditRights,
} from './services/locationOwnership'
import { guardedCommand, guardedQuery } from './server/guarded'
import { probeFeatureForUpdate } from '#lib/db/services/feature.js'
import { buildFeatureCommandScopeGuard } from '#lib/db/services/featureCommandScope.js'
// DOMAIN / SERVICES
import { canManageSharedLocationIdentity } from '#lib/api/services/authz/location.js'
import { prepareBuildingStreets } from '#lib/db/services/buildingStreetAddresses.js'
import { BuildingStreetsEditSchema } from '#lib/locations/buildingStreetAddresses.js'
import { isCanonicalLocationDraft } from '#lib/locations/canonicalDraft.js'
import { probeLocationIdentityScope } from '#lib/db/services/locationIdentityReview.js'
import { updateCanonicalLocationDraft } from '#lib/db/services/locationCanonicalDraft.js'
import {
  SharedCorrectionPatchSchema,
  resolveSharedCorrections,
  omittedSourceContacts,
} from '#lib/locations/sharedCorrection.js'
import { readLocationFacts } from '#lib/locations/factsSnapshot.js'
import {
  prepareSharedLocationCorrection,
  readSharedLocationCorrection,
} from '#lib/db/services/locationShared.js'
import { retainCommunityEditOverrides } from '#lib/locations/communityEdit.js'
import {
  readOrganisationLocation,
  prepareOrganisationLocationWrite,
} from '#lib/db/services/organisationLocation.js'
import { prepareStaffLocationPropagation } from '#lib/db/services/locationStaffPropagation.js'
import {
  executeRevisionBatch,
  prepareRevisionCheck,
} from '#lib/db/services/revisionBatch.js'
// TYPES
import type { GuardedBaseContext } from './guarded.types'

const identity = z.object({
  featureId: z.string().min(1),
  meta: z.object({ isAdminRequest: z.boolean().optional() }).optional(),
})

/** Resolve shared contact authority from persisted Feature ancestry, never supplied Organisation IDs.
 * @param ctx Authenticated context. @param featureId Feature establishing resource scope.
 * @returns Current shared subject, source evidence, and write fence.
 */
async function scope(ctx: GuardedBaseContext, featureId: string) {
  const feature = await probeFeatureForUpdate(ctx.db, featureId)
  if (!feature) error(404, 'FEATURE_NOT_FOUND')
  const { canEdit } = await sharedLocationEditRights(ctx, feature.projectId)
  if (!canEdit && !ctx.user.superAdmin) error(403, 'INSUFFICIENT_ROLE')
  const guard = buildFeatureCommandScopeGuard(ctx.db, featureId, feature)
  const subject = await ctx.db.get<{
    locationId: string
    revisionId: string
    facts: string
    rawSource: string
    associationVersion: string
  }>(sql`
    SELECT l.id locationId,r.id revisionId,r.facts,r.rawSource,fl.version associationVersion FROM featureLocation fl
    JOIN location l ON l.id=fl.locationId JOIN locationRevisionContent r ON r.locationId=l.id
    WHERE fl.featureId=${featureId} AND l.state IN ('linked','unresolved') AND (${guard})
    ORDER BY r.version DESC LIMIT 1`)
  if (!subject) error(404, 'SHARED_LOCATION_NOT_FOUND')
  return {
    ...subject,
    feature,
    canEdit,
    guard: sql`(${guard}) AND EXISTS(SELECT 1 FROM featureLocation WHERE featureId=${featureId} AND locationId=${subject.locationId} AND version=${subject.associationVersion})`,
  }
}

/** Read original source, effective Hype facts and attributed correction history.
 * @param input Feature scope. @returns Three-layer editor evidence; Organisation values remain separately scoped.
 */
export const getSharedLocationCorrection = guardedQuery(
  identity,
  async (input, ctx) => {
    const command = await scope(ctx, input.featureId)
    const head = await readSharedLocationCorrection(ctx.db, command.locationId)
    const upstream = readLocationFacts(command.facts)
    const corrections = head ? JSON.parse(head.corrections) : {}
    const history = await ctx.db.all<{
      id: string
      actorId: string
      createdAt: string
      corrections: string
      sourceRevisionId: string
      provenance: string
    }>(sql`
    SELECT id,actorId,createdAt,corrections,sourceRevisionId,provenance FROM locationSharedRevision
    WHERE locationId=${command.locationId} ORDER BY rowid DESC LIMIT 50`)
    return {
      locationId: command.locationId,
      sourceRevisionId: command.revisionId,
      revision: head?.id ?? null,
      superAdmin: Boolean(ctx.user.superAdmin),
      upstream,
      ...resolveSharedCorrections(
        upstream,
        corrections,
        true,
        omittedSourceContacts(command.rawSource),
      ),
      corrections,
      history,
    }
  },
)

/** Save authorized shared corrections and the originating Feature's adoption atomically.
 * @param input Exact displayed source/head pins and field choices. @returns Accepted shared revision.
 * @remarks Authorised community editors may curate identity and address fields; consumer policies govern adoption.
 */
export const saveSharedLocationCorrection = guardedCommand(
  identity.extend({
    sourceRevisionId: z.string().min(1),
    expectedRevision: z.string().nullable(),
    patch: SharedCorrectionPatchSchema,
  }),
  async (input, ctx) => {
    const command = await scope(ctx, input.featureId)
    if (input.sourceRevisionId !== command.revisionId)
      error(409, 'SHARED_LOCATION_CHANGED')
    const shared = await prepareSharedLocationCorrection(ctx.db, {
      ...input,
      locationId: command.locationId,
      actorId: ctx.user.id,
      guard: command.guard,
      rights: { canEdit: command.canEdit, superAdmin: Boolean(ctx.user.superAdmin) },
      provenance: {
        kind: 'staff-correction',
        featureId: input.featureId,
        authorOrganisationId: command.feature.organisationId,
      },
    })
    // A community contribution also retains an Organisation field override in the same transaction.
    await requireLocationOrganisationManager(ctx, command.feature.organisationId)
    const current = await readOrganisationLocation(
      ctx.db,
      command.feature.organisationId,
      command.locationId,
    )
    const overrides = retainCommunityEditOverrides(
      current?.overrides ?? {},
      shared.facts,
      shared.fields,
    )
    const organisation = await prepareOrganisationLocationWrite(ctx.db, {
      organisationId: command.feature.organisationId,
      locationId: command.locationId,
      actorId: ctx.user.id,
      overrides,
      guard: command.guard,
      provenance: {
        kind: 'community-contribution',
        featureId: input.featureId,
        sharedRevisionId: shared.id,
        fields: shared.fields,
      },
    })
    const propagation = await prepareStaffLocationPropagation(ctx.db, {
      locationId: command.locationId,
      sourceRevisionId: input.sourceRevisionId,
      sharedRevisionId: shared.id,
      actorId: ctx.user.id,
      facts: shared.facts,
      fields: shared.fields,
      authorOrganisation: {
        featureId: input.featureId,
        id: command.feature.organisationId,
        revision: organisation.revision,
        overrides,
      },
    })
    const saved = await executeRevisionBatch(
      ctx.db,
      sql`(${shared.guard}) AND (${propagation.guard})`,
      [
        ...shared.queries,
        ...organisation.queries,
        prepareRevisionCheck(ctx.db, organisation.guard),
        ...propagation.statements,
      ],
    )
    if (!saved) error(409, 'SHARED_LOCATION_CHANGED')
    return { revisionId: shared.id }
  },
)

/** Save directory edits as mutable draft facts or attributed published-record corrections.
 * @param input Location identity and displayed source/shared pins with explicit field choices.
 * @returns Draft content token, or a shared revision propagated with attributed Feature history.
 * @remarks Canonical drafts require SuperAdmin access and never persist the prepared correction history.
 */
export const saveSharedLocationDirectoryCorrection = guardedCommand(
  z.strictObject({
    locationId: z.string().min(1),
    organisationId: z.string().min(1).optional(),
    sourceRevisionId: z.string().min(1),
    expectedRevision: z.string().nullable(),
    expectedDraftVersion: z.string().min(1).optional(),
    patch: SharedCorrectionPatchSchema.optional(),
    buildingStreets: BuildingStreetsEditSchema.optional(),
  }),
  async (input, ctx) => {
    if (ctx.user.isAnonymous) error(403, 'ACCOUNT_REQUIRED')
    const identity = await probeLocationIdentityScope(ctx.db, input.locationId)
    const draft = identity && isCanonicalLocationDraft(identity)
    if (draft && !ctx.user.superAdmin) error(403, 'SUPER_ADMIN_REQUIRED')
    if (draft && !input.expectedDraftVersion) error(409, 'DRAFT_VERSION_REQUIRED')
    if (!input.organisationId && !ctx.user.superAdmin)
      error(403, 'ORGANISATION_CONTEXT_REQUIRED')
    if (input.organisationId && (!ctx.user.superAdmin || input.buildingStreets))
      await requireLocationOrganisationManager(ctx, input.organisationId)
    // Profile address relationships use the same authoring scope as Address choices.
    if (
      input.buildingStreets &&
      !input.organisationId &&
      !canManageSharedLocationIdentity({ ...ctx.user, userRoles: ctx.userRoles })
    )
      error(403, 'INSUFFICIENT_ROLE')
    const streets = input.buildingStreets
      ? await prepareBuildingStreets(
          ctx.db,
          input.locationId,
          input.organisationId ?? null,
          input.buildingStreets,
          ctx.user.id,
        )
      : []
    if (!input.patch) {
      if (!streets.length) error(400, 'Choose a field to change')
      // A streets-only save still checks the displayed community identity and source revision.
      const guard = sql`EXISTS(SELECT 1 FROM location WHERE id=${input.locationId} AND state IN ('linked','unresolved'))
        AND (SELECT id FROM locationSharedHead WHERE locationId=${input.locationId}) IS ${input.expectedRevision}
        AND (SELECT id FROM locationRevisionContent WHERE locationId=${input.locationId} ORDER BY version DESC LIMIT 1)=${input.sourceRevisionId}
        AND (${!draft ? 1 : 0} OR (SELECT contentHash FROM locationRevisionContent WHERE id=${input.sourceRevisionId})=${input.expectedDraftVersion ?? null})`
      if (!(await executeRevisionBatch(ctx.db, guard, streets)))
        error(409, 'SHARED_LOCATION_CHANGED')
      return { revisionId: input.sourceRevisionId }
    }
    const shared = await prepareSharedLocationCorrection(ctx.db, {
      ...input,
      patch: input.patch,
      draftWorkingCopy: Boolean(draft),
      actorId: ctx.user.id,
      rights: { canEdit: true, superAdmin: Boolean(ctx.user.superAdmin) },
      guard: sql`EXISTS(SELECT 1 FROM location WHERE id=${input.locationId} AND state IN ('linked','unresolved'))`,
      provenance: { kind: 'location-editor' },
    })
    if (draft) {
      // Validate normal field choices, but persist only the mutable working facts.
      const version = await updateCanonicalLocationDraft(ctx.db, {
        locationId: input.locationId,
        sourceRevisionId: input.sourceRevisionId,
        expectedDraftVersion: input.expectedDraftVersion!,
        facts: shared.facts,
        statements: streets,
      })
      if (!version) error(409, 'SHARED_LOCATION_CHANGED')
      return { revisionId: input.sourceRevisionId, draftVersion: version }
    }
    const propagation = await prepareStaffLocationPropagation(ctx.db, {
      locationId: input.locationId,
      sourceRevisionId: input.sourceRevisionId,
      sharedRevisionId: shared.id,
      actorId: ctx.user.id,
      facts: shared.facts,
      fields: shared.fields,
    })
    if (
      !(await executeRevisionBatch(
        ctx.db,
        sql`(${shared.guard}) AND (${propagation.guard})`,
        [...streets, ...shared.queries, ...propagation.statements],
      ))
    )
      error(409, 'SHARED_LOCATION_CHANGED')
    return { revisionId: shared.id }
  },
)
