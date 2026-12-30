// DATA
import details from './editionDetails.json'
import legacy from './legacy.json'

/** Select presentation by explicit programme configuration only.
 * @param project Owning project identity
 * @param id Stable programme ID
 * @param configured Accepted setting or null for an imported edition
 * @returns Active presentation, defaulting to General
 */
export function siteTemplate(
  project: string,
  id: string,
  configured: unknown,
): 'general' | 'books' {
  const fallback =
    Object.entries(details).find(
      ([key, item]) => key === id && item.project === project,
    )?.[1] ??
    legacy.find(
      item => item.project === project && id === 'eln-' + item.date.slice(0, 4),
    )
  return (configured ?? fallback?.micrositeTemplate) === 'books' ? 'books' : 'general'
}
