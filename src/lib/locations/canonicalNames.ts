import { canonicalContentTag } from '#lib/i18n/contentRecords.js'
/** Unify historical storage aliases before comparing accepted names and overrides.
 * @param values A single layer of locale choices.
 * @returns Canonical identities, preferring explicit canonical keys within a layer.
 */
export function canonicalLocationNames<T>(
  values: Record<string, T>,
): Record<string, T> {
  const result: Record<string, T> = {}
  for (const [key, value] of Object.entries(values)) {
    const tag = canonicalContentTag(key)
    if (key === tag || !Object.hasOwn(result, tag)) result[tag] = value
  }
  return result
}

/** Order populated names by the user's actual language without promoting a fallback.
 * @param names Stored or effective translations.
 * @param locale Active UI language.
 * @returns Stable list with only the matching language marked current.
 */
export function locationNameRows(
  names: Record<string, string>,
  locale: string,
): Array<{ locale: string; name: string; current: boolean }> {
  const current = canonicalContentTag(locale)
  return Object.entries(canonicalLocationNames(names))
    .filter(([, name]) => name.trim())
    .map(([locale, name]) => ({ locale, name, current: locale === current }))
    .sort((a, b) => Number(b.current) - Number(a.current))
}
