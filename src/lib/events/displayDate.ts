// I18N
import { getLocale } from '#lib/i18n.js'

/** Format a project wall date without shifting it into the browser time zone.
 * @param value ISO date, optionally with a local time
 * @returns Localized day, full month and year with the original clock if present
 */
export function eventDate(value: string): string {
  const locale = getLocale()
  const date = new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(value.slice(0, 10) + 'T00:00:00Z'))
  return value.length > 10 ? `${date} ${value.slice(11)}` : date
}
