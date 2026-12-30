/** Extract a public DNS hostname for display and third-party favicon lookup.
 * @param value User-entered link. @returns Hostname only, never credentials, paths or ports.
 */
export function socialHost(value: string): string {
  const url = URL.parse(value)
  if (
    !url ||
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password
  )
    return ''
  const host = url.hostname.replace(/^www\./, '')
  return /^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(host) &&
    !/\.(?:localhost|local|internal|lan|home|test|invalid|example|arpa)$/.test(host)
    ? host
    : ''
}

/** Rename only the edited account, using the same host and suffix convention as publisher imports.
 * @param rows Existing ordered entries. @param index Edited row. @param value Edited URL.
 * @returns A record retaining every other key, including legacy platform names.
 */
export function updateSocialLink(
  rows: [string, string][],
  index: number,
  value: string,
): Record<string, string> {
  const previous = rows[index]
  const host = socialHost(value)
  const base = host.slice(0, 40) || 'link'
  let key = previous[0]
  if (!key || (host && socialHost(previous[1]) !== host)) {
    key = base
    let suffix = 2
    while (rows.some(([other], i) => i !== index && other === key))
      key = base + ':' + suffix++
  }
  return Object.fromEntries(
    rows.map((entry, i) => (i === index ? [key || 'link', value] : entry)),
  )
}
