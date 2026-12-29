/** Read a public Facebook profile title, without credentials, user-provided origins or login redirects.
 * @param account Single account segment. @param request HTTP transport for the fixed provider.
 * @returns A short plain-text title or null when unavailable.
 */
export async function facebookTitle(
  account: string,
  request: (url: string, options: RequestInit) => Promise<Response> = fetch,
): Promise<string | null> {
  if (!/^[a-z0-9][a-z0-9._-]{0,99}$/i.test(account)) return null
  try {
    const response = await request('https://www.facebook.com/' + account, {
      redirect: 'manual',
      credentials: 'omit',
      signal: AbortSignal.timeout(3500),
      headers: { Accept: 'text/html' },
    })
    if (
      !response.ok ||
      !response.headers.get('content-type')?.startsWith('text/html') ||
      !response.body
    ) {
      await response.body?.cancel()
      return null
    }
    // Limit work even when the remote server omits Content-Length.
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let html = ''
    try {
      for (let bytes = 0; bytes < 131072; ) {
        const { done, value } = await reader.read()
        if (done) break
        html += decoder.decode(value.subarray(0, 131072 - bytes), { stream: true })
        bytes += value.length
        if (/<\/head>/i.test(html)) break
      }
    } finally {
      await reader.cancel()
    }
    const og = html
      .match(/<meta\s+[^>]*property=["']og:title["'][^>]*>/i)?.[0]
      .match(/\bcontent=(["'])(.*?)\1/i)?.[2]
    const title = (og ?? html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? '')
      .replace(/&amp;/gi, '&')
      .replace(/&#(?:39|x27);/gi, "'")
      .replace(/&quot;/gi, '"')
      .replace(/\s+[|–-]\s+Facebook\s*$/i, '')
      .replace(/\s+/g, ' ')
      .trim()
    return !title ||
      title.length > 160 ||
      /^(facebook|log in|sign up|you.re temporarily blocked|this content isn.t available|error)\b/i.test(
        title,
      )
      ? null
      : title
  } catch {
    return null
  }
}
