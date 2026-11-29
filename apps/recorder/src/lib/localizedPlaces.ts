import { simplifiedChinese } from '../../../../src/lib/addresses/simplifiedChinese'
import { unnamedRecorderBuilding } from '../../../../src/lib/fieldResearch/recorder'
import { completeBuildingPartNames } from '../../../../src/lib/indoor/buildingPartVocabulary'
import { t } from './i18n'
// TYPES
import type {
  RecorderLocation,
  RecorderPlace,
} from '../../../../src/lib/fieldResearch/recorder'
import type { RecorderLanguage } from './preferences.svelte'

/** Select a retained Chinese name, preferring the requested script.
 * @param place Assigned location or readable parent. @param tags Lowercase language tags in preference order.
 * @returns The place with its display name, falling back to the server's label.
 */
function localizedPlace<T extends RecorderPlace>(place: T, tags: string[]): T {
  const localized = tags.map(tag => place.localizedAddresses?.[tag]).find(Boolean)
  const simplified = tags[0] === 'zh-hans'
  const address =
    localized && (simplified ? simplifiedChinese(localized.address) : localized.address)
  const display =
    localized && address
      ? {
          ...place,
          address,
          streetName:
            simplified && localized.streetName
              ? simplifiedChinese(localized.streetName)
              : localized.streetName,
          addressSortKey: address,
        }
      : place
  const retained = place.names ?? {}
  const names = Object.entries(
    place.kind === 'building_part'
      ? completeBuildingPartNames({ en: place.name, ...retained })
      : retained,
  )
  for (const tag of tags) {
    const name = names.find(
      ([locale, value]) =>
        locale.toLowerCase() === tag && value?.trim() && value.trim() !== place.id,
    )?.[1]
    if (name) return { ...display, name: name.trim() }
  }
  if (place.kind === 'building' && place.name === unnamedRecorderBuilding)
    return { ...display, name: t('unnamed_building') }
  return display
}

/** Resolve display names for all session views without rewriting cached source data.
 * @param places Session locations with readable ancestors. @param language Selected Recorder language.
 * @returns Locations with localized building, premises and unit names.
 */
export function localizedPlaces(
  places: RecorderLocation[],
  language: RecorderLanguage,
): RecorderLocation[] {
  if (language === 'en') return places
  const tags = [
    language.toLowerCase(),
    'zh',
    language === 'zh-Hant' ? 'zh-hans' : 'zh-hant',
  ]
  return places.map(place => ({
    ...localizedPlace(place, tags),
    building: place.building && localizedPlace(place.building, tags),
    premises: place.premises && localizedPlace(place.premises, tags),
  }))
}
