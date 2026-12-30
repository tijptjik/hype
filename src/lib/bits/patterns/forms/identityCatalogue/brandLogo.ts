// API
import { uploadIdentityCatalogueLogo } from '#lib/api/identityCatalogue.remote.js'
// TYPES
import type { WikidataBrand } from '#lib/api/services/wikidataBrands.js'
import type { IdentityCatalogueContent } from '#lib/locations/identityCatalogue.js'

/** Handle only image files, leaving ordinary text and URL paste to the focused input.
 * @param event Clipboard event from the active editor.
 * @returns A logo file if the paste was consumed.
 */
export function pastedLogo(event: ClipboardEvent): File | undefined {
  if (event.defaultPrevented) return
  const image = Array.from(event.clipboardData?.files ?? []).find(file =>
    file.type.startsWith('image/'),
  )
  if (image) event.preventDefault()
  return image
}

/** Decode a chosen image and upload a bounded PNG, leaving attachment explicit until Save.
 * @param file Local image selection.
 * @param sourceLogo Reviewed Commons thumbnail and attribution.
 * @param organisationId Authorising organisation.
 * @returns Primary logo fields to merge into the draft.
 */
export async function prepareBrandLogo(
  file: File | undefined,
  sourceLogo: NonNullable<WikidataBrand['logo']> | undefined,
  organisationId?: string,
): Promise<Pick<IdentityCatalogueContent, 'logo' | 'logoAttribution' | 'artwork'>> {
  if (sourceLogo) {
    const response = await fetch(sourceLogo.url, {
      signal: AbortSignal.timeout(15000),
      referrerPolicy: 'no-referrer',
    })
    if (!response.ok) throw new Error('LOGO_UNAVAILABLE')
    file = new File([await response.blob()], 'wikimedia-logo.png')
  }
  if (!file) throw Error('Choose a logo')
  const { logo, sourceWidth, sourceHeight } = await uploadArtworkFile(
    file,
    '#ffffff',
    organisationId,
  )
  return {
    logo,
    logoAttribution: sourceLogo && {
      sourceUrl: sourceLogo.sourceUrl,
      license: sourceLogo.license,
      attribution: sourceLogo.attribution,
    },
    artwork: {
      logo: {
        src: logo,
        background: '#ffffff',
        status: 'approved',
        format: 'png',
        sourceWidth,
        sourceHeight,
        ...(sourceLogo
          ? {
              sourceUrl: sourceLogo.sourceUrl,
              attribution: sourceLogo.attribution,
              license: sourceLogo.license,
            }
          : {}),
      },
    },
  }
}

/** Convert a selected source image to the existing bounded PNG upload contract.
 * @param file Selected file or downloaded source.
 * @param background Solid fill behind transparent pixels.
 * @param organisationId Authorising organisation.
 * @returns Stored image path and original dimensions.
 */
export async function uploadArtworkFile(
  file: File,
  background: string,
  organisationId?: string,
): Promise<{ logo: string; sourceWidth: number; sourceHeight: number }> {
  if (file.size > 8 * 1024 * 1024) throw Error('Logo too large')
  const bitmap = await createImageBitmap(file)
  if (Math.min(bitmap.width, bitmap.height) < 512) {
    bitmap.close()
    throw Error('Use an original image at least 512 pixels wide and tall')
  }
  const sourceWidth = bitmap.width,
    sourceHeight = bitmap.height
  const canvas = document.createElement('canvas'),
    scale = 512 / Math.max(bitmap.width, bitmap.height)
  canvas.width = canvas.height = 512
  const context = canvas.getContext('2d')
  if (!context) throw Error('Image conversion unavailable')
  context.fillStyle = background
  context.fillRect(0, 0, 512, 512)
  context.drawImage(
    bitmap,
    (512 - bitmap.width * scale) / 2,
    (512 - bitmap.height * scale) / 2,
    bitmap.width * scale,
    bitmap.height * scale,
  )
  bitmap.close()
  const result = await uploadIdentityCatalogueLogo({
    data: canvas.toDataURL('image/png').split(',')[1],
    organisationId,
  })
  return { logo: result.logo, sourceWidth, sourceHeight }
}
