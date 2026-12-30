// SCHEMA
import { featureDisplayTemplateOutput as output } from '../schema/displayTemplate'
// DRIZZLE
import { eq, sql } from 'drizzle-orm'
// DOMAIN
import { DisplayTemplateDefinitionSchema } from '#lib/templates/registry.js'
import { featureTemplateTitles } from '#lib/templates/featureValues.js'
import {
  resolveFeatureLocation,
  type EffectiveLocationFacts,
} from '#lib/locations/resolve.js'
// SERVICES
import { readLocationResetSources } from './locationReset'
import { prepareRevisionCheck } from './revisionBatch'
import {
  displayTemplateDependencyGuard,
  isDisplayTemplateAvailable,
} from './displayTemplateScope'
// TYPES
import type { Database } from '#lib/types.js'
import type { BatchItem } from 'drizzle-orm/batch'
import type { FeatureRevisionContent } from '#lib/revisions/featureContent.js'
import type { FeatureLocationOverrides } from '#lib/locations/model.js'

/** Prepare generated titles in the same transaction as an accepted Feature revision.
 * @param db Request database. @param input Feature identity and accepted before/after content.
 * @returns Atomic output replacement statements, or no work for legacy naming.
 * @remarks Reads only immutable accepted Location revisions. Registry versions are immutable;
 * owner ancestry is fenced before storing private template output on a Feature.
 */
export async function prepareFeatureDisplayTemplate(
  db: Database,
  input: {
    featureId: string
    previous: FeatureRevisionContent
    content: FeatureRevisionContent
    preparedSharedCorrections?: readonly import('./locationShared').PreparedSharedCorrection[]
    acceptedLocation?: EffectiveLocationFacts
    pendingTemplate?: import('#lib/templates/registry.js').DisplayTemplateDefinition
    creationScope?: { organisationId: string; projectId: string }
  },
): Promise<BatchItem<'sqlite'>[]> {
  const reference = input.content.profile.nameTemplate?.rule.registry
  if (!reference && !input.previous.profile.nameTemplate?.rule.registry) return []
  if (!reference)
    return [db.delete(output).where(eq(output.featureId, input.featureId))]
  // A pending version is inserted earlier in the same guarded batch.
  const row =
    input.pendingTemplate && input.creationScope
      ? { ...input.creationScope, definition: JSON.stringify(input.pendingTemplate) }
      : await db.get<{
          definition: string
          projectId: string
          organisationId: string
        }>(
          input.creationScope
            ? sql`SELECT r.definition,p.id projectId,p.organisationId FROM project p
      JOIN displayTemplate t ON t.id=${reference.id}
      JOIN displayTemplateRevision r ON r.templateId=t.id AND r.version=${reference.version}
      WHERE p.id=${input.creationScope.projectId} AND p.organisationId=${input.creationScope.organisationId}
        AND (t.organisationId IS NULL OR t.organisationId=p.organisationId)`
            : sql`SELECT r.definition,f.projectId,f.organisationId FROM feature f
      JOIN displayTemplate t ON t.id=${reference.id}
      JOIN displayTemplateRevision r ON r.templateId=t.id AND r.version=${reference.version}
      WHERE f.id=${input.featureId} AND (t.organisationId IS NULL OR t.organisationId=f.organisationId)`,
        )
  if (!row) throw new Error('TEMPLATE_UNAVAILABLE_FOR_FEATURE')
  const definition = DisplayTemplateDefinitionSchema.parse(JSON.parse(row.definition))
  if (
    definition.target !== 'feature' ||
    !(await isDisplayTemplateAvailable(db, definition, row))
  )
    throw new Error('TEMPLATE_PROPERTIES_UNAVAILABLE')
  const titles = await renderAcceptedTitles(
    db,
    { ...input, projectId: row.projectId },
    definition,
  )
  // Scope and output writes are enclosed by the caller's accepted-revision concurrency fence.
  return [
    ...(input.pendingTemplate
      ? [
          prepareRevisionCheck(
            db,
            sql`EXISTS(SELECT 1 FROM displayTemplateRevision r JOIN displayTemplate t ON t.id=r.templateId
      WHERE r.templateId=${reference.id} AND r.version=${reference.version} AND t.organisationId=${row.organisationId} AND r.definition=${row.definition})`,
          ),
        ]
      : []),
    prepareRevisionCheck(db, displayTemplateDependencyGuard(definition, row)),
    prepareRevisionCheck(
      db,
      sql`EXISTS(SELECT 1 FROM feature WHERE id=${input.featureId} AND organisationId=${row.organisationId} AND projectId=${row.projectId})`,
    ),
    db.delete(output).where(eq(output.featureId, input.featureId)),
    ...Object.entries(titles).map(([locale, title]) =>
      db.insert(output).values({
        featureId: input.featureId,
        locale,
        templateId: reference.id,
        templateVersion: reference.version,
        title,
      }),
    ),
  ]
}

/** Use accepted Location pins and existing custom overrides for preview and publication alike.
 * @param db Request database. @param input Accepted snapshot and project context.
 * @param definition Validated naming expression. @returns Final localized display titles.
 */
export async function renderAcceptedTitles(
  db: Database,
  input: Pick<
    Parameters<typeof prepareFeatureDisplayTemplate>[1],
    'content' | 'acceptedLocation' | 'preparedSharedCorrections'
  > & { projectId: string },
  definition: import('#lib/templates/registry.js').DisplayTemplateDefinition,
): Promise<Record<string, string>> {
  const association = input.content.placement.location
  const sources =
    association && !input.acceptedLocation
      ? await readLocationResetSources(db, {
          ...association,
          projectId: input.projectId,
          preparedSharedCorrections: input.preparedSharedCorrections,
        })
      : undefined
  if (association && !sources && !input.acceptedLocation)
    throw new Error('ACCEPTED_TEMPLATE_LOCATION_UNAVAILABLE')
  const location =
    input.acceptedLocation ??
    (sources && association
      ? resolveFeatureLocation(
          sources.facts,
          sources.locationFacts.location,
          association.acceptedOverrides as FeatureLocationOverrides,
        )
      : undefined)
  return featureTemplateTitles(input.content, definition, location)
}
