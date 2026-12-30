// I18N
import { contentStorageTag } from '../i18n/contentRecords'
// PEOPLE
import { creditName } from './honorific'
import { overriddenLocales, translations, type Profile, type Appearance } from './model'

/** Show all stored profile languages with the current UI language first.
 * @param locale Current UI locale
 * @param stored Available name, title and biography languages
 * @returns Unique storage keys, independent of the editor's language toggle.
 */
export function profileLocales(locale: string, stored: string[]): string[] {
  return [...new Set([locale, ...stored].map(contentStorageTag))]
}

/** Resolve expanded rows only for visible languages. The primary credit already appears in the disclosure.
 * @param person Shared profile. @param patch Feature overrides. @param locales Visible storage tags in order.
 * @param primary Language already represented by the profile heading or disclosure.
 * @returns Localized credits followed by biographies, with field-specific tooltip values.
 */
export function appearanceRows(
  person: Profile,
  patch: Appearance,
  locales: string[],
  primary = locales[0],
) {
  const name = translations(person, patch, 'name')
  const title = translations(person, patch, 'title')
  const bio = translations(person, patch, 'bio')
  const changedName = new Set(overriddenLocales(person, patch, 'name'))
  const changedTitle = new Set(overriddenLocales(person, patch, 'title'))
  const changedBio = new Set(overriddenLocales(person, patch, 'bio'))
  return (['name', 'bio'] as const).flatMap(field =>
    locales.flatMap(locale => {
      const identity = field === 'name'
      if (identity && locale === primary) return []
      // A translated title without a translated name must not repeat the English credit.
      const value = identity
        ? name[locale]
          ? creditName({ name, title }, locale)
          : ''
        : (bio[locale]?.trim() ?? '')
      const changed = identity
        ? changedName.has(locale) || changedTitle.has(locale)
        : changedBio.has(locale)
      const original = identity
        ? person.name[locale]
          ? creditName(person, locale)
          : ''
        : person.bio[locale]
      if (!value && (!changed || (identity && !changedName.has(locale)))) return []
      return [
        { field, locale, secondary: locale !== primary, value, changed, original },
      ]
    }),
  )
}
