// SVELTE
import { error } from '@sveltejs/kit'
// DRIZZLE
import { sqliteTable, text } from 'drizzle-orm/sqlite-core'
// SERVICES
import { getOriginalsBucketForStage, toImageStage } from '#lib/images/storage.js'
import { ImageEnv, ImagePresentationMode } from '#lib/enums.js'
import { prepareRevisionChangeSet } from './revisionChangeSet'
import { image } from '../schema/image'
import { imageAssetVersion, imageRevision } from '../schema/imageRevision'
// TYPES
import type { BatchItem } from 'drizzle-orm/batch'
import type { Database } from '#lib/types.js'
import type { Member, PeopleEdit } from '#lib/people/model.js'

const ownership = () => ({
  projectId: text(),
  personId: text(),
  imageRevisionId: text(),
})
const personImage = sqliteTable('personImage', { ...ownership(), source: text() })
const grant = sqliteTable('personImagePublication', {
  ...ownership(),
  changeSetId: text(),
})

/** Check bounded opaque VP8 frames produced by the portrait canvas.
 * @param url WebP data URI. @returns Validated bytes and dimensions.
 */
export function portraitBytes(url: string) {
  const bytes = Uint8Array.from(atob(url.slice('data:image/webp;base64,'.length)), c =>
    c.charCodeAt(0),
  )
  const view = new DataView(bytes.buffer)
  const bad = () => error(400, 'Invalid portrait')
  if (
    bytes.length < 32 ||
    bytes.length > 412500 ||
    view.getUint32(0) !== 0x52494646 ||
    view.getUint32(4, true) !== bytes.length - 8 ||
    view.getUint32(8) !== 0x57454250 ||
    view.getUint32(12) !== 0x56503820 ||
    Math.ceil(view.getUint32(16, true) / 2) * 2 !== bytes.length - 20 ||
    bytes[20] & 1 ||
    bytes[23] !== 157 ||
    bytes[24] !== 1 ||
    bytes[25] !== 42
  )
    bad()
  const width = view.getUint16(26, true),
    height = view.getUint16(28, true)
  if (!width || !height || Math.max(width, height) > 768) bad()
  return { bytes, width, height }
}

/** Stage immutable portrait bytes on Save and commit their references with the feature.
 * @param db Request database. @param platform Stage bindings. @param edits Authorized roles.
 * @param projectId Managed project. @param actorId Editor. @returns Atomic revision statements.
 */
export async function preparePortraits(
  db: Database,
  platform: App.Platform | undefined,
  edits: PeopleEdit[],
  projectId: string,
  actorId: string,
): Promise<BatchItem<'sqlite'>[]> {
  return preparePersonImages(
    db,
    platform,
    edits.flatMap(edit => edit.members),
    projectId,
    actorId,
    'Feature appearance',
  )
}

/** Finalize uploaded bytes and compose image ownership with the parent transaction.
 * @param db Database. @param platform Stage bindings. @param rows Authorized owners and uploads.
 * @param projectId Managed project. @param actorId Editor. @param source Audit context.
 * @returns Image revision, ownership and grant statements in dependency order.
 */
export async function preparePersonImages(
  db: Database,
  platform: App.Platform | undefined,
  rows: Member[],
  projectId: string,
  actorId: string,
  source: 'Shared profile' | 'Feature appearance',
): Promise<BatchItem<'sqlite'>[]> {
  const statements: BatchItem<'sqlite'>[] = []
  for (const { personId, overrides } of rows) {
    if (!overrides.upload) continue
    if (!personId) error(400, 'Portrait requires a person')
    const { bytes, width, height } = portraitBytes(overrides.upload)
    const stage = toImageStage(platform?.env.ENVIRONMENT)
    const imageId = crypto.randomUUID().replaceAll('-', '').slice(0, 12),
      id = crypto.randomUUID(),
      assetVersionId = crypto.randomUUID()
    const storageKey = 'people/appearances/' + assetVersionId + '.webp'
    const contentHash = Array.from(
      new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
      b => b.toString(16).padStart(2, '0'),
    ).join('')
    const mediaType = 'image/webp'
    const change = prepareRevisionChangeSet(db, {
      actorId,
      reason: source + ' portrait',
    })
    const owner = { projectId, personId, imageRevisionId: id }
    // Unreferenced objects cannot resolve through image delivery if the guarded batch fails.
    await getOriginalsBucketForStage(platform, stage).put(storageKey, bytes, {
      httpMetadata: { contentType: mediaType },
    })
    statements.push(
      change.statement,
      db.insert(image).values({
        id: imageId,
        contributorId: actorId,
        env: ImageEnv[stage],
        publicId: storageKey,
        contentHash,
        version: 1,
        presentationMode: ImagePresentationMode.contain,
      }),
      db.insert(imageAssetVersion).values({
        id: assetVersionId,
        imageId,
        storageNamespace: stage,
        storageKey,
        contentHash,
        mediaType,
        byteSize: bytes.length,
        changeSetId: change.id,
      }),
      db.insert(imageRevision).values({
        id,
        imageId,
        assetVersionId,
        changeSetId: change.id,
        metadata: {
          version: 1,
          presentationMode: 'contain',
          originalWidth: width,
          originalHeight: height,
          originalFilename: 'portrait.webp',
          originalExtension: 'webp',
          contentHash,
        },
      }),
      db.insert(personImage).values({ ...owner, source }),
      db.insert(grant).values({ ...owner, changeSetId: change.id }),
    )
    overrides.portrait = id
    delete overrides.upload
  }
  return statements
}
