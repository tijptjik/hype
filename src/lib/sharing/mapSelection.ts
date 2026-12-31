// NAVIGATION
import { appendMapPrisms } from '#lib/navigation/adminMapLink.js'
// TYPES
import type { Prisms } from '#lib/types.js'

/**
 * Share only the selected hierarchy on the current hub, excluding unrelated URL state.
 * @param origin Current public hub origin.
 * @param selection Ordered visible selections, including the layer controlling the basemap.
 * @returns Absolute map link, or null because a transfer without layers activates defaults.
 */
export function mapSelectionLink(origin: string, selection: Prisms): string | null {
  if (!selection.layer.length) return null
  const url = new URL('/', origin)
  appendMapPrisms(url.searchParams, selection)
  return url.href
}

/**
 * Uses the native share sheet on mobile and copies on desktop or unsupported devices.
 * @param url Canonical public map URL.
 * @param mobile Whether this is the compact map layout.
 * @param device Browser capabilities, injectable for permission tests.
 * @returns The completed action. Cancellation deliberately leaves the clipboard alone.
 */
export async function shareMapSelection(
  url: string,
  mobile: boolean,
  device: Pick<Navigator, 'share' | 'clipboard' | 'canShare'>,
): Promise<'copied' | 'shared' | 'cancelled' | 'manual'> {
  if (mobile && typeof device.share === 'function') {
    try {
      if (!device.canShare || device.canShare({ url })) {
        await device.share({ url })
        return 'shared'
      }
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') return 'cancelled'
    }
  }
  try {
    await device.clipboard.writeText(url)
    return 'copied'
  } catch {
    return 'manual'
  }
}
