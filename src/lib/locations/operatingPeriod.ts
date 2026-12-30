// VALIDATION
import { z } from 'zod'
// DOMAIN
import {
  emptyFeatureAddress,
  type FeatureAddress,
} from '#lib/addresses/featureAddress.js'

export const OperatingPeriodEditSchema = z.strictObject({
  expectedRevision: z.string().min(1),
  occupancyRevisionId: z.string().min(1),
})
export type OperatingPeriodEdit = z.infer<typeof OperatingPeriodEditSchema>

/**
 * Keep complete authored labels alongside structured components, including locality and suite spelling.
 * @param canonical Address selected for this period.
 * @returns Non-empty localized display labels.
 */
export function periodLabels(
  canonical: NonNullable<FeatureAddress['canonical']>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(canonical.content.i18n)
      .filter(([, fields]) => fields.formattedAddress.trim())
      .map(([tag, fields]) => [tag, fields.formattedAddress]),
  )
}

/** Build the same period preview and accepted address, retaining Feature-owned directions.
 * @param canonical Selected immutable address. @param previous Previous Feature address.
 * @returns Clean period address without stale street, unit, division or marker overrides.
 */
export function periodAddress(
  canonical: NonNullable<FeatureAddress['canonical']>,
  previous?: FeatureAddress,
): FeatureAddress {
  const base = emptyFeatureAddress()
  return {
    ...base,
    source: { ...base.source, displayOverrides: periodLabels(canonical) },
    canonical,
    ...(previous?.accessHints && { accessHints: previous.accessHints }),
    ...(previous?.locationDisplayMode && {
      locationDisplayMode: previous.locationDisplayMode,
    }),
  }
}
