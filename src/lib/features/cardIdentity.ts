// DOMAIN
import { resolveCardStyle } from './cardStyle.js'
// TYPES
import type { Feature } from '#lib/db/zod/schema/feature.types.js'
import type { ResourceViewCtx } from '#lib/context/resourceView.svelte.js'

/**
 * Identify Flexible cards without an accepted place kind. Migrated placeholder
 * Locations copy Feature names and do not identify a separate venue.
 * @param feature Displayed Feature with accepted Location facts.
 * @param context Surface providing the same hierarchy as the card renderer.
 * @returns Whether to show only the Feature's own identity.
 * @remarks Locally created establishments can be unresolved and still have a real kind.
 */
export function usesStandaloneCardIdentity(
  feature: Feature,
  context: ResourceViewCtx,
): boolean {
  if (feature.locationKind && feature.locationKind !== 'unknown') return false
  const { project, layer } = context.getHierarchySync(feature)
  return resolveCardStyle(project?.cardStyleCode, layer?.cardStyleCode) === 'flexible'
}

/**
 * Read an existing English title on a standalone Flexible card.
 * @param feature Feature containing the legacy localized title.
 * @param locale Reader's preferred content language.
 * @returns The stored English label, or null to keep normal translation resolution.
 * @remarks Never substitute a Location name for authored Feature content.
 */
export function legacyCardTitle(feature: Feature, locale: string): string | null {
  if (locale !== 'en') return null
  const row = feature.i18n?.en
  return row?.titleGen && !row.isAutomaticOnly ? row.title?.trim() || null : null
}
