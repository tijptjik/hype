/** Match all query words against normalized text, accepting a single typo in longer words.
 * @param query Search input. @param fields Title, address and description.
 * @returns Whether every query token has a substring or fuzzy word match.
 */
export function fuzzyRecordMatch(
  query: string,
  fields: (string | null | undefined)[],
): boolean {
  const normalize = (text: string): string =>
    text.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase()
  const text = normalize(fields.filter(Boolean).join(' '))
  const words = text.split(/[^\p{L}\p{N}]+/u)
  return normalize(query)
    .trim()
    .split(/\s+/)
    .every(
      token =>
        !token ||
        text.includes(token) ||
        (token.length >= 4 && words.some(word => oneEdit(token, word))),
    )
}
/** @param a Query word. @param b Candidate word. @returns Whether at most one insertion, deletion, substitution or adjacent transposition separates the words. */
function oneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0,
    j = 0,
    edits = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++
      j++
      continue
    }
    if (++edits > 1) return false
    if (a.length === b.length && a[i] === b[j + 1] && a[i + 1] === b[j]) {
      i += 2
      j += 2
    } else if (a.length > b.length) i++
    else if (b.length > a.length) j++
    else {
      i++
      j++
    }
  }
  return edits + Number(i < a.length || j < b.length) <= 1
}
