// PUBLICATION
import { publicationPreviewUrl } from '#lib/publication/preview.js'
// TYPES
import type { LocationResource } from '#lib/locations/resource.js'
import type { Prisms } from '#lib/types.js'

export const MAP_PRISM_PARAMS = [
  'prismOrganisation',
  'prismProject',
  'prismLayer',
] as const

/**
 * Appends the ordered hierarchy without adding an admin transfer marker.
 * @param params Destination query parameters.
 * @param selection Selected pins in map display order.
 * @returns Nothing.
 */
export function appendMapPrisms(params: URLSearchParams, selection: Prisms): void {
  for (const [index, key] of (
    ['organisation', 'project', 'layer'] as const
  ).entries()) {
    for (const ref of selection[key]) params.append(MAP_PRISM_PARAMS[index], ref)
  }
}

/**
 * Builds the public map destination for the current admin selection.
 * @param prisms Explicit hierarchy selections in the admin panel.
 * @param resourceType Current admin resource type.
 * @param resourceRef Current persisted resource reference, or false on indexes.
 * @param task Loaded task association when the current resource is a task.
 * @param feature Saved active feature publication state.
 * @param location Loaded Location matching the active resource identity.
 * @returns A feature detail URL or map URL carrying the hierarchy selection.
 * @remarks Admin-only facets and panels are deliberately excluded.
 */
export function getAdminMapHref(
  prisms: Prisms,
  resourceType: string | false,
  resourceRef: string | false,
  task?: { featureId?: string | null; feature?: { id?: string | null } | null } | null,
  feature?: { id: string; isPublished?: boolean | null } | null,
  location?: LocationResource | null,
): string {
  const params = new URLSearchParams({ mapPrisms: '1' })
  const selection = {
    organisation: [...prisms.organisation],
    project: [...prisms.project],
    layer: [...prisms.layer],
  }
  const hasResource = resourceRef && resourceRef !== 'new'
  if (
    hasResource &&
    (resourceType === 'organisation' ||
      resourceType === 'project' ||
      resourceType === 'layer')
  ) {
    if (!selection[resourceType].includes(resourceRef))
      selection[resourceType].push(resourceRef)
  }
  appendMapPrisms(params, selection)
  const featureId = hasResource
    ? resourceType === 'feature'
      ? resourceRef
      : resourceType === 'task'
        ? task?.featureId || task?.feature?.id
        : null
    : null
  // Unpublished saved features enter the authorized preview before map hydration.
  if (featureId && feature?.id === featureId && feature.isPublished === false)
    return publicationPreviewUrl({
      type: 'feature',
      id: featureId,
      publishChildren: false,
    })
  // Exact saved Location identity prevents stale detail state from targeting another record.
  if (hasResource && resourceType === 'location' && location?.id === resourceRef) {
    const indoor = location.indoorSource?.href ?? location.premisesMap?.href
    if (indoor) return indoor
    const point = location.facts?.location.geometry.coordinates
    if (
      point &&
      point.length >= 2 &&
      Number.isFinite(point[0]) &&
      Number.isFinite(point[1]) &&
      Math.abs(point[0]) <= 180 &&
      Math.abs(point[1]) <= 90
    ) {
      params.set('lng', String(point[0]))
      params.set('lat', String(point[1]))
      params.set('zoom', '18')
    }
  }
  const path = featureId ? `/features/${encodeURIComponent(featureId)}` : '/'
  return `${path}?${params}`
}

/**
 * Reads public map selections and explicit admin transfers, including flagged empty selections.
 * @param params Incoming URL parameters.
 * @returns Transferred prisms, or null for an ordinary map visit.
 */
export function getMapPrisms(
  params: Pick<URLSearchParams, 'get' | 'getAll'>,
): Prisms | null {
  const ids = (key: string): string[] =>
    params.getAll(key).filter(id => id.trim().length > 0)
  const selection = {
    organisation: ids(MAP_PRISM_PARAMS[0]),
    project: ids(MAP_PRISM_PARAMS[1]),
    layer: ids(MAP_PRISM_PARAMS[2]),
  }
  return params.get('mapPrisms') === '1' ||
    Object.values(selection).some(values => values.length)
    ? selection
    : null
}
