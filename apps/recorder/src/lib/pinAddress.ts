// DOMAIN
import { researchStreetAddresses } from '../../../../src/lib/fieldResearch/locationStreets'
import { streetDisplayName } from '../../../../src/lib/addresses/formatting'
import { buildingPartTranslation } from '../../../../src/lib/indoor/buildingPartVocabulary'
import { partNumberLabel } from '../../../../src/lib/indoor/partNumber'
import type { RecorderPlace } from '../../../../src/lib/fieldResearch/recorder'
import type { RecorderLanguage } from './preferences.svelte'

/** Format an immutable unit address using its building's retained street translations.
 * @param address Captured unit, floor and street label. @param place Building or part associated with the capture.
 * @param language Recorder language. @returns Display address with the captured number and floor.
 */
export function pinAddress(
  address: string,
  place: RecorderPlace | undefined,
  language: RecorderLanguage,
): string {
  const parts = address.split(/,\s*/)
  // Imported plan addresses may append a building, district and region around the street.
  const streetIndex = parts.findLastIndex(part =>
    researchStreetAddresses(part).some(row => row.street && row.number),
  )
  const streetLine =
    streetIndex >= 0
      ? streetDisplayName(parts[streetIndex], 'en')
      : (parts.at(-1) ?? '')
  const prefix = streetIndex >= 0 ? parts.slice(0, streetIndex) : parts.slice(0, -1)
  const details =
    streetIndex >= 0
      ? prefix.filter(
          part =>
            /^(?:(?:flat|unit|room|shop|suite|block)\s+|(?:No\.\s*)?\d+[a-z]?$|(?:\d+|G|LG|UG|B\d*)\/F$|roof$|mezzanine$)/i.test(
              part,
            ) || researchStreetAddresses(part).some(row => row.street && row.number),
        )
      : prefix
  const numbered = /^(\d+[a-z]?(?:\s*[-–—]\s*\d+[a-z]?)?)\s+(.+)$/i.exec(streetLine)
  const qualifiers = details.map(part => {
    const label = partNumberLabel(part)
    const flat = /^(\d+[a-z]?)\s+(.+)$/i.exec(label)
    return flat && numbered && flat[2].toLowerCase() === numbered[2].toLowerCase()
      ? flat[1]
      : label
  })
  if (language === 'en') return [...qualifiers, streetLine].join(', ')
  const tag = language.toLowerCase()
  const local = place?.localizedAddresses?.[tag]
  const script = language === 'zh-Hant' ? 0 : 1
  const localized = qualifiers.map(
    label => buildingPartTranslation(label)?.[script] ?? label,
  )
  let street = streetLine
  if (local && numbered) {
    const normalize = (value: string) =>
      value.trim().replace(/[–—]/g, '-').toLowerCase()
    if (place?.address && normalize(place.address) === normalize(streetLine))
      street = local.address
    else if (
      place?.streetName &&
      normalize(place.streetName) === normalize(numbered[2]) &&
      local.streetName
    )
      street = local.streetName + numbered[1] + (script === 0 ? '號' : '号')
  }
  return [street, ...localized.reverse()].join(' · ')
}
