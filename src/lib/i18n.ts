// THIRD PARTY
import type { Locale as DateFnsLocale } from 'date-fns'
import { enGB } from 'date-fns/locale/en-GB'
import { zhCN } from 'date-fns/locale/zh-CN'
import { zhHK } from 'date-fns/locale/zh-HK'
import { adaptContentMap, contentFormKey } from '#lib/i18n/contentRecords.js'
// CONTENT RESOLUTION
import { contentLocaleOrder, resolveContentField } from '#lib/i18n/automatic.js'
// PROPERTY VALUES
import { isRangeProperty, rangeText, singleDateText } from '#lib/properties/range.js'
import {
  listItems,
  displayLinkValue,
  type PropertyDisplay,
} from '#lib/properties/value.js'
import { phoneDisplay, readPhoneNumbers } from '#lib/utils/phone-property.js'
// I18N
import { toLocaleKebab } from '#lib/i18n/localeRecords.js'
import * as runtime from '#lib/paraglide/runtime.js'
import * as m from '#lib/paraglide/messages.js'
// TYPES
import type { Locale, LocaleKey } from '#lib/types.js'
import type { DivisionFacet } from '#lib/api/services/featureQuery.types.js'
import type { Resource } from '#lib/types.js'
import type {
  PropertyValueI18nDB,
  WritableI18nRecord,
} from '#lib/db/zod/schema/property.types.js'
import type { UserPreferences } from '#lib/db/zod/schema/user.types.js'
import { supportedLocaleKeys, supportedLocales } from './enums'
import type {
  FeatureProperty,
  FeaturePropertyI18nDB,
} from '#lib/db/zod/schema/feature.types.js'
// PROPERTY SELECTION
import {
  isMultiSelectProperty,
  displayPropertyValueIds,
} from '#lib/properties/selection.js'

export { supportedLocaleKeys }
export {
  normalizeLocaleCode,
  toLocaleKebab,
  normalizeI18nLocaleRecord,
} from '#lib/i18n/localeRecords.js'

// ═══════════════════════
// TABLE OF CONTENTS
// ═══════════════════════
//
// 1. RUNTIME LOCALE ACCESS
//    - getLocale
//    - getLocaleKey
//    - setLocale
//
// 2. LOCALE KEY/CODE CONVERSIONS
//    - getLocaleOrder
//    - toLocaleKey
//    - toLocaleCode
//    - normalizeLocaleCode
//    - toCloudflareLocale
//    - toDateFnsLocale
//    - getProtomapLocale
//    - getDatetimeLocale
//
// 3. FORM I18N RECORD HELPERS
//    - toFormLocaleRecord
//    - ensureLocaleEntryForWrite
//    - normalizeI18nLocaleRecord
//
// 4. LOCALE FALLBACKS
//    - getFallbackLocales
//
// 5. TRANSLATION RESOLUTION
//    - getI18n
//    - getFPI18n
//
// 6. LOCALE LABELS / EXPORTS
//    - m, runtime
//
// 7. TRANSLATION API HELPERS
//    - translateText
//    - translateI18nFields

// ═══════════════════════
// 1. RUNTIME LOCALE ACCESS
// ═══════════════════════

/**
 * Get the current locale with Paraglide. Wrapping for type safety.
 * @returns The current locale.
 */
export function getLocale(): Locale {
  return runtime.getLocale() as Locale
}

/**
 * Get the current locale as organisation-form locale key (`en`, `zhHans`, `zhHant`).
 * @returns The current form locale key.
 */
export function getLocaleKey(): LocaleKey {
  return toLocaleKey(getLocale())
}

/**
 * Set the current locale. Wrapping for type safety.
 * @param locale - The locale to set.
 * @param options - Optional Paraglide locale update behavior.
 */
export function setLocale(
  locale: Locale,
  options?: { reload?: boolean },
): void | Promise<void> {
  return runtime.setLocale(locale, options)
}

// ═══════════════════════
// 2. LOCALE KEY/CODE CONVERSIONS
// ═══════════════════════

/**
 * Get canonical locale order for rendering and fallback checks.
 * @param localeKey - The preferred form locale key.
 * @returns Ordered form locale keys with preferred locale first.
 */
export function getLocaleOrder(localeKey: LocaleKey): LocaleKey[]
export function getLocaleOrder(locale: string, available?: readonly string[]): string[]
export function getLocaleOrder(
  locale: string,
  available: readonly string[] = [],
): string[] {
  return contentLocaleOrder(locale, available).map(contentFormKey)
}

export function toLocaleKey(locale: string): LocaleKey {
  if (locale === 'en' || locale === 'zhHans' || locale === 'zhHant') return locale
  if (locale === 'zh-hans') return 'zhHans'
  if (locale === 'zh-hant') return 'zhHant'
  return 'en'
}

// ═══════════════════════
// 2.1 THIRD-PARTY COMPATIBILITY
// ═══════════════════════

export function toCloudflareLocale(): string {
  const locale = getLocaleKey()
  if (locale === 'zhHans') return 'zh-Hans'
  if (locale === 'zhHant') return 'zh-Hant'
  return 'en-US'
}

/**
 * Convert the current app locale into a date-fns locale object.
 * @returns The matching date-fns locale for the active app locale.
 */
export function toDateFnsLocale(): DateFnsLocale {
  const locale = getLocaleKey()
  if (locale === 'zhHant') return zhHK
  if (locale === 'zhHans') return zhCN
  return enGB
}

export { toProtomapLocale } from './map/styles/protomapLocale'

/**
 * Convert the current app locale into the Intl date formatting locale.
 * @returns The matching Intl date formatting locale tag.
 */
export function getDatetimeLocale(): string {
  const locale = getLocaleKey()

  if (locale === 'zhHans') return 'zh-hans'
  if (locale === 'zhHant') return 'zh-hant'
  return 'en-HK'
}

// ═══════════════════════
// 3. FORM I18N RECORD HELPERS
// ═══════════════════════

/**
 * Normalize any partial organisation-form i18n map to canonical form keys.
 * @param i18n - Form-keyed i18n object.
 * @returns Canonical form-keyed i18n object.
 */
export function toFormLocaleRecord<T>(
  i18n: Record<string, T> | null | undefined,
): Record<string, T> | null | undefined {
  return i18n ? adaptContentMap(i18n, contentFormKey) : i18n
}

/**
 * Ensure a writable form-locale entry exists for the provided locale and return it.
 * @param i18n - Mutable form-keyed i18n record.
 * @param locale - App locale to map into form keys.
 * @returns Existing or newly created locale entry.
 */
export function ensureLocaleEntryForWrite(
  i18n: WritableI18nRecord | null | undefined,
  locale: Locale,
): Record<string, unknown> | null {
  if (!i18n) return null
  const localeKey = toLocaleKey(locale)
  if (!i18n[localeKey]) {
    i18n[localeKey] = {
      locale: toLocaleKebab(localeKey),
    }
  }
  return i18n[localeKey] as Record<string, unknown>
}

// ═══════════════════════
// 4. LOCALE FALLBACKS
// ═══════════════════════

/**
 * Get the fallback locales for a given locale.
 * @param locale - The locale to get the fallback locales for.
 * @returns All supported locales, excluding the given locale.
 */
export function getFallbackLocales(locale: Locale): Locale[] {
  return supportedLocales.filter((nextLocale: Locale) => nextLocale !== locale)
}

/**
 * Resolve the locale search chain from the reading language and fixed content fallbacks.
 * @param userPreferences - User preferences with defaults applied.
 * @returns Ordered locale keys without duplicates.
 */
function getUserLocaleSearchOrder(userPreferences: UserPreferences): string[] {
  return contentLocaleOrder(userPreferences.contentLocale ?? getLocale()).map(
    contentFormKey,
  )
}

const defaultUserPreferences: UserPreferences = {
  fallbackLocales: ['en', 'zh-hant'],
  allowMachineTranslation: false,
  preferFallbackInCurrentLocale: false,
  isTranslateButtonVisible: true,
}

/**
 * Apply safe runtime defaults to user preferences before reading locale fallbacks.
 * @param userPreferences - Partial user preferences from the caller.
 * @returns User preferences with required i18n fields populated.
 */
function resolveUserPreferences(
  userPreferences?: Partial<UserPreferences>,
): UserPreferences {
  return {
    ...defaultUserPreferences,
    ...userPreferences,
    fallbackLocales:
      userPreferences?.fallbackLocales ?? defaultUserPreferences.fallbackLocales,
    allowMachineTranslation:
      userPreferences?.allowMachineTranslation ??
      defaultUserPreferences.allowMachineTranslation,
    preferFallbackInCurrentLocale:
      userPreferences?.preferFallbackInCurrentLocale ??
      defaultUserPreferences.preferFallbackInCurrentLocale,
    isTranslateButtonVisible:
      userPreferences?.isTranslateButtonVisible ??
      defaultUserPreferences.isTranslateButtonVisible,
  }
}

// ═══════════════════════
// 5. TRANSLATION RESOLUTION
// ═══════════════════════

/**
 * Get the translated value of a field from an object using user preferences.
 * @param obj - The object to get the translated value from.
 * @param field - The field to get the translated value from.
 * @param userPreferences - Optional user preferences; missing i18n settings are defaulted.
 * @param fallback - Optional fallback value. An explicit empty string is preserved
 *   so callers can continue their own fallback chain.
 * @returns The translated value of the field.
 */
export function getI18n<T>(
  obj:
    | Resource
    | DivisionFacet
    | { i18n?: Partial<Record<LocaleKey, T>> | null }
    | Record<LocaleKey, T>
    | undefined,
  field: string,
  userPreferences?: Partial<UserPreferences>,
  fallback?: string,
  skipGenFieldCheck?: boolean,
): string {
  const defaultFallback = '-'
  const resolvedFallback = fallback ?? defaultFallback
  if (!obj) return resolvedFallback

  // ASSERT : Text Object provided - else use the (default) fallback.
  let i18nObj: Record<string, T>
  if ('i18n' in obj && obj.i18n) {
    i18nObj = obj.i18n as Record<string, T>
  } else {
    i18nObj = obj as Record<string, T>
  }

  // Resolve each field independently; legacy preference lists cannot reorder canonical fallbacks.
  const preferences = resolveUserPreferences(userPreferences)
  const resolution = resolveContentField(
    i18nObj,
    field,
    preferences.contentLocale ?? getLocale(),
    preferences.allowMachineTranslation,
    skipGenFieldCheck,
  )
  return resolution.kind === 'missing' ? resolvedFallback : resolution.value
}

/**
 * Determine whether a feature property is effectively blank and should not
 * trigger missing-translation warnings.
 * @param obj - The feature property candidate.
 * @returns `true` when the property has no direct value, no selected option, and no i18n payload.
 */
function isEmptyFeatureProperty(obj: Omit<FeatureProperty, 'featureId'>): boolean {
  const hasDirectValue =
    typeof obj.value === 'string' ? obj.value.trim().length > 0 : !!obj.value
  return !hasDirectValue && !obj.valueJson && !obj.propertyValueId && !obj.i18n
}

/**
 * Get the translated value of a feature property using user preferences.
 * @param obj - The feature property to get the translated value from.
 * @param userPreferences - User preferences with defaults applied
 * @returns The translated value of the feature property.
 */
export function getFPI18n(
  obj: Omit<FeatureProperty, 'featureId'>,
  userPreferences: UserPreferences,
): string {
  if (obj.property?.dataType === 'list' && !obj.property.isTranslatable)
    return listItems(obj.value).join('\n')
  if (obj.property?.dataType === 'date')
    return singleDateText(obj.value ?? '') || m.great_crazy_squid_promise()
  if (obj.property && isRangeProperty(obj.property))
    return rangeText(obj.property, obj.valueJson) || m.great_crazy_squid_promise()
  if (obj.property?.dataType === 'link') {
    const display = displayLinkValue(
      obj.property,
      obj.valueJson,
      getUserLocaleSearchOrder(userPreferences),
    )
    return display.kind === 'links'
      ? display.links.map(link => `${link.label} (${link.url})`).join('; ') ||
          m.great_crazy_squid_promise()
      : display.kind === 'unavailable'
        ? display.text
        : display.text
  }
  if (obj.property && isMultiSelectProperty(obj.property)) {
    return (
      displayPropertyValueIds(obj)
        .map(id => {
          const option = obj.property?.values?.find(option => option.id === id)
          return getI18n<PropertyValueI18nDB>(
            option?.i18n as Record<LocaleKey, PropertyValueI18nDB>,
            'value',
            userPreferences,
            option?.value || id,
          )
        })
        .join('; ') || m.great_crazy_squid_promise()
    )
  }
  const field = 'value'
  const fallback = m.great_crazy_squid_promise()

  // Ignore empty property shells created for incomplete feature data.
  if (isEmptyFeatureProperty(obj)) return fallback

  // Phone arrays retain every number in generic property displays.
  if (obj.property?.component === 'PhoneField') {
    const numbers = readPhoneNumbers(obj.value)
    return (
      (numbers === null
        ? obj.value
        : numbers.map(number => phoneDisplay(number).text).join(', ')) || fallback
    )
  }

  // CASE : SPECIFIER Property & UNIVERSAL VALUE
  if (obj.property?.type === 'specifier' && obj.value) {
    return obj.value
  }
  // CASE : SPECIFIER Property & I18N VALUE
  else if (obj.property?.type === 'specifier' && obj.i18n) {
    return getI18n<FeaturePropertyI18nDB>(
      obj.i18n as Record<LocaleKey, FeaturePropertyI18nDB>,
      field,
      userPreferences,
      fallback,
    )
  }
  // CASE : RANGE FIELD Property (stores numeric values directly)
  else if (obj.property?.component === 'RangeField' && obj.value) {
    return obj.value
  }
  // CASE : CLASSIFIER Property
  else if (obj.property?.type === 'classifier' && obj.propertyValueId) {
    // Non-translated classifier options still have a canonical display value.
    const option = obj.property.values?.find(v => v.id === obj.propertyValueId)
    return getI18n<PropertyValueI18nDB>(
      option?.i18n as Record<LocaleKey, PropertyValueI18nDB>,
      field,
      userPreferences,
      option?.value || obj.propertyValue?.value || fallback,
    )
  }
  // CASE : FALLBACK
  console.warn('No translation found for', obj)
  return fallback
}

// ═══════════════════════
// 6. LOCALE LABELS / EXPORTS
// ═══════════════════════

// EXPORT PARAGLIDE
export { m, runtime }

// ═══════════════════════
// 7. TRANSLATION API HELPERS
// ═══════════════════════

/**
 * Lazily loads the translation remote so test and browser-only imports of this
 * module do not eagerly initialize the SvelteKit remote runtime.
 */
async function loadTranslateTextRemote(): Promise<
  typeof import('#lib/api/translation.remote.js').translateText
> {
  const { translateText } = await import('#lib/api/translation.remote.js')
  return translateText
}

export async function translateText(
  sourceLang: Locale | LocaleKey,
  targetLang: Locale | LocaleKey,
  texts: string[],
): Promise<string[]> {
  const translateTextRemote = await loadTranslateTextRemote()
  return translateTextRemote({
    source: toLocaleKey(sourceLang),
    target: toLocaleKey(targetLang),
    texts,
  })
}

type TranslateI18nFieldsParams = {
  source: LocaleKey
  target: LocaleKey
  fields: string[]
  i18n: Partial<Record<LocaleKey, Record<string, string | null | undefined>>>
  onSuccess?: (translated: Record<string, string>) => void
  onFailure?: (error: unknown) => void
}

/**
 * Translate selected i18n fields from one locale to another.
 * @param params - Translation request payload and lifecycle callbacks.
 * @returns A field/value map for translated strings.
 * @remarks Blank source fields are omitted; an entirely blank source makes no request.
 */
export async function translateI18nFields({
  source,
  target,
  fields,
  i18n,
  onSuccess,
  onFailure,
}: TranslateI18nFieldsParams): Promise<Record<string, string>> {
  try {
    // Keep source fields aligned with their translations while skipping empty inputs.
    const sourceFields = fields.filter(field => i18n[source]?.[field]?.trim())
    const sourceTexts = sourceFields.map(field => i18n[source]?.[field] ?? '')
    const translatedTexts = sourceTexts.length
      ? await translateText(source, target, sourceTexts)
      : []

    const translated = sourceFields.reduce<Record<string, string>>(
      (acc, field, index) => {
        acc[field] = translatedTexts[index] ?? ''
        return acc
      },
      {},
    )

    onSuccess?.(translated)
    return translated
  } catch (error) {
    onFailure?.(error)
    throw error
  }
}

/**
 * Build safe presentation data separately from plain-text export.
 * @param obj Hydrated feature property.
 * @param userPreferences User locale fallback preferences.
 * @returns Typed text or validated links.
 */
export function getFeaturePropertyDisplay(
  obj: Omit<FeatureProperty, 'featureId'>,
  userPreferences: UserPreferences,
): PropertyDisplay {
  if (obj.property?.dataType === 'list') {
    const items = listItems(
      obj.property.isTranslatable
        ? getI18n<FeaturePropertyI18nDB>(
            obj.i18n as Record<LocaleKey, FeaturePropertyI18nDB>,
            'value',
            userPreferences,
            '',
          )
        : obj.value,
    )
    return { kind: 'list', items, text: items.join('\n') }
  }
  if (obj.property?.component === 'PhoneField') {
    const text = getFPI18n(obj, userPreferences)
    const numbers =
      readPhoneNumbers(obj.value)?.flatMap(number => {
        const display = phoneDisplay(number)
        return display.href ? [{ text: display.text, href: display.href }] : []
      }) ?? []
    return numbers.length ? { kind: 'phones', text, numbers } : { kind: 'text', text }
  }
  return obj.property?.dataType === 'link'
    ? displayLinkValue(
        obj.property,
        obj.valueJson,
        getUserLocaleSearchOrder(userPreferences),
      )
    : { kind: 'text', text: getFPI18n(obj, userPreferences) }
}
