// I18N
import { contentStorageTag } from '#lib/i18n/contentRecords.js'
// PEOPLE
import { creditName } from '#lib/people/honorific.js'
import { appearance, profile, resolveAppearance } from '#lib/people/model.js'

export type ReadingCredit = {
  name: string
  bio: string
  portrait: string
  role: string
}
export type ReadingSlot = { start: number; end: number }

/** Resolve a public appearance without leaking private fields or unapproved image IDs.
 * @param row Stored person and appearance with a revision-specific publication grant.
 * @param locale Preferred display language.
 * @returns A display credit or null when hidden or incomplete.
 */
export function readingCredit(
  row: { role: string; person: string | null; overrides: string; approved: number },
  locale: string,
): ReadingCredit | null {
  const patch = appearance.safeParse(JSON.parse(row.overrides))
  if (!patch.success || !patch.data.published) return null
  const source = profile.safeParse(row.person ? JSON.parse(row.person) : null)
  if (!source.success) return null
  const credit = resolveAppearance(source.data, patch.data)
  if (!credit) return null
  const name = creditName(credit, locale)
  const bio = (credit.bio[contentStorageTag(locale)] ?? credit.bio.en ?? '').trim()
  const portrait = row.approved ? credit.portrait : ''
  if (!name || (row.role === 'translator' && (!portrait || !bio))) return null
  return { role: row.role, name, bio, portrait }
}

/** Identify a common reading length without rounding or assuming a default.
 * @param slots Published sessions in epoch seconds.
 * @returns Whole minutes, or null for missing, invalid or inconsistent durations.
 */
export function readingMinutes(slots: ReadingSlot[]): number | null {
  const first = slots[0]
  if (!first) return null
  const seconds = first.end - first.start
  return seconds > 0 &&
    Number.isInteger(seconds / 60) &&
    slots.every(({ start, end }) => end - start === seconds)
    ? seconds / 60
    : null
}

/** Format real, distinct event starts in programme order.
 * @param slots Public instants in epoch seconds.
 * @param locale UI locale for date headings.
 * @returns Hong Kong dates with ordered start times.
 */
export function readingDays(
  slots: ReadingSlot[],
  locale: string,
): Map<string, Set<string>> {
  const timeZone = 'Asia/Hong_Kong'
  const day = new Intl.DateTimeFormat(locale, { timeZone, dateStyle: 'long' })
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  const days = new Map<string, Set<string>>()
  for (const { start } of [...slots].sort((a, b) => a.start - b.start)) {
    const date = day.format(start * 1000)
    if (!days.has(date)) days.set(date, new Set())
    days.get(date)?.add(clock.format(start * 1000))
  }
  return days
}

/** Accept only editorial HTTPS destinations on the intended book service.
 * @param url Stored field value.
 * @param site Vendor host.
 * @returns Valid destination or undefined.
 */
export function readingLink(
  url: string | undefined,
  site: 'bookazine.com.hk' | 'hardcover.app',
): string | undefined {
  if (!url || !URL.canParse(url)) return
  const parsed = new URL(url)
  if (
    parsed.protocol === 'https:' &&
    !parsed.username &&
    !parsed.password &&
    [site, 'www.' + site].includes(parsed.host)
  )
    return parsed.href
}

/** Retry a failed resized portrait once through the same authorized revision endpoint.
 * @param image Portrait element that failed to load.
 * @returns Nothing. A failed original is never retried.
 */
export function retryReadingPortrait(image: HTMLImageElement): void {
  const url = new URL(image.src)
  if (
    url.origin !== window.location.origin ||
    !url.pathname.startsWith('/api/images/revisions/') ||
    !url.searchParams.has('t')
  )
    return
  image.src = url.pathname
}
