// ADDRESS
import {
  authoredDivisionOverrides,
  effectiveAddressDivisions,
} from '#lib/addresses/divisions.js'
import {
  ADDRESS_LOCALES,
  FeatureAddressSchema,
  getAddressDisplay,
  projectFeatureAddress,
} from '#lib/addresses/featureAddress.js'
import { contentFormKey } from '#lib/i18n/contentRecords.js'
import { readAddressDivisionContext } from './addressDivisions'
// TYPES
import type { Database } from '#lib/types.js'
import type { FeatureAddress } from '#lib/addresses/featureAddress.js'

/** Resolve the editor's effective locality once per final marker.
 * @param db Local catalogue connection.
 * @param address Final source and overrides.
 * @param geometry Accepted placement.
 * @returns Effective divisions, empty for non-point or pre-catalogue records.
 */
export async function automaticDivisions(
  db: Database,
  address: FeatureAddress,
  geometry: unknown,
): Promise<ReturnType<typeof effectiveAddressDivisions>> {
  const point = geometry as { type?: string; coordinates?: number[] } | null
  if (point?.type !== 'Point' || !point.coordinates || point.coordinates.length < 2)
    return []
  const [lng, lat] = point.coordinates
  try {
    const context = await readAddressDivisionContext(db, [lng, lat])
    return effectiveAddressDivisions(context, {
      ...authoredDivisionOverrides(address.source.authored),
      ...address.source.divisionOverrides,
      ...address.divisionOverrides,
    })
  } catch (error) {
    if (
      /no such table: (?:main\.)?divisionRefresh\b/.test(
        String(error) + ' ' + String((error as Error).cause),
      )
    )
      return []
    throw error
  }
}

/** Project form or contribution data with the current point's locality.
 * @param db Request database.
 * @param data Form fields.
 * @returns Synchronized projections.
 */
export async function projectAutomaticAddress<
  T extends Parameters<typeof projectFeatureAddress>[0],
>(db: Database, data: T): Promise<T> {
  const address = data.addressMeta?.address
  return address
    ? projectFeatureAddress(data, await automaticDivisions(db, address, data.geometry))
    : data
}

/** Refresh generated rows after choosing the final linked placement.
 * @param db Request database.
 * @param placement Resolved feature fields.
 * @param rows Mutable projection only.
 * @param kind Location type.
 * @returns Completion after all supported locales are updated.
 */
export async function refreshAutomaticAddress(
  db: Database,
  placement: { geometry?: unknown; addressMeta?: { address?: unknown } | null },
  rows: Record<string, { displayAddress?: string | null; displayAddressGen?: unknown }>,
  kind?: string,
): Promise<void> {
  const parsed = FeatureAddressSchema.safeParse(placement.addressMeta?.address)
  if (!parsed.success) return
  const geometry = placement.geometry as {
    type?: string
    coordinates?: number[]
  } | null
  const divisions = await automaticDivisions(db, parsed.data, geometry)
  for (const [tag, row] of Object.entries(rows)) {
    const locale = contentFormKey(tag)
    if (
      !Object.hasOwn(ADDRESS_LOCALES, locale) ||
      !row.displayAddressGen ||
      row.displayAddressGen === 'false'
    )
      continue
    row.displayAddress = getAddressDisplay(
      parsed.data,
      locale as keyof typeof ADDRESS_LOCALES,
      divisions,
      kind,
      geometry?.type === 'Point' ? geometry.coordinates : null,
    )
  }
}
