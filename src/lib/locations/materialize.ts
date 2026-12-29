// CONTENT LOCALES
import { adaptContentMap } from '#lib/i18n/contentRecords.js'
// ADDRESS
import { pruneInheritedStreets } from '#lib/addresses/overviewOverrides.js'
import { addressSourceCoordinates } from '#lib/addresses/sourceCoordinates.js'
import {
  ADDRESS_LOCALES,
  FeatureAddressSchema,
  getAddressDisplay,
} from '#lib/addresses/featureAddress.js'
// DOMAIN
import { resolveFeatureLocation } from './resolve'
// TYPES
import type { FeatureLocationOverrides, LocationFacts } from './model'
import type {
  FeatureDBPartial,
  FeatureI18nPartial,
} from '#lib/db/zod/schema/feature.types.js'

/** Materialize accepted baseline and Organisation corrections into queryable Feature fields.
 * @param input Independently accepted baseline groups, corrections and current Feature-specific data.
 * @returns Effective projection and ordered phone values; role-specific descriptions are retained.
 */
export function materializeEffectiveLocation(input: {
  fieldGroup?: 'facts' | 'location'
  inheritPlacement?: boolean
  facts: LocationFacts
  locationFacts: LocationFacts
  overrides: FeatureLocationOverrides
  data: FeatureDBPartial
  i18n: Record<string, FeatureI18nPartial>
}): {
  data: FeatureDBPartial
  i18n: Record<string, FeatureI18nPartial>
  phones?: string[]
} {
  const effective = resolveFeatureLocation(
    input.facts,
    input.locationFacts.location,
    input.overrides,
  )
  if (!effective.location) throw new Error('A Feature requires Location coordinates')
  const retainedAddress = FeatureAddressSchema.safeParse(
    input.data.addressMeta?.address,
  )
  const independentPlacement =
    retainedAddress.success &&
    Boolean(retainedAddress.data.association) &&
    (!input.inheritPlacement || retainedAddress.data.association?.mode === 'manual')
  const address =
    independentPlacement && retainedAddress.success
      ? retainedAddress.data.association?.mode === 'linked'
        ? pruneInheritedStreets(retainedAddress.data, effective.location.address)
        : retainedAddress.data
      : FeatureAddressSchema.parse({
          ...(input.inheritPlacement && retainedAddress.success
            ? retainedAddress.data
            : {}),
          version: 1,
          ...(input.data.addressMeta?.address?.locationDisplayMode === undefined
            ? {}
            : {
                locationDisplayMode:
                  input.data.addressMeta?.address?.locationDisplayMode,
              }),
          source: effective.location.address,
          coordinates: addressSourceCoordinates(effective.location.address),
          matchStatus: effective.location.address.status,
          overrides: {},
        })
  const i18n = adaptContentMap(structuredClone(input.i18n))
  const names = adaptContentMap(effective.names)
  if (input.fieldGroup !== 'location')
    for (const locale of new Set([...Object.keys(i18n), ...Object.keys(names)])) {
      const title = names[locale]
      if (title === undefined && !i18n[locale]) continue
      i18n[locale] = { ...i18n[locale], title: title ?? '', titleGen: false }
    }
  if (input.fieldGroup !== 'facts')
    for (const locale of Object.keys(i18n).filter(locale => locale in ADDRESS_LOCALES))
      i18n[locale] = {
        ...i18n[locale],
        displayAddress: getAddressDisplay(
          address,
          locale as keyof typeof ADDRESS_LOCALES,
          [],
          input.facts.entity?.kind,
          independentPlacement && input.data.geometry?.type === 'Point'
            ? input.data.geometry.coordinates
            : effective.location.geometry.coordinates,
        ),
        displayAddressGen:
          address.overrides[ADDRESS_LOCALES[locale as keyof typeof ADDRESS_LOCALES]]
            ?.formattedAddress === undefined &&
          address.source.displayOverrides?.[
            ADDRESS_LOCALES[locale as keyof typeof ADDRESS_LOCALES]
          ] === undefined,
        addressProperties: {},
      }
  return {
    data:
      input.fieldGroup === 'facts'
        ? input.data
        : {
            ...input.data,
            geometry: independentPlacement
              ? (input.data.geometry ?? effective.location.geometry)
              : effective.location.geometry,
            addressMeta: { ...input.data.addressMeta, address },
          },
    i18n,
    phones: input.fieldGroup === 'location' ? undefined : (effective.phoneNumber ?? []),
  }
}
