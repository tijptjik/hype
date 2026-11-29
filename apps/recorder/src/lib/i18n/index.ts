import { partNumberLabel } from '../../../../../src/lib/indoor/partNumber'
import { simplifiedChinese } from '../../../../../src/lib/addresses/simplifiedChinese'
import { buildingPartTranslation } from '../../../../../src/lib/indoor/buildingPartVocabulary'
// MESSAGES
import { en } from './en'
import { zhHans } from './zhHans'
import { zhHant } from './zhHant'
// PREFERENCES
import { preferences } from '../preferences.svelte'
export type MessageKey = keyof typeof en
const catalogues = { en, 'zh-Hant': zhHant, 'zh-Hans': zhHans }

/** Resolve an interface message with named interpolation.
 * @param key Stable catalogue key. @param values Named content, never executable markup.
 * @returns Localized plain text. @remarks The selected device language determines the catalogue.
 */
export function t(
  key: MessageKey,
  values: Record<string, string | number> = {},
): string {
  return catalogues[preferences.language][key].replace(
    /\{(\w+)\}/g,
    (token, name: string) => String(values[name] ?? token),
  )
}

/** Translate known backend/codec failures and avoid displaying untranslated server prose.
 * @param cause Error or server message. @param fallback Context-specific message key.
 * @returns Localized user-facing failure, preserving field names as data.
 */
export function errorMessage(cause: unknown, fallback: MessageKey): string {
  const raw =
    typeof cause === 'string'
      ? cause
      : ((cause as { body?: { message?: string }; message?: string } | null)?.body
          ?.message ?? (cause as Error | null)?.message)
  const message = typeof raw === 'string' ? raw : undefined
  const key = (Object.keys(en) as MessageKey[]).find(key => en[key] === message)
  if (key) return t(key)
  for (const [prefix, key] of [
    ['Invalid value for ', 'invalid_field'],
    ['Value outside limits for ', 'outside_field_limits'],
  ] as const) {
    if (message?.startsWith(prefix))
      return t(key, { field: message.slice(prefix.length) })
  }
  return t(fallback)
}

/** Localize a retained room or amenity label at display time.
 * @param english Saved or source label. @param traditional Optional retained Chinese label.
 * @returns A readable label in the selected interface language.
 */
export function partLabel(english: string, traditional = ''): string {
  if (preferences.language === 'en') return partNumberLabel(english)
  const pair = buildingPartTranslation(english)
  if (preferences.language === 'zh-Hant')
    return partNumberLabel(traditional || pair?.[0] || english)
  return traditional && traditional !== pair?.[0]
    ? simplifiedChinese(traditional)
    : partNumberLabel(pair?.[1] || english)
}
