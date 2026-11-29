/** Standardize a street-number flat reference while retaining its number and suffix.
 * @param label Part description or flat reference. @returns Label without the leading number abbreviation.
 */
export function partNumberLabel(label: string): string {
  return label.replace(/^No\.\s*(?=\d+[A-Za-z]?\b)/i, '')
}
