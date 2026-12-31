// SVELTE
import { error } from '@sveltejs/kit'
// TYPES
import type { PageServerLoad } from './$types'

/** Keep the estimated floor model out of the published premises catalogue.
 * @returns Local review metadata.
 */
export const load: PageServerLoad = () => {
  if (!import.meta.env.DEV) error(404, 'Unpublished plan')
  return { title: '33 Wyndham Street' }
}
