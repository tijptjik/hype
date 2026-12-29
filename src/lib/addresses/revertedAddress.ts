// ADDRESS
import { ADDRESS_LOCALES, type FeatureAddress } from './featureAddress.js'
import { parseAddressExpression } from './addressExpressions.js'
import { addressComponentValue } from './presentation.js'
import { equalLocationValue } from '#lib/locations/baseline.js'

/** Remove redundant text overrides produced by typing a displayed value back.
 * @param draft Address after the edit.
 * @param saved Address displayed when editing began.
 * @returns The draft with the original source and override representation for reverted fields.
 */
export function restoreAddressText(
  draft: FeatureAddress,
  saved: FeatureAddress,
): FeatureAddress {
  if (!equalLocationValue(draft.source, saved.source)) return draft
  const overrides = { ...draft.overrides }
  for (const locale of Object.keys(
    ADDRESS_LOCALES,
  ) as (keyof typeof ADDRESS_LOCALES)[]) {
    const tag = ADDRESS_LOCALES[locale]
    const row = { ...overrides[tag] }
    const original = saved.overrides[tag]
    for (const field of [
      'buildingNumberExpression',
      'formattedAddress',
      'premisesName',
      'streetName',
      'buildingName',
      'unitPortion',
    ] as const) {
      if (!Object.hasOwn(row, field)) continue
      const parsed = parseAddressExpression(
        field,
        addressComponentValue(saved, locale, field),
      )
      const keys = Object.keys(parsed) as (keyof typeof parsed)[]
      if (!keys.every(key => row[key] === parsed[key])) continue
      // The street number parser writes the expression and its component fields together.
      for (const key of keys) {
        if (original && Object.hasOwn(original, key))
          Object.assign(row, { [key]: original[key] })
        else delete row[key]
      }
    }
    if (original || Object.keys(row).length) overrides[tag] = row
    else delete overrides[tag]
  }
  const result = { ...draft, overrides }
  if (draft.accessHints) {
    const hints = { ...draft.accessHints }
    for (const tag of Object.keys(hints))
      if (!hints[tag] && !Object.hasOwn(saved.accessHints ?? {}, tag)) delete hints[tag]
    if (Object.keys(hints).length || saved.accessHints) result.accessHints = hints
    else delete result.accessHints
  }
  return result
}
