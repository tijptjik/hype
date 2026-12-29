// LOCAL DEVELOPMENT
// Vite only loads this module for loopback development pages. No file-serving route.
const files = import.meta.glob<string>(
  ['/scripts/eln/data/2027/images/*/*.webp', '/scripts/eln/data/covers/*.jpg'],
  { query: '?inline', import: 'default' },
)
type ImageSource = { path: string; sha256: string }
type Source = {
  featureId: string
  book: { title: string }
  speaker: { name: string | null }
  images: { bookCover: ImageSource; speakerPhoto: ImageSource | null }
}
const manifests = import.meta.glob<{ records: Source[] }>(
  '/scripts/eln/data/2027/manifest.json',
  { import: 'default' },
)

/** Accept only the exact inline image referenced by the local inventory.
 * @param source Inventory entry
 * @returns Checked bytes as a data URI, never a filesystem URL
 */
async function inline(source: ImageSource): Promise<string | undefined> {
  const url = await files['/scripts/eln/data/' + source.path]?.()
  if (!url?.match(/^data:image\/(webp|jpeg);base64,/)) return
  const bytes = Uint8Array.from(atob(url.split(',')[1]), c => c.charCodeAt(0))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  const hash = Array.from(new Uint8Array(digest), n =>
    n.toString(16).padStart(2, '0'),
  ).join('')
  return hash === source.sha256 ? url : undefined
}

/** Match supplied material to the visible book and performer, never to row order.
 * @param stop Already filtered listing
 * @returns Nothing after attaching available local images
 */
export async function localMedia(stop: {
  id: string
  title: string
  reader?: string
  cover?: string
  portrait?: string
  originalTitle?: string
  originalReader?: string
  blockPreviewPhoto?: boolean
}): Promise<void> {
  // Locally uploaded revisions belong to the development bucket.
  if (!stop.id.startsWith('elnBook'))
    stop.cover = stop.cover?.replace('https://hype.hk/api/images/', '/api/images/')
  stop.portrait = stop.portrait?.replace('https://hype.hk/api/images/', '/api/images/')
  const inventory = await manifests['/scripts/eln/data/2027/manifest.json']?.()
  const source = inventory?.records.find(
    r => r.featureId === stop.id && r.book.title === (stop.originalTitle ?? stop.title),
  )
  if (source) {
    stop.cover ??= await inline({
      ...source.images.bookCover,
      path: '2027/' + source.images.bookCover.path,
    })
    const photo = source.images.speakerPhoto
    if (
      !stop.blockPreviewPhoto &&
      !stop.portrait &&
      photo &&
      stop.reader &&
      source.speaker.name === (stop.originalReader ?? stop.reader)
    )
      stop.portrait = await inline({ ...photo, path: '2027/' + photo.path })
    return
  }
  const { books } = await import('../../../../scripts/eln/data/backfill.json')
  const book = books.find(
    b =>
      b.id === stop.id &&
      b.title === (stop.originalTitle ?? stop.title) &&
      b.edition < 2027,
  )
  if (!book) return
  const { default: covers } = await import('../../../../scripts/eln/data/covers.json')
  const cover = covers.find(c => c.key === book.coverKey)
  if (cover)
    stop.cover ??= await inline({
      path: 'covers/' + book.coverKey + '.jpg',
      sha256: cover.sha256,
    })
}
