// TYPES
import type { LocaleKey } from '../../types'

/**
 * Convert a locale key into the Protomaps language tag.
 * @param locale - The locale key to convert.
 * @returns The matching Protomaps language tag.
 */
export function toProtomapLocale(locale: LocaleKey): string {
  if (locale === 'zhHans') return 'zh-Hans'
  if (locale === 'zhHant') return 'zh-Hant'
  return 'en'
}
