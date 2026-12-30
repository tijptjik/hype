// PHONE NUMBERS
import { normalizePhoneNumber } from '#lib/utils/phone-property.js'

/** Use one canonical comparison for reset actions and visible correction indicators.
 * @param text Displayed contact. @param phone Whether this is a telephone number.
 * @returns Comparable contact without changing storage or display formatting.
 */
export function contactKey(text: string, phone: boolean): string {
  return phone ? (normalizePhoneNumber(text) ?? text.trim()) : text.trim()
}

/** Reserve unchanged rows first, then pair unmatched replacements in source order.
 * @param current Visible values. @param supplied Provider or shared baseline. @param phone Compare phone spelling by E.164.
 * @returns At most one supplied original per row. New rows have no original.
 */
export function contactSources(
  current: string[],
  supplied: string[],
  phone = false,
): (string | undefined)[] {
  const remaining = supplied.map(text => ({ text, key: contactKey(text, phone) }))
  const matches = current.map(text => {
    const key = contactKey(text, phone)
    const index = remaining.findIndex(row => row.key === key)
    return index < 0 ? undefined : remaining.splice(index, 1)[0].text
  })
  return matches.map(
    (match, i) => match ?? (current[i]?.trim() ? remaining.shift()?.text : undefined),
  )
}
