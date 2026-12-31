import { refreshAutomaticAddress } from './automaticAddress'
// DRIZZLE
import { and, eq, sql } from 'drizzle-orm'
// SCHEMA
import { feature, featureI18n } from '../schema/feature'
// DOMAIN
import { commonLevel } from '#lib/locations/venueLevel.js'
import { setFeatureLevels } from '#lib/addresses/addressExpressions.js'
import { materializeEffectiveLocation } from '#lib/locations/materialize.js'
import { createFeatureSpatialIndex } from '#lib/map/featureSpatial.js'
// SERVICES
import { venueAreas } from './venueArea'
import { prepareFeatureLocationRelations } from './locationRelations'
import { prepareLocationPhoneReset } from './locationReset'
// TYPES
import type { Database } from '#lib/types.js'
import type { FeatureLocationOverrides, LocationFacts } from '#lib/locations/model.js'
import type { BatchItem } from 'drizzle-orm/batch'

/** Materialize an explicitly selected Location plus the Organisation's existing corrections.
 * @param db Request-local database.
 * @param input Authorized Feature, new association token and selected baseline/corrections.
 * @returns Guarded statements and their deterministic content for the association's atomic batch.
 * @remarks Reusing a Location must reuse the Organisation's corrections, including for another Project.
 */
export async function prepareLinkedLocationProjection(
  db: Database,
  input: {
    featureId: string
    locationId?: string
    areaIds?: string[]
    projectId: string
    revision: string
    facts: LocationFacts
    overrides: FeatureLocationOverrides
  },
): Promise<{
  queries: BatchItem<'sqlite'>[]
  projection: ReturnType<typeof materializeEffectiveLocation>
}> {
  const parent = await db
    .select()
    .from(feature)
    .where(and(eq(feature.id, input.featureId), eq(feature.projectId, input.projectId)))
    .get()
  if (!parent) throw new Error('Feature unavailable')
  const translations = await db
    .select()
    .from(featureI18n)
    .where(eq(featureI18n.featureId, input.featureId))
  const projection = materializeEffectiveLocation({
    facts: input.facts,
    locationFacts: input.facts,
    overrides: input.overrides,
    data: { geometry: parent.geometry, addressMeta: parent.addressMeta ?? {} },
    i18n: Object.fromEntries(translations.map(row => [row.locale, row])),
  })
  // A new link materializes the venue baseline. Restore the selected floor before
  // generating Feature labels without changing the venue or its shared corrections.
  const meta = projection.data.addressMeta
  if (input.locationId && input.areaIds?.length && meta?.address) {
    const choices = await venueAreas(db, [input.locationId], parent.organisationId)
    const target =
      input.areaIds.length === 1 ? choices.find(a => a.id === input.areaIds?.[0]) : null
    const override = input.overrides.location
    if (
      target?.partId &&
      target.geometry?.type === 'Point' &&
      (!override ||
        override.mode === 'inherit' ||
        (override.mode === 'override' && override.scope === 'address'))
    ) {
      projection.data.geometry = target.geometry
      meta.address.coordinates = target.geometry.coordinates
    }
    const level = commonLevel(choices, input.areaIds)
    meta.address = setFeatureLevels(meta.address, level ? [level] : [])
  }
  await refreshAutomaticAddress(
    db,
    projection.data,
    projection.i18n,
    input.facts.entity?.kind,
  )
  const guard = sql`EXISTS(SELECT 1 FROM featureLocation WHERE featureId=${input.featureId} AND version=${input.revision})`
  return {
    projection,
    queries: [
      db
        .update(feature)
        .set({
          geometry: projection.data.geometry,
          addressMeta: projection.data.addressMeta,
          spatialIndex: createFeatureSpatialIndex(projection.data.geometry!),
        })
        .where(and(eq(feature.id, input.featureId), guard)),
      ...prepareFeatureLocationRelations(
        db,
        input.featureId,
        input.revision,
        projection.i18n,
      ),
      ...(await prepareLocationPhoneReset(
        db,
        input.featureId,
        input.revision,
        projection.phones ?? [],
      )),
    ],
  }
}
