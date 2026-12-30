// ADDRESS
import {
  EDITABLE_ADDRESS_FIELDS,
  resetAddressComponent,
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
  // A structured type can be overridden even when both rendered references are blank.
  const local = effective.authored?.unit ?? effective.canonical?.content.unit
  const shared = source.authored?.unit ?? source.canonical?.content.unit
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
      if (
        field === 'unitExpression' &&
        (local?.unitType !== shared?.unitType || local?.unitRef !== shared?.unitRef)
      )
        return true
      if (
        field === 'floorExpression' &&
        (local?.floorType !== shared?.floorType || local?.floorRef !== shared?.floorRef)
      )
        return true
      if (field === 'unitPortion' && local?.unitPortion !== shared?.unitPortion)
        return true
      const value = addressComponentValue(after, key, field)
      return value !== addressComponentValue(before, key, field)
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
    if (linked[locale]?.includes(field)) return true
    // Explicit edits retain ownership even when the linked text catches up.
    return address.overrides[locale]?.[field] != null
  })
}

/** Compare visible editor values against a reset, including script-specific source values.
 * @param address Current editor envelope.
 * @param reset Same envelope with the component reset.
 * @param locale Editor language.
 * @param field Component under review.
 * @returns Whether reset would change the displayed value.
 */
export function componentDiffers(
  address: FeatureAddress,
  reset: FeatureAddress,
  locale: LocaleKey,
  field: EditableAddressField,
): boolean {
  return (
    addressComponentValue(address, locale, field) !==
    addressComponentValue(reset, locale, field)
  )
}

/** Drop copied street names only when both the retained source and new accepted street agree.
 * @param address Reviewed Feature address.
 * @param inherited Effective linked address.
 * @returns A fresh envelope preserving genuine edits, explicit clears and unrelated components.
 */
export function pruneInheritedStreets(
  address: FeatureAddress,
  inherited: LocationAddress,
): FeatureAddress {
  const base = { ...emptyFeatureAddress(), source: inherited }
  const reset = resetAddressComponent(address, 'streetName')
  const overrides = { ...address.overrides }
  for (const key of Object.keys(ADDRESS_LOCALES) as LocaleKey[]) {
    const tag = ADDRESS_LOCALES[key]
    const fields = overrides[tag]
    if (
      !fields?.streetName ||
      componentDiffers(address, reset, key, 'streetName') ||
      componentDiffers(address, base, key, 'streetName')
    )
      continue
    const { streetName: _street, ...remaining } = fields
    if (Object.keys(remaining).length) overrides[tag] = remaining
    else delete overrides[tag]
  }
  return { ...address, overrides }
}
