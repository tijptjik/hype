// TYPES
import type { FeatureAddress } from '#lib/addresses/featureAddress.js'
import type { LocationResource } from './resource'

/** Compose a building part's display location from its explicit parent.
 * @param place Location profile with authorized parent context.
 * @returns Localized display text; existing authored address text takes precedence.
 */
export function buildingPartDisplay(place: LocationResource): Record<string, string> {
  const existing = place.facts?.location.address.fallbackDisplay ?? {}
  if (place.kind !== 'building_part' || !place.parentLocation || !place.facts)
    return existing
  return partDisplay(place.facts.names, place.parentLocation, existing)
}

type Parent = NonNullable<LocationResource['parentLocation']>

/** Compose localized room, floor and building labels while retaining explicit labels. */
function partDisplay(
  names: Record<string, string | null>,
  parent: Parent,
  existing: Record<string, string>,
): Record<string, string> {
  const locales = new Set([
    ...Object.keys(names),
    ...Object.keys(parent.names),
    ...Object.keys(parent.displayAddress),
  ])
  const derived = Object.fromEntries(
    [...locales].flatMap(locale => {
      const part = names[locale] || names.en
      const address =
        parent.displayAddress[locale] ||
        parent.names[locale] ||
        parent.displayAddress.en ||
        parent.names.en
      const subdivision =
        parent.subdivisionNames?.[locale] || parent.subdivisionNames?.en
      return part && address
        ? [[locale, [part, subdivision, address].filter(Boolean).join(', ')]]
        : []
    }),
  )
  return {
    ...derived,
    ...Object.fromEntries(
      Object.entries(existing).filter(([, value]) => value?.trim()),
    ),
  }
}

/** Present a part's own address with structured building evidence when it has no address source.
 * @param address Retained address. @param names Part names. @param parent Unique authorized parent.
 * @returns A display copy with the original room identity and available street components.
 */
export function buildingPartAddress(
  address: FeatureAddress,
  names: Record<string, string | null>,
  parent: Parent,
): FeatureAddress {
  const source = address.source
  const inherited =
    !source.authored &&
    !source.canonical &&
    !source.rawSource.data &&
    source.status === 'unresolved'
      ? parent.addressContent
      : undefined
  const display = partDisplay(names, parent, source.fallbackDisplay)
  return {
    ...address,
    source: {
      ...source,
      ...(inherited
        ? {
            authored: inherited,
            displayOverrides: { ...display, ...source.displayOverrides },
          }
        : {}),
      fallbackDisplay: display,
    },
  }
}
