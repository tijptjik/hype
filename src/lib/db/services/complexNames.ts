// DRIZZLE
import { sql } from 'drizzle-orm'
// ADDRESS
import { normalizeNameSearch } from '#lib/addresses/nameSearch.js'
import { withSimplifiedChinese } from '#lib/addresses/chinese.js'
import { locationReadFields } from './locationReadProjection'
// TYPES
import type { AddressName } from '#lib/addresses/nameCatalogue.js'
import type { Database } from '#lib/types.js'

/** Search community complex labels without exposing the contributing address or owner.
 * @param db Request database. @param query Typed name in any supported language.
 * @returns Up to thirty multilingual choices, prioritising dedicated premises.
 */
export async function findComplexNames(
  db: Database,
  query: string,
): Promise<AddressName[]> {
  const needle = normalizeNameSearch(query)
  if (!needle) return []
  const fields = await locationReadFields(
    db,
    sql`l.id`,
    sql`r.facts`,
    sql`NULL`,
    sql`r.id`,
  )
  // Read only current premises and explicit community address contributions.
  const rows = await db.all<{ en: string; hant: string; hans: string }>(sql`
    WITH labels AS (
      SELECT ${fields.names} AS names, 0 AS priority
      FROM location l JOIN locationRevisionContent r ON r.locationId=l.id
      WHERE l.matchingType='premises' AND l.state IN ('linked','unresolved')
        AND r.version=(SELECT max(version) FROM locationRevisionContent
          WHERE locationId=l.id AND (l.state!='linked' OR origin='saanseoi'))
      UNION ALL
      SELECT json_extract(h.corrections,'$.location.choice.value.address.authored.i18n'), 1
      FROM locationSharedHead h JOIN location l ON l.id=h.locationId
      WHERE l.state IN ('linked','unresolved')
        AND json_extract(h.corrections,'$.location.choice.mode')='override'
        AND json_extract(h.corrections,'$.location.supersededBy') IS NULL
    )
    SELECT DISTINCT
      json_extract(names,CASE priority WHEN 0 THEN '$.en' ELSE '$.en.premisesName' END) en,
      json_extract(names,CASE priority WHEN 0 THEN '$.zh-hant' ELSE '$.zh-hant.premisesName' END) hant,
      json_extract(names,CASE priority WHEN 0 THEN '$.zh-hans' ELSE '$.zh-hans.premisesName' END) hans,
      priority FROM labels WHERE names IS NOT NULL ORDER BY priority, en, hant, hans`)
  const choices = new Map<string, AddressName>()
  for (const { en, hant, hans } of rows) {
    const names = withSimplifiedChinese({
      ...(en?.trim() && { en: en.trim() }),
      ...(hant?.trim() && { 'zh-hant': hant.trim() }),
      ...(hans?.trim() && { 'zh-hans': hans.trim() }),
    })
    const keys = Object.values(names).map(normalizeNameSearch)
    if (!keys.some(key => key.includes(needle))) continue
    // A partial address can repeat a dedicated or better translated label.
    const id = normalizeNameSearch(names.en || names['zh-hant'] || names['zh-hans'])
    const existing = choices.get(id)
    if (existing && Object.keys(existing.names).length >= keys.length) continue
    choices.set(id, { id, names, divisionCodes: [] })
  }
  return [...choices.values()]
    .sort((a, b) => {
      const exact = (item: AddressName) =>
        Object.values(item.names).some(name => normalizeNameSearch(name) === needle)
      return Number(exact(b)) - Number(exact(a))
    })
    .slice(0, 30)
}
