// ADDRESS
import { addressAbbreviations } from './formatting'
import { parseAddressContent } from './parseAddress'
import { emptyFeatureAddress } from './featureAddress'
import { prepareLocalLocationAddress } from './locationDraft'
// TYPES
import type { LocationPosition } from '#lib/locations/model.js'

/** Project only presentation data, including parsed legacy display-only records.
 * @param position Authorized source before corrections.
 * @returns A detached address without publisher payload or revision identifiers.
 */
export function originalPosition(position: LocationPosition): LocationPosition {
  const { address, geometry } = position
  const retained = { ...emptyFeatureAddress(), source: address }
  // Legacy providers abbreviate terminal street suffixes. Expand only for parsing.
  const labels = { ...address.fallbackDisplay }
  if (labels.en)
    labels.en = labels.en.replace(
      /\b(Rd|Ln|Dr|Ave|Pl|Ct|Cl|Cres)\.?$/i,
      suffix =>
        Object.entries(addressAbbreviations).find(
          ([, short]) => short.toLowerCase() === suffix.replace('.', '').toLowerCase(),
        )?.[0] ?? suffix,
    )
  const authored =
    address.authored ??
    address.canonical?.content ??
    (address.rawSource.data
      ? prepareLocalLocationAddress(retained, retained)
      : parseAddressContent(labels).content)
  // The shared parser needs a street dictionary. Accept only an entire number + named street label without a unit.
  const street = labels.en?.match(
    /^(\d+[a-z]?)\s+([a-z][a-z'’ .-]+ (?:Road|Lane|Street|Drive|Avenue|Place|Court|Close|Crescent))$/i,
  )
  if (
    street &&
    !address.authored &&
    !address.canonical &&
    !address.rawSource.data &&
    !authored.i18n.en?.streetName
  ) {
    authored.i18n.en = {
      ...authored.i18n.en,
      streetName: street[2],
      buildingNumberExpression: street[1],
    }
  }
  return {
    geometry,
    address: {
      ...emptyFeatureAddress().source,
      status: address.status,
      authored,
      fallbackDisplay: address.fallbackDisplay,
      displayOverrides: address.displayOverrides,
      divisionOverrides: address.divisionOverrides,
    },
  }
}
