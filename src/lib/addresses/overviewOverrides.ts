// ADDRESS
import {
  EDITABLE_ADDRESS_FIELDS,
  type EditableAddressField,
} from './addressExpressions'
import {
  ADDRESS_LOCALES,
  emptyFeatureAddress,
  type FeatureAddress,
} from './featureAddress'
import { addressComponentValue } from './presentation'
// TYPES
import type { FeatureLocationOverrides, LocationAddress } from '#lib/locations/model.js'
import type { LocaleKey } from '#lib/types.js'

export type AddressOverrideFields = Record<string, EditableAddressField[]>

/** Identify displayed components corrected by an accepted Feature link.
 * @param overrides Validated choices on the accepted link.
 * @param source Pinned Location address before applying those choices.
 * @param effective Resolved address after freshness rules and canonical adoption.
 * @returns Field names by language, never the underlying source values.
 */
export function acceptedAddressOverrides(
  overrides: FeatureLocationOverrides,
  source: LocationAddress,
  effective: LocationAddress | undefined,
): AddressOverrideFields {
  const fields: AddressOverrideFields = {}
  // Canonical placement corrections are sparse and apply only to their pinned base.
  if (
    overrides.address &&
    overrides.address.baseAddressRevisionId === effective?.canonical?.revisionId
  ) {
    for (const [tag, values] of Object.entries(overrides.address.fields)) {
      fields[tag.toLowerCase()] = EDITABLE_ADDRESS_FIELDS.filter(
        field => values[field] != null,
      )
    }
  }
  // An atomic position override can move just the marker or retain inherited components.
  if (
    overrides.location?.mode !== 'override' ||
    overrides.location.scope === 'geometry' ||
    !effective ||
    effective === source
  )
    return fields
  const before = { ...emptyFeatureAddress(), source }
  const after = { ...emptyFeatureAddress(), source: effective }
  for (const key of Object.keys(ADDRESS_LOCALES) as LocaleKey[]) {
    const tag = ADDRESS_LOCALES[key]
    const changed = EDITABLE_ADDRESS_FIELDS.filter(field => {
      if (field === 'formattedAddress')
        return (
          Boolean(effective.displayOverrides?.[tag]) &&
          effective.displayOverrides?.[tag] !== source.displayOverrides?.[tag]
        )
      const value = addressComponentValue(after, key, field)
      return value && value !== addressComponentValue(before, key, field)
    })
    if (changed.length) fields[tag] = [...new Set([...(fields[tag] ?? []), ...changed])]
  }
  return fields
}

/** Check only rows retained by the overview's language and duplicate filters.
 * @param linked Accepted correction keys, absent for an unlinked Feature.
 * @param address Displayed Feature address including local component edits.
 * @param field Visible label.
 * @param rows Visible language rows for that label.
 * @returns Whether at least one displayed value was overridden.
 */
export function showsAddressOverride(
  linked: AddressOverrideFields | undefined,
  address: FeatureAddress,
  field: EditableAddressField,
  rows: { tag: string }[],
): boolean {
  if (!linked) return false
  const unit = address.unitDetails
  if (field === 'floorExpression' && unit?.floorRef != null) return true
  if (field === 'unitExpression' && unit?.unitRef != null) return true
  if (field === 'unitPortion' && unit?.unitPortion != null) return true
  return rows.some(({ tag }) => {
    const locale = tag.toLowerCase()
    return address.overrides[locale]?.[field] != null || linked[locale]?.includes(field)
  })
}
