// DRIZZLE
import { sql, type SQL } from 'drizzle-orm'
// DOMAIN
import { FeatureRevisionContentSchema } from '#lib/revisions/featureContent.js'
import { featureRevisionNameOverride } from '#lib/revisions/featureNaming.js'
// SERVICES
import { renderAcceptedTitles } from './featureDisplayTemplate'
import { prepareFeatureEdit } from './featureLifecycle'
import { prepareRevisionCheck } from './revisionBatch'
import { saveDisplayTemplate } from './displayTemplate'
import { isDisplayTemplateAvailable } from './displayTemplateScope'
// TYPES
import type { Database } from '#lib/types.js'
import type { DisplayTemplateDefinition } from '#lib/templates/registry.js'
import type { BatchItem } from 'drizzle-orm/batch'

// TABLE OF CONTENTS
// 1. Accepted assignment preview
// 2. Atomic adoption

type Request = {
  organisationId: string
  projectId?: string | null
  featureId?: string | null
  layerId?: string | null
  id: string
  expectedVersion: number
  definition: DisplayTemplateDefinition
}
type Consumer = {
  id: string
  revision: string
  version: number
  projectId: string
  content: string
  titles: string
}

/** Inspect explicit assignments only, never inferred policies or unrelated Location records.
 * @param db Request database. @param input Authorized scope and proposed version.
 * @returns A bounded public preview plus private preparation inputs and a transaction fence.
 */
async function inspect(db: Database, input: Request) {
  if (input.definition.target !== 'feature') throw new Error('INVALID_TEMPLATE_TARGET')
  const project = input.projectId ?? null
  const feature = input.featureId ?? null
  const layer = input.layerId ?? null
  // The accepted assignment is authoritative. Do not infer usage from a layer default.
  const query = sql`SELECT f.id,f.currentRevisionId revision,f.revisionVersion version,f.projectId,r.content,
    (SELECT json_group_object(locale,title) FROM featureI18n WHERE featureId=f.id) titles
    FROM feature f JOIN featureRevision r ON r.id=f.currentRevisionId AND r.featureId=f.id
    JOIN displayTemplate t ON t.id=${input.id} AND t.organisationId=f.organisationId
    WHERE f.organisationId=${input.organisationId} AND (${project} IS NULL OR f.projectId=${project})
      AND (${layer} IS NULL OR f.layerId=${layer})
      AND (${feature} IS NULL OR f.id=${feature})
      AND json_extract(r.content,'$.profile.nameTemplate.rule.registry.id')=t.id
      AND NOT EXISTS(SELECT 1 FROM featureIdentityOperationMember i WHERE i.featureId=f.id AND i.role='input'
        AND NOT EXISTS(SELECT 1 FROM featureIdentityOperationMember o WHERE o.operationId=i.operationId AND o.role='output' AND o.featureId=f.id))
    ORDER BY f.id`
  const source = await db.get<{ version: number }>(
    sql`SELECT version FROM displayTemplate WHERE id=${input.id} AND organisationId=${input.organisationId}`,
  )
  if (source && source.version !== input.expectedVersion)
    throw new Error('TEMPLATE_VERSION_CHANGED')
  const rows = await db.all<Consumer>(query)
  const changes: {
    row: Consumer
    names: { locale: string; before: string; after: string }[]
  }[] = []
  for (const row of rows) {
    const content = FeatureRevisionContentSchema.parse(JSON.parse(row.content))
    // An explicit replacement, even an empty one, must stay independent.
    if (
      Object.keys(content.translations).every(
        locale => featureRevisionNameOverride(content, locale) !== null,
      )
    )
      continue
    if (
      !(await isDisplayTemplateAvailable(db, input.definition, {
        organisationId: input.organisationId,
        projectId: row.projectId,
      }))
    )
      continue
    const titles = await renderAcceptedTitles(
      db,
      { content, projectId: row.projectId },
      input.definition,
    )
    const before: Record<string, string> = JSON.parse(row.titles)
    const names = Object.entries(titles).flatMap(([locale, after]) =>
      featureRevisionNameOverride(content, locale) === null && after !== before[locale]
        ? [{ locale, before: before[locale] ?? '', after }]
        : [],
    )
    if (names.length) changes.push({ row, names })
  }
  // Bind confirmation to the exact draft, selected scope, accepted heads and rendered changes.
  const heads = rows.map(row => [row.id, row.revision, row.version, row.projectId])
  const signature = JSON.stringify([
    input.organisationId,
    project,
    layer,
    feature,
    input.id,
    input.expectedVersion,
    input.definition,
    heads,
    changes.map(c => c.names),
  ])
  const bytes = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(signature),
  )
  const token = Array.from(new Uint8Array(bytes), b =>
    b.toString(16).padStart(2, '0'),
  ).join('')
  const preview = {
    token,
    count: changes.length,
    examples: changes.slice(0, 3).map(c => c.names[0]),
  }
  // Recheck the complete ordered set within the write transaction, including new assignments.
  const guard = sql`(SELECT json_group_array(json_array(id,revision,version,projectId)) FROM (${query}))=${JSON.stringify(heads)}`
  return { preview, changes, guard }
}

/** Preview changed titles without returning raw feature content.
 * @param db Request database. @param input Authorized scope and draft. @returns Count, examples and review token.
 */
export async function previewTemplateAdoption(db: Database, input: Request) {
  return (await inspect(db, input)).preview
}

/** Publish a reviewed definition and advance only the inspected, changed Feature assignments.
 * @param db Request database. @param input Authorized actor, draft, scope and review token.
 * @returns New version and affected count, or null for a stale confirmation.
 * @remarks Every revision, output and template write shares one rollback boundary.
 */
export async function publishReviewedTemplate(
  db: Database,
  input: Request & { token: string; actorId: string; guard: SQL },
) {
  const { preview, changes, guard } = await inspect(db, input)
  if (preview.token !== input.token || !changes.length) return null
  const adoption: BatchItem<'sqlite'>[] = [prepareRevisionCheck(db, guard)]
  for (const { row } of changes) {
    const prepared = await prepareFeatureEdit(db, {
      featureId: row.id,
      expectedRevisionId: row.revision,
      expectedVersion: row.version,
      actorId: input.actorId,
      reason: 'Regenerate reviewed template titles',
      revisionBoundary: true,
      guard: sql`EXISTS(SELECT 1 FROM feature WHERE id=${row.id} AND organisationId=${input.organisationId} AND projectId=${row.projectId})`,
      pendingTemplate: input.definition,
      derive: content => {
        const registry = content.profile.nameTemplate?.rule.registry
        if (!registry || registry.id !== input.id)
          throw new Error('TEMPLATE_ASSIGNMENT_CHANGED')
        registry.version = input.expectedVersion + 1
        return content
      },
      validate: () => [],
    })
    if (!prepared) return null
    adoption.push(prepareRevisionCheck(db, prepared.guard), ...prepared.statements)
  }
  const saved = await saveDisplayTemplate(db, {
    ...input,
    context: { projectId: input.projectId },
    adoption,
  })
  return saved && { ...saved, count: preview.count }
}
