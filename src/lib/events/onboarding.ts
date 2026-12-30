// DOMAIN
import { resourceId } from './model'

type Destination = { organisationId: string; projectId: string; layerId: string }

/** Keep only the selected map and explicit Feature IDs across the two editors.
 * @param map Selected map hierarchy
 * @param ids Existing venue selection
 * @param createFeature Open Feature setup instead of the venue picker
 * @returns Local admin URL with no user-supplied redirect target
 */
export function eventSetupUrl(
  map: Destination,
  ids: string[],
  createFeature = false,
): string {
  const params = new URLSearchParams({
    organisationId: map.organisationId,
    projectId: map.projectId,
    layerId: map.layerId,
  })
  for (const id of new Set(ids)) params.append('feature', id)
  if (createFeature) params.set('forEvent', '1')
  return `/admin/${createFeature ? 'features' : 'events'}/new?${params}`
}

/** Resume only an explicit event handoff after a successful Feature save.
 * @param url Current Feature editor URL
 * @param map Persisted destination from the form
 * @param id Saved Feature ID
 * @returns Venue selection including the new Feature, or null for ordinary creation
 */
export function resumeEventSetup(
  url: { searchParams: Pick<URLSearchParams, 'get' | 'getAll'> },
  map: Destination,
  id: string,
): string | null {
  if (url.searchParams.get('forEvent') !== '1') return null
  const previous =
    url.searchParams.get('projectId') === map.projectId &&
    url.searchParams.get('layerId') === map.layerId
      ? url.searchParams
          .getAll('feature')
          .filter(value => resourceId.safeParse(value).success)
          .slice(0, 99)
      : []
  return eventSetupUrl(map, [...previous, id])
}
