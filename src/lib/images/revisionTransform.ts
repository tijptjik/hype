// SVELTE
import { error } from '@sveltejs/kit'
// VALIDATION
import { z } from 'zod'
// DOMAIN
import { toCloudflareImagesTransformDimensions } from './cloudflare'
import { parseRevisionTransformOptions } from './revisionTransformOptions'
// TYPES
import type { RevisionTransformOptions } from './revisionTransformOptions'
import type { Fetcher, ImagesBinding } from '@cloudflare/workers-types'

/**
 * Renders retained bytes outside the asset Worker after its isolate runs out of memory.
 * @param images Production Images binding.
 * @param bytes Verified immutable source.
 * @param rotation Clockwise edit stored on this revision.
 * @param options Validated resize and encoding options.
 * @returns Streamed derivative tagged for revision cache persistence.
 */
async function renderWithImages(
  images: ImagesBinding,
  bytes: ArrayBuffer,
  rotation: 0 | 90 | 180 | 270,
  options: RevisionTransformOptions,
): Promise<Response> {
  const stream = new Response(bytes).body as unknown as Parameters<
    ImagesBinding['input']
  >[0]
  let image = images.input(stream)
  // Rotate the source before calculating the fit or crop in the edited coordinate system.
  if (rotation) image = image.transform({ rotate: rotation })
  const { cropMode, width, height, format, quality } = options
  if (width || height) {
    image = image.transform({
      ...toCloudflareImagesTransformDimensions(cropMode, width, height),
      fit: options.withoutEnlargement
        ? 'scale-down'
        : cropMode === 'c_fit'
          ? 'contain'
          : 'cover',
      gravity: options.gravity === 'g_center' ? 'center' : 'auto',
    })
  }
  const result = await image.output({
    format: `image/${format}`,
    ...(format === 'png'
      ? {}
      : {
          quality:
            quality === 'auto'
              ? { jpeg: 80, webp: 75, avif: 45 }[format]
              : Number(quality),
        }),
  })
  return new Response(result.image() as unknown as ReadableStream<Uint8Array>, {
    headers: {
      'content-type': result.contentType(),
      'x-image-transform-provider': 'cloudflare-images',
    },
  })
}

/**
 * Sends verified revision bytes to the app-owned asset Worker's private WASM transformer.
 * @param binding Private service binding to the ImageRevisionTransformer entrypoint.
 * @param bytes Original bytes already checked against the asset version's digest and size.
 * @param mediaType Retained source media type.
 * @param metadata Exact image revision metadata, never a mutable sidecar.
 * @param url Display options; absent `t` means exact original-file delivery.
 * @param images Optional production binding used after a confirmed Worker memory failure.
 * @returns A transformed response, or null when the original bytes were requested.
 * @remarks Both providers receive the same verified bytes and retained rotation.
 */
export async function transformImageRevision(
  binding: Fetcher | undefined,
  bytes: ArrayBuffer,
  mediaType: string,
  metadata: unknown,
  url: URL,
  images?: ImagesBinding,
): Promise<Response | null> {
  if (url.searchParams.get('t') === null) return null
  let options: RevisionTransformOptions
  try {
    options = parseRevisionTransformOptions(url)
  } catch (cause) {
    throw error(
      400,
      cause instanceof Error ? cause.message : 'Invalid image transformation',
    )
  }
  const stored = z
    .object({
      renderRotation: z
        .union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)])
        .nullish(),
    })
    .safeParse(metadata)
  if (!stored.success) throw error(409, 'Image rotation metadata requires migration')
  if (!binding) throw error(503, 'Asset transformer service unavailable')
  const target = new URL('https://revision-transform.internal/')
  for (const key of ['t', 'format', 'quality', 'gravity']) {
    const value = url.searchParams.get(key)
    if (value !== null) target.searchParams.set(key, value)
  }
  // Only the immutable server-loaded rotation crosses this boundary, never a URL override.
  // History expansion can briefly saturate the private worker; retry only its explicit capacity response.
  const send = (): Promise<Response> =>
    binding.fetch(target.href, {
      method: 'POST',
      body: bytes,
      headers: {
        'content-type': mediaType,
        'x-revision-render-rotation': String(stored.data.renderRotation ?? 0),
      },
    }) as unknown as Promise<Response>
  let response: Response
  try {
    response = await send()
    for (
      let retry = 0;
      retry < 2 &&
      response.status === 503 &&
      response.headers.get('retry-after') === '2';
      retry++
    ) {
      await response.body?.cancel()
      await new Promise(resolve => setTimeout(resolve, 2000))
      response = await send()
    }
  } catch (cause) {
    if (
      !images ||
      !(cause instanceof Error) ||
      !cause.message.includes('Worker exceeded memory limit')
    )
      throw cause
    return renderWithImages(images, bytes, stored.data.renderRotation ?? 0, options)
  }
  if (!response.ok) {
    await response.body?.cancel()
    throw error(
      response.status >= 400 && response.status <= 599 ? response.status : 502,
      'Asset revision transformation failed',
    )
  }
  return new Response(response.body as unknown as ReadableStream<Uint8Array>, {
    headers: { 'content-type': response.headers.get('content-type') ?? 'image/webp' },
  })
}
