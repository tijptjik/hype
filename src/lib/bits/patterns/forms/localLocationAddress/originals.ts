// SVELTE
import { getContext, setContext } from 'svelte'
// ADDRESS
import {
  ADDRESS_LOCALES,
  emptyFeatureAddress,
  getAddressDisplay,
  type FeatureAddress,
} from '#lib/addresses/featureAddress.js'
import { addressComponentValue } from '#lib/addresses/presentation.js'
import {
  showsAddressOverride,
  type AddressOverrideFields,
} from '#lib/addresses/overviewOverrides.js'
// TYPES
import type { EditableAddressField } from '#lib/addresses/addressExpressions.js'
import type { AddressDivision } from '#lib/addresses/divisions.js'
import type { LocationPosition } from '#lib/locations/model.js'
import type { Accessibility } from '#lib/locations/accessibility.js'
import type { LocaleKey } from '#lib/types.js'

const key = Symbol('location-originals')
type Origin = {
  shared: boolean
  position?: LocationPosition
  accessibility?: Accessibility | null
  acceptedOnly?: boolean
  addressOwned?: boolean
  fields?: AddressOverrideFields
}
type Source = () => Origin | undefined
/** Register the immediate accepted source for this editor only.
 * @param source Reactive reader. @returns Nothing.
 */
export function setOriginals(source: Source): void {
  setContext(key, source)
}
/** Read the parent editor's evidence without treating authored data as provider data.
 * @returns Scoped source reader or undefined for unrelated forms.
 */
export function getOriginals(): Source | undefined {
  return getContext(key)
}

/** Identify an explicit Feature field independently of its rendered value.
 * @param source Accepted link evidence.
 * @param current Active address.
 * @param locale Display language.
 * @param field Address component.
 * @returns Whether the Feature owns this component.
 */
export function ownsAddressComponent(
  source: Origin | undefined,
  current: FeatureAddress,
  locale: LocaleKey | undefined,
  field: EditableAddressField,
): boolean {
  // The accepted link is authoritative even if a cached form still contains edits.
  if (source?.acceptedOnly)
    return Boolean(
      source.shared &&
        source.position &&
        locale &&
        source.fields?.[ADDRESS_LOCALES[locale]]?.includes(field),
    )
  return Boolean(
    source?.shared &&
      source.position &&
      locale &&
      showsAddressOverride(source.fields ?? {}, current, field, [
        { tag: ADDRESS_LOCALES[locale] },
      ]),
  )
}

/** Compare only explicit display choices. A derived label changing with the street is not an independent edit.
 * @param source Accepted evidence. @param current Active envelope. @param locale Language. @param field Component under review.
 * @param divisions Resolved geography. @param kind Location kind. @returns Supplied text, when available.
 */
export function addressOriginal(
  source: Origin | undefined,
  current: FeatureAddress,
  locale: LocaleKey | undefined,
  field: EditableAddressField,
  divisions: AddressDivision[] = [],
  kind?: string,
): string | undefined {
  if (!source?.position || !locale) return
  const tag = ADDRESS_LOCALES[locale]
  const before = {
    ...emptyFeatureAddress(),
    source: source.position.address,
    locationDisplayMode: current.locationDisplayMode,
  }
  if (
    source.shared &&
    (source.acceptedOnly || !source.addressOwned) &&
    !ownsAddressComponent(source, current, locale, field)
  )
    return
  if (field === 'formattedAddress') {
    if (
      !source.addressOwned &&
      !current.overrides[tag]?.formattedAddress &&
      !current.source.displayOverrides?.[tag]
    )
      return
    return getAddressDisplay(
      before,
      locale,
      divisions,
      kind,
      source.position.geometry.coordinates,
    )
  }
  return addressComponentValue(before, locale, field)
}
