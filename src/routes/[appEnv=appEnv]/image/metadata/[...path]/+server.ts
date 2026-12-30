import { error, type RequestHandler } from '@sveltejs/kit'
import {
  readMetadataDocument,
  toImageStage,
  toMetadataProfilePayload,
} from '#lib/images/storage.js'
import { ImageMetadataProfileSchema } from '#lib/db/zod/index.js'

const isProfileSegment = (segment: string): boolean => segment.startsWith('p_')
const isFormatSegment = (segment: string): boolean => segment.startsWith('f_')
const isVersionSegment = (segment: string): boolean => /^v\d+$/.test(segment)

/**
 * Serve the requested image resource for the selected stage.
 * @param event - Image path and request-local platform bindings.
 * @returns The requested image resource.
 */
export const GET: RequestHandler = async ({ params, locals }) => {
  const { platform } = locals
  const segments = (params.path ?? '').split('/').filter(Boolean)
  if (segments.length === 0) throw error(400, 'Invalid metadata path')

  let profile = 'basic'
  let version: number | undefined
  const publicIdSegments: string[] = []

  for (const segment of segments) {
    if (isProfileSegment(segment)) {
      profile = segment.slice(2)
      continue
    }
    if (isFormatSegment(segment)) {
      continue
    }
    if (isVersionSegment(segment)) {
      version = Number(segment.slice(1))
      continue
    }
    publicIdSegments.push(segment)
  }

  const publicId = publicIdSegments.join('/')
  if (!publicId) throw error(400, 'Missing publicId')

  const normalizedProfile = ImageMetadataProfileSchema.parse(profile)
  if (normalizedProfile !== 'basic') {
    throw error(403, 'Only basic metadata is publicly available')
  }

  const { document } = await readMetadataDocument({
    platform,
    env: toImageStage(params.appEnv),
    publicId,
    version,
  })

  if (!document) throw error(404, 'Image metadata not found')

  return Response.json(toMetadataProfilePayload(document, normalizedProfile))
}
