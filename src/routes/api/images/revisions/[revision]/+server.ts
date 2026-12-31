// SVELTE
import { error, isHttpError } from '@sveltejs/kit'
import { dev } from '$app/env'
// API
import { getDatabaseWithoutAuth } from '#lib/api/index.js'
// SERVICES
import {
  verifyImageRevisionBytes,
  readImageRevisionAddress,
} from '#lib/db/services/imageRevisionDelivery.js'
import {
  getOriginalsBucketForStage,
  getDerivedBucketForStage,
  toMetadataProfilePayload,
} from '#lib/images/storage.js'
// RECORDER
import { recorderPhotoThumbnailTransform } from '#lib/fieldResearch/recorderPhotos.js'
// IMAGE DELIVERY
import {
  IMAGE_PRERENDER_TRANSFORMATIONS,
  IMAGE_RAW_INTERMEDIATE_TRANSFORMATION,
} from '#lib/images/delivery.js'
// VALIDATION
import { ImageMetadataFullSchema } from '#lib/db/zod/schema/image.js'
import { revisionDerivativeKey } from '#lib/images/revisionDerivative.js'
import { transformImageRevision } from '#lib/images/revisionTransform.js'
// TYPES
import type { RequestHandler } from './$types'

const recorderDisplayTransforms = new Set<string>([
  recorderPhotoThumbnailTransform,
  ...IMAGE_PRERENDER_TRANSFORMATIONS,
  IMAGE_RAW_INTERMEDIATE_TRANSFORMATION,
])

/**
 * Delivers an exact image by its opaque address, independently of the viewer's session.
 * @param event Request containing the immutable image revision ID.
 * @returns Publicly cacheable exact-version derivatives, originals or basic metadata.
 * @remarks Task/feature APIs control discovery. Known image addresses grant delivery;
 * cached derivatives bypass original processing, and source misses never use latest bytes.
 */
export const GET: RequestHandler = async ({ params, locals, url, request }) => {
  const { db } = await getDatabaseWithoutAuth(locals.platform)
  const pin = await readImageRevisionAddress(db, params.revision)
  if (!pin) throw error(404, 'Image revision not available')
  const headers = {
    'cache-control': 'public, max-age=31536000, immutable',
    'x-content-type-options': 'nosniff',
  }
  if (url.searchParams.get('metadata') === '1') {
    const metadata = ImageMetadataFullSchema.safeParse(pin.metadata)
    if (!metadata.success) throw error(409, 'Image metadata requires migration')
    return Response.json(toMetadataProfilePayload(metadata.data, 'basic'), { headers })
  }
  if (
    pin.storageNamespace !== 'local' &&
    pin.storageNamespace !== 'preview' &&
    pin.storageNamespace !== 'production'
  )
    throw error(409, 'Image storage requires migration')
  // Use the same versioned derivatives as the asset Worker before touching original bytes.
  let derivativeKey: string | null
  try {
    derivativeKey = revisionDerivativeKey(pin, url)
  } catch (cause) {
    throw error(
      400,
      cause instanceof Error ? cause.message : 'Invalid image transformation',
    )
  }
  // Only standard display sizes with default modifiers get a paid-result cache entry.
  const displayTransform = url.searchParams.get('t') ?? ''
  const standardDisplay =
    recorderDisplayTransforms.has(displayTransform) &&
    ['format', 'quality', 'gravity'].every(
      key => (url.searchParams.get(key) ?? 'auto') === 'auto',
    )
  const images = locals.platform?.env?.REVISION_IMAGES
  const repairKey =
    images && standardDisplay
      ? `image-revisions/${pin.revisionId}/${displayTransform}.webp`
      : null
  for (const key of [derivativeKey, repairKey]) {
    if (!key) continue
    const cached = await getDerivedBucketForStage(
      locals.platform,
      pin.storageNamespace,
    ).get(key)
    if (cached)
      return new Response(cached.body as unknown as ReadableStream<Uint8Array>, {
        headers: {
          ...headers,
          'content-type': cached.httpMetadata?.contentType ?? 'image/webp',
          'content-length': String(cached.size),
          'x-image-cache': 'r2-derived-hit',
        },
      })
  }
  const bucket = getOriginalsBucketForStage(locals.platform, pin.storageNamespace)
  // Hosted dev bindings share the simulated raw bucket through this local alias.
  const localEln =
    dev &&
    pin.storageNamespace === 'local' &&
    pin.storageKey.startsWith('h/cgczhk/eln/local/')
      ? locals.platform?.env?.LOCAL_EXTERIOR_COMPARISONS
      : undefined
  const object =
    (await localEln?.get(pin.storageKey)) ?? (await bucket.get(pin.storageKey))
  if (!object) throw error(404, 'Image revision object not available')
  if (!/^image\/(jpeg|png|webp|avif|gif)$/.test(pin.mediaType))
    throw error(415, 'Unsupported image revision media type')
  if (object.size !== pin.byteSize)
    throw error(409, 'Image revision integrity mismatch')
  if (pin.byteSize > 20 * 1024 * 1024)
    throw error(413, 'Image revision exceeds the supported delivery size')
  const bytes = await object.arrayBuffer()
  if (!(await verifyImageRevisionBytes(pin, bytes)))
    throw error(409, 'Image revision integrity mismatch')
  // Render only cache misses from the retained source and immutable metadata.
  let transformed: Response | null
  try {
    transformed = await transformImageRevision(
      locals.platform?.env?.ASSET_TRANSFORMER,
      bytes,
      pin.mediaType,
      pin.metadata,
      url,
      images,
    )
  } catch (cause) {
    // Recorder and local task gallery elements can display the verified original if the local Worker
    // is offline or the transformer's full-resolution decode exhausts Worker memory.
    // Local mirrors retain the source namespace even when the private service isn't connected.
    const developmentFeatureUnavailable =
      dev && isHttpError(cause, 503) && pin.storageKey.startsWith('h/features/')
    const localUnavailable =
      dev && pin.storageNamespace === 'local' && isHttpError(cause, 503)
    const exceededMemory =
      cause instanceof Error && cause.message.includes('Worker exceeded memory limit')
    if (
      (localUnavailable || developmentFeatureUnavailable || exceededMemory) &&
      (developmentFeatureUnavailable ||
        pin.storageKey.includes('/recorder/') ||
        (localUnavailable && pin.storageKey.startsWith('h/tasks/')) ||
        (dev &&
          pin.storageNamespace === 'local' &&
          pin.storageKey.startsWith('h/cgczhk/eln/local/'))) &&
      request.headers.get('sec-fetch-dest') === 'image' &&
      (standardDisplay ||
        (dev &&
          pin.storageNamespace === 'local' &&
          pin.storageKey.startsWith('h/cgczhk/eln/local/') &&
          displayTransform === 'c_fill,h_512,w_512')) &&
      derivativeKey
    ) {
      return new Response(null, {
        status: 307,
        headers: { location: url.pathname, 'cache-control': 'no-store' },
      })
    }
    throw cause
  }
  // Persist only completed Images repairs. Racing requests can populate the same immutable key.
  if (
    repairKey &&
    transformed?.headers.get('x-image-transform-provider') === 'cloudflare-images'
  ) {
    const body = await transformed.arrayBuffer()
    const contentType = transformed.headers.get('content-type') ?? 'image/webp'
    try {
      await getDerivedBucketForStage(locals.platform, pin.storageNamespace).put(
        repairKey,
        body,
        {
          onlyIf: { etagDoesNotMatch: '*' },
          httpMetadata: { contentType },
        },
      )
    } catch (cause) {
      console.error('Failed to cache a repaired image revision', cause)
    }
    return new Response(body, { headers: { ...headers, 'content-type': contentType } })
  }
  if (transformed)
    return new Response(transformed.body, {
      headers: {
        ...headers,
        'content-type': transformed.headers.get('content-type') ?? 'image/webp',
      },
    })
  return new Response(bytes, {
    headers: {
      ...headers,
      'content-type': pin.mediaType,
      'content-length': String(pin.byteSize),
    },
  })
}
