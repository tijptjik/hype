import type { LocalLocationAddress } from '#lib/addresses/localLocationAddress.js'
// ADDRESS
import { formatFloor, parseFloorReference } from '#lib/addresses/address3d.js'
import { VenueLevel, type Level } from '#lib/addresses/levels.js'
export { VenueLevel, VenueLevelEdits, type Level } from '#lib/addresses/levels.js'
import {
  emptyFeatureAddress,
  type FeatureAddress,
} from '#lib/addresses/featureAddress.js'
import { localAddressContent } from '#lib/addresses/locationDraft.js'

export type AreaTarget = {
  id: string
  names: Record<string, string>
  level?: Level | null
}

/** Parse a single optional level using the address editor's named and numbered floors.
 * @param value User-entered floor. @returns Structured level or a deliberate clear.
 */
export function parseVenueLevel(value: string): Level | null {
  if (!value.trim()) return null
  const { floorType, floorRef } = parseFloorReference(value, 'F')
  return VenueLevel.parse({ floorType, floorRef })
}

/** Require agreement across every target, including unknown or unavailable children.
 * @param areas Available children. @param ids Selected identities. @returns Common level or none.
 */
export function commonLevel(areas: AreaTarget[], ids: string[]): Level | null {
  const levels = ids.map(id => areas.find(a => a.id === id)?.level)
  const first = levels[0]
  return first &&
    levels.every(
      level =>
        level?.floorType === first.floorType && level.floorRef === first.floorRef,
    )
    ? first
    : null
}

/** Remove a leading or trailing floor from retained street labels lacking structured components.
 * @param label Original label. @returns Street and building text.
 */
function streetLabel(label: string): string {
  return label
    .replace(
      /^(?:(?:UG|LG|G|B\d*|\d+[A-Z]?)\/F|(?:ground|\d+(?:st|nd|rd|th)) floor)\s*,?\s+/i,
      '',
    )
    .replace(/(?:地下|\d+[樓楼])$/u, '')
}

/** Project an Area address without changing canonical evidence or carrying the parent floor.
 * @param draft Reviewed venue address. @param level Independent operational level.
 * @param mappedUnit Physical unit or explicit Area override.
 * @returns Local structured address for this selection.
 */
export function areaAddress(
  draft: FeatureAddress,
  level: Level | null,
  mappedUnit?: LocalLocationAddress['unit'],
): FeatureAddress {
  const content = localAddressContent(draft)
  for (const row of Object.values(content.i18n))
    row.formattedAddress = streetLabel(row.formattedAddress ?? '')
  for (const [tag, label] of Object.entries(draft.source.fallbackDisplay)) {
    if (!content.i18n[tag]) content.i18n[tag] = { formattedAddress: streetLabel(label) }
  }
  const unit = mappedUnit ?? content.unit
  content.unit =
    level || unit?.unitRef || unit?.unitPortion
      ? {
          unitType: unit?.unitType ?? 'X',
          unitRef: unit?.unitRef ?? '',
          unitPortion: unit?.unitPortion ?? null,
          floorType: level?.floorType ?? 'X',
          floorRef: level?.floorRef ?? '',
        }
      : null
  content.unitI18n = Object.fromEntries(
    Object.entries(content.unit ? content.unitI18n : {}).map(([tag, row]) => [
      tag,
      {
        unitExpression: mappedUnit ? '' : row.unitExpression,
        floorExpression: level
          ? formatFloor(
              level,
              tag === 'zh-hant' ? 'zhHant' : tag === 'zh-hans' ? 'zhHans' : 'en',
            )
          : '',
      },
    ]),
  )
  const source = emptyFeatureAddress(
    Object.fromEntries(
      Object.entries(draft.source.fallbackDisplay).map(([tag, label]) => [
        tag,
        streetLabel(label),
      ]),
    ),
  ).source
  source.authored = content
  source.divisionOverrides = draft.source.divisionOverrides
  return {
    ...draft,
    source,
    canonical: undefined,
    matchStatus: 'unresolved',
    unitDetails: undefined,
    overrides: {},
    association: draft.association ? { ...draft.association, content } : undefined,
  }
}
