// NAVIGATION
import { getMapPrisms, MAP_PRISM_PARAMS } from './adminMapLink'
// TYPES
import type { Prisms } from '#lib/types.js'

const keys = ['organisation', 'project', 'layer'] as const

/** Read the map's explicit hierarchy without interpreting route-owned parameters.
 * @param url Visible admin URL
 * @returns Unique candidate IDs, or null for ordinary in-app navigation
 * @remarks Candidates still require permission checks before use.
 */
export function adminPrisms(url: {
  searchParams: Parameters<typeof getMapPrisms>[0]
}): Prisms | null {
  const selected = getMapPrisms(url.searchParams)
  if (!selected) return null
  for (const key of keys) {
    selected[key] = [
      ...new Set(selected[key].filter(id => /^[a-zA-Z0-9_-]{1,100}$/.test(id))),
    ]
  }
  return selected
}

/** Resolve every candidate against the current user's authorized hierarchy.
 * @param requested Explicit IDs, including off-page selections
 * @param allowed Batched panel lookup
 * @returns One complete selection without missing or inaccessible pins
 */
export async function resolveAdminPrisms(
  requested: Prisms,
  allowed: (type: keyof Prisms, id: string) => Promise<boolean>,
): Promise<Prisms> {
  const result: Prisms = { organisation: [], project: [], layer: [] }
  await Promise.all(
    keys.map(async key => {
      const valid = await Promise.all(requested[key].map(id => allowed(key, id)))
      result[key] = requested[key].filter((_, i) => valid[i])
    }),
  )
  return result
}

/** Replace only the hierarchy transfer fields, retaining route filters and facets.
 * @param url Current address
 * @param selection Explicit admin panel pins
 * @returns A new URL without a transfer marker when the last pin is cleared
 */
export function adminPrismUrl(url: Pick<URL, 'href'>, selection: Prisms): URL {
  const next = new URL(url.href)
  next.searchParams.delete('mapPrisms')
  for (const param of MAP_PRISM_PARAMS) next.searchParams.delete(param)
  if (keys.some(key => selection[key].length)) next.searchParams.set('mapPrisms', '1')
  for (const [i, key] of keys.entries()) {
    for (const id of new Set(selection[key]))
      next.searchParams.append(MAP_PRISM_PARAMS[i], id)
  }
  return next
}
