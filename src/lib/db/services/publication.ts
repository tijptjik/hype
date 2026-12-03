// IMAGE INTENTS
import { DEFAULT_IMAGE_INTENTS } from '#lib/images/intents.js'
// DRIZZLE
import { eq, sql, type SQL, type SQLWrapper } from 'drizzle-orm'
// DB
import { revisionChangeSet } from '#lib/db/schema/featureRevision.js'
import {
  acceptedFeatureRevision,
  lifecycleFeature,
  lifecycleWriteScope,
} from '#lib/db/schema/featureLifecycle.target.js'
import { featureImage } from '#lib/db/schema/image.js'
import { feature, layer, project } from '#lib/db/schema/index.js'
// SERVICES
import {
  featureRevisionRecordState,
  hasFeatureLifecycleStorage,
} from './featureLifecycle'
// TYPES
import type { BatchItem } from 'drizzle-orm/batch'
import type { Database, Id } from '#lib/types.js'

// ═══════════════════════
// TABLE OF CONTENTS
// ═══════════════════════
// 1. DESCENDANT PUBLICATION STATE
// 2. PROJECT IMAGE POLICIES
// 3. DESCENDANT PUBLICATION WRITES
// ---

/**
 * Resolves descendant publication exactly as the parent publication command does.
 * @param row Persisted effective and saved local publication columns.
 * @param publishChildren Whether the user explicitly includes all draft descendants.
 * @returns A SQL boolean expression shared by publication writes and preview reads.
 * @remarks Archive state is independent and must still be enforced by preview queries.
 */
export function descendantPublicationState(
  row: { isPublished: SQLWrapper; localIsPublished: SQLWrapper },
  publishChildren = false,
): SQL<boolean> {
  return publishChildren
    ? sql<boolean>`1`
    : sql<boolean>`coalesce(${row.localIsPublished}, ${row.isPublished})`
}

/**
 * Applies project image policies to published, active features in one scope.
 * @param db Database receiving the publication command.
 * @param scope Feature or ancestor scope; identifiers are bound SQL parameters.
 * @param publisherId Actor responsible for publishing the image assignments.
 * @returns Resolves after classification and publication complete atomically.
 * @remarks Existing Featured choices are preserved. Unclassified images require an explicit classification choice.
 */
export async function publishScopedFeatureImages(
  db: Database,
  scope: { kind: 'feature' | 'layer' | 'project' | 'organisation'; id: Id },
  publisherId: Id | null = null,
): Promise<void> {
  await db.batch(await buildScopedFeatureImagePublication(db, scope, publisherId))
}

/**
 * Prepares image-policy writes for inclusion in the caller's publication transaction.
 * @param db Database receiving the publication command.
 * @param scope Authorized feature or ancestor scope.
 * @param publisherId Publishing actor.
 * @returns Intent-driven publication statements, without executing them.
 */
export async function buildScopedFeatureImagePublication(
  db: Database,
  scope: { kind: 'feature' | 'layer' | 'project' | 'organisation'; id: Id },
  publisherId: Id | null = null,
): Promise<[BatchItem<'sqlite'>]> {
  const column = {
    feature: 'id',
    layer: 'layerId',
    project: 'projectId',
    organisation: 'organisationId',
  }[scope.kind]
  const storage = await db.get<{ n: number }>(
    sql`SELECT count(*) n FROM sqlite_master WHERE name='featureRevisionHead' AND type='table'`,
  )
  const legacy = (await hasFeatureLifecycleStorage(db))
    ? sql`0`
    : storage?.n
      ? sql`NOT EXISTS (SELECT 1 FROM featureRevisionHead h WHERE h.featureId=f.id)`
      : sql`1`
  const eligible = sql`SELECT f.id FROM feature f
    JOIN project p ON p.id = f.projectId
    WHERE f.${sql.raw(column)} = ${scope.id}
      AND f.isPublished = 1 AND f.isArchived = 0 AND (${legacy})`

  const policyStorage = await db.get<{ n: number }>(
    sql`SELECT count(*) n FROM sqlite_master WHERE name='hubImageIntentPolicy' AND type='table'`,
  )
  const definitions = policyStorage?.n
    ? sql`COALESCE(
    (SELECT ip.intents FROM projectImageIntentPolicy ip WHERE ip.projectId=p.id),
    (SELECT hp.intents FROM hubImageIntentPolicy hp JOIN hub h ON h.id=hp.hubId
      WHERE h.id=COALESCE((SELECT o.hubId FROM organisation o WHERE o.id=p.organisationId),(SELECT id FROM hub WHERE code='core'))),
    ${JSON.stringify(DEFAULT_IMAGE_INTENTS)})`
    : sql`${JSON.stringify(DEFAULT_IMAGE_INTENTS)}`
  // Intent is authoritative; unclassified images require the explicit follow-up choice.
  const publish = db
    .update(featureImage)
    .set({
      isPublished: true,
      localIsPublished: true,
      publishedAt: sql`COALESCE(publishedAt,${new Date().toISOString()})`,
      publisherId: sql`COALESCE(publisherId,${publisherId})`,
    })
    .where(sql`featureId IN (${eligible}
      AND EXISTS(SELECT 1 FROM json_each(${definitions}) definition
        WHERE json_extract(definition.value,'$.id')=featureImage.intent AND json_extract(definition.value,'$.isPublished')=1))
      AND intent<>'undefined' AND isPublished=0
      AND imageId IN (SELECT id FROM image WHERE isArchived=0)
      AND NOT EXISTS(SELECT 1 FROM taskImage ti JOIN task t ON t.id=ti.taskId
        WHERE ti.imageId=featureImage.imageId AND t.featureId=featureImage.featureId AND t.isReviewed=0)`)
  return [publish]
}

/**
 * Prepares descendant state and image-policy writes in their required execution order.
 * @param db Database receiving the publication command.
 * @param scope Authorized ancestor scope.
 * @param params Publication state and explicit draft-inclusion choice.
 * @returns Statements to append to the parent's atomic D1 batch.
 * @remarks Existing local publish snapshots are preserved while an ancestor remains unpublished.
 */
export async function buildDescendantPublication(
  db: Database,
  scope: { kind: 'organisation' | 'project' | 'layer'; id: Id },
  params: {
    state: boolean
    publishChildren?: boolean
    publisherId?: Id | null
  },
): Promise<[BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]> {
  const accepted = await featurePublicationEligibility(db)
  const tables =
    scope.kind === 'organisation'
      ? ([project, layer, feature] as const)
      : scope.kind === 'project'
        ? ([layer, feature] as const)
        : ([feature] as const)
  const lifecycle = await hasFeatureLifecycleStorage(db)
  const statements = tables.flatMap<BatchItem<'sqlite'>>(table => {
    const scopeColumn =
      scope.kind === 'organisation'
        ? table.organisationId
        : scope.kind === 'project'
          ? (table as typeof layer | typeof feature).projectId
          : (table as typeof feature).layerId
    // Explicit bulk publication includes drafts; ordinary restoration keeps local state.
    const saved = params.state
      ? sql`NULL`
      : sql`coalesce(${table.localIsPublished}, ${table.isPublished})`
    const restored = descendantPublicationState(table, params.publishChildren)
    const effective = !params.state
      ? sql`0`
      : table === feature
        ? sql`(${restored}) AND (${accepted})`
        : restored
    const update = db
      .update(table)
      .set({
        ...(params.state && params.publishChildren
          ? {
              publishedAt: new Date().toISOString(),
              publisherId: params.publisherId,
            }
          : {}),
        localIsPublished: params.state ? null : saved,
        isPublished: effective,
      })
      .where(eq(scopeColumn, scope.id))
    if (table !== feature || !lifecycle) return [update]

    // Capture only enrolled descendants whose saved or effective publication state changes.
    const token = crypto.randomUUID()
    const changed = sql`SELECT id FROM feature WHERE ${scopeColumn} = ${scope.id} AND currentRevisionId IS NOT NULL
      AND (isPublished IS NOT (${effective}) OR localIsPublished IS NOT (${saved}))`
    const scoped = sql`SELECT featureId FROM featureRevisionWriteScope WHERE token=${token}`
    const nextRevision = sql`${token} || ':' || ${lifecycleFeature.id}`
    return [
      db
        .insert(lifecycleWriteScope)
        .select(sql`SELECT id, ${token} FROM feature WHERE id IN (${changed})`),
      update,
      // Append state-only revisions from the current heads inside the same guarded transaction.
      db
        .insert(revisionChangeSet)
        .select(sql`SELECT ${token}, ${params.publisherId ?? null}, 'user', ${`${scope.kind} publication`}, ${new Date().toISOString()}
          WHERE EXISTS (${scoped})`),
      db
        .insert(acceptedFeatureRevision)
        .select(sql`SELECT ${nextRevision}, feature.id, r.id, ${token}, r.content,
          ${featureRevisionRecordState(sql`r.featureId`)}, NULL, NULL, feature.revisionVersion+1
          FROM feature JOIN featureRevision r ON r.id=feature.currentRevisionId WHERE feature.id IN (${scoped})`),
      db
        .update(lifecycleFeature)
        .set({
          currentRevisionId: nextRevision,
          revisionVersion: sql`revisionVersion+1`,
        })
        .where(sql`${lifecycleFeature.id} IN (${scoped})`),
      db.delete(lifecycleWriteScope).where(eq(lifecycleWriteScope.token, token)),
    ]
  })
  // Image eligibility observes the newly updated descendants within the same transaction.
  return [
    statements[0],
    ...statements.slice(1),
    ...(params.state
      ? await buildScopedFeatureImagePublication(db, scope, params.publisherId)
      : []),
  ]
}

/**
 * Constrains hierarchy publication and its previews to an explicitly accepted Feature head.
 * @param db Request database, including pre-migration legacy databases.
 * @returns Predicate for the feature table; never selects or promotes a pending proposal.
 * @remarks Parent visibility changes retain the accepted content in the resulting state revision.
 * Unpublished or retired enrolled identities require their own explicit revision publication.
 */
export async function featurePublicationEligibility(db: Database): Promise<SQL> {
  if (await hasFeatureLifecycleStorage(db))
    return sql`EXISTS(SELECT 1 FROM feature f JOIN featureRevision r ON r.id=f.currentRevisionId AND r.featureId=f.id
    WHERE f.id=${feature.id} AND f.isArchived=0 AND COALESCE(json_extract(r.recordState,'$.localIsPublished'),json_extract(r.recordState,'$.isPublished'))=1
      AND NOT EXISTS(SELECT 1 FROM featureIdentityOperationMember i WHERE i.featureId=f.id AND i.role='input'
        AND NOT EXISTS(SELECT 1 FROM featureIdentityOperationMember o WHERE o.operationId=i.operationId AND o.role='output' AND o.featureId=f.id)))`
  const storage = await db.get<{ n: number }>(
    sql`SELECT count(*) n FROM sqlite_master WHERE name='featureRevisionHead' AND type='table'`,
  )
  return storage?.n
    ? sql`(NOT EXISTS (SELECT 1 FROM featureRevisionHead h WHERE h.featureId=${feature.id})
    OR EXISTS (SELECT 1 FROM featureRevisionHead h WHERE h.featureId=${feature.id} AND h.state='active' AND h.publishedRevisionId IS NOT NULL))`
    : sql`1`
}
