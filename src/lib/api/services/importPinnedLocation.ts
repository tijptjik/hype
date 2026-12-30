// SVELTE
import { error } from '@sveltejs/kit'
// DOMAIN
import { discoverLocationPublication } from '#lib/locations/publication.js'
import { findSaanSeoiPlace } from '#lib/locations/sourceLookup.js'
import { locationSourceEndpoint } from '#lib/locations/sourceEndpoint.server.js'
// DB
import { persistLocationCandidate } from '#lib/db/services/locationCandidate.js'
// TYPES
import type { GuardedBaseContext } from '#lib/api/guarded.types.js'

/** Import a pinned provider candidate after the caller has authorized its Project.
 * @param input Exact source identity and release. @param projectId Authorized Project.
 * @param ctx Request context. @returns Imported Location candidate.
 */
export async function importPinnedLocationCandidate(
  input: { ssId: string; resourceReleaseId: string },
  projectId: string,
  ctx: GuardedBaseContext,
): Promise<
  Extract<
    NonNullable<Awaited<ReturnType<typeof persistLocationCandidate>>>,
    { status: 'ready' }
  >
> {
  const env = ctx.event.locals.platform?.env
  const apiKey = env?.SAANSEOI_API_KEY ?? env?.VITE_SAANSEOI_API_KEY
  if (!apiKey?.trim()) error(503, 'LOCATION_SEARCH_UNAVAILABLE')
  const client = {
    ...locationSourceEndpoint(apiKey),
    fetch: ctx.event.fetch,
  }
  let found: Awaited<ReturnType<typeof findSaanSeoiPlace>>
  try {
    const publication = await discoverLocationPublication(client)
    found = await findSaanSeoiPlace(client, publication.pin, input.ssId)
  } catch {
    error(502, 'LOCATION_SOURCE_LOOKUP_FAILED')
  }
  if (!found) error(404, 'LOCATION_SOURCE_NOT_FOUND')
  if (
    found.projection.ssId !== input.ssId ||
    found.projection.releaseId !== input.resourceReleaseId
  )
    error(409, 'LOCATION_SOURCE_CHANGED')
  let candidate: Awaited<ReturnType<typeof persistLocationCandidate>>
  try {
    candidate = await persistLocationCandidate(ctx.db, projectId, found.projection)
  } catch {
    error(409, 'LOCATION_CANDIDATE_UNAVAILABLE')
  }
  if (candidate?.status !== 'ready') error(409, 'LOCATION_CANDIDATE_UNAVAILABLE')
  return candidate
}
