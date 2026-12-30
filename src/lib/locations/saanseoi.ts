// VALIDATION
import { z } from 'zod'
import { LocationFactsSchema } from './validation'
import { mapOperatingStatus } from './lifecycle'
import { normalizeHongKongPhoneNumber } from '#lib/utils/phone-property.js'
// TYPES
import type { LocationFacts } from './model'

const identifier = z.string().min(1)
const optionalId = identifier.nullable()
/** Adapt publisher URL lists to named HYPE contacts without dropping same-site accounts.
 * @param urls Validated public HTTP(S) URLs. @returns Stable host-labelled contacts.
 * @remarks Original arrays remain unchanged in retained source evidence.
 */
function projectSocialUrls(urls: string[]): Record<string, string> {
  const contacts: Record<string, string> = {}
  for (const url of urls) {
    const host = new URL(url).hostname.replace(/^www\./, '').slice(0, 40)
    let key = host
    let index = 2
    while (Object.hasOwn(contacts, key)) key = `${host}:${index++}`
    contacts[key] = url
  }
  return contacts
}

// Both the discovery detail and the pinned collection publish arrays of public contacts.
export const placeContactFields = {
  emails: z
    .array(z.string())
    .nullish()
    .transform(values => values?.map(address => ({ address })))
    .pipe(LocationFactsSchema.shape.emails)
    .catch(undefined),
  websites: LocationFactsSchema.shape.websites
    .nullable()
    .transform(value => value ?? undefined),
  socials: z
    .union([
      LocationFactsSchema.shape.socials,
      LocationFactsSchema.shape.websites.unwrap().transform(projectSocialUrls),
    ])
    .nullable()
    .transform(value => value ?? undefined),
}

const recordSchema = z.object({
  type: z.literal('places'),
  id: identifier,
  attributes: z.object({
    geometry: LocationFactsSchema.shape.location.shape.geometry,
    snapshotId: identifier,
    resourceReleaseId: identifier,
    addressSnapshotId: optionalId,
    address2dId: optionalId,
    address3dId: optionalId,
    address3dUnitId: optionalId,
    phones: z.array(z.string()).nullable(),
    ...placeContactFields,
    accessibility: LocationFactsSchema.shape.accessibility,
    operatingStatus: z.string().nullable().optional(),
    identifiers: z.object({ wikidata: z.object({ brandId: identifier }) }).nullable(),
    i18n: z.record(
      z.string(),
      z.object({
        name: z.string().nullable(),
        brandName: z.string().nullable(),
        freeformAddress: z.string().nullable().optional(),
      }),
    ),
  }),
})
const metaSchema = z.object({
  apiReleaseSet: identifier,
  resolvedApiVersion: identifier,
  schemaVersion: identifier,
})

export type SaanSeoiPlaceProjection = {
  ssId: string
  apiVersion: string
  releaseId: string
  snapshotId: string
  facts: LocationFacts
  rawSource: Record<string, unknown>
  issues: Array<
    | { kind: 'invalidPhone'; index: number; value: string }
    | { kind: 'addressRecordsPending' }
  >
}

/**
 * Project one full-profile canonical collection record from a pinned publication.
 * @param resource Full JSON:API Location resource, retained unchanged as source evidence.
 * @param meta Collection metadata, including the publication and schema version.
 * @param pin Expected publication and Location snapshot from the sync checkpoint.
 * @returns Location facts plus explicit phone/address omissions and original source rawSource.
 * @remarks The legacy detail/search endpoints are latest-only. Use the collection's
 * releaseSet selector, profile=full and all supported locales for reproducible reads.
 * Address references remain unresolved until their pinned structured records are loaded.
 */
export function projectSaanSeoiPlace(
  resource: unknown,
  meta: unknown,
  pin: { apiReleaseSet: string; snapshotId: string },
): SaanSeoiPlaceProjection {
  const parsed = recordSchema.parse(resource)
  const publication = metaSchema.parse(meta)
  if (
    publication.apiReleaseSet !== pin.apiReleaseSet ||
    parsed.attributes.snapshotId !== pin.snapshotId
  ) {
    throw new Error('Location publication does not match the selected checkpoint')
  }
  const source = parsed.attributes
  const names: Record<string, string> = {}
  const brandNames: Record<string, string> = {}
  const fallbackDisplay: Record<string, string> = {}
  // Preserve each localized value; never choose an arbitrary locale as the identity.
  for (const [locale, translation] of Object.entries(source.i18n)) {
    if (translation.name !== null) names[locale] = translation.name
    if (translation.brandName !== null) brandNames[locale] = translation.brandName
    if (translation.freeformAddress != null)
      fallbackDisplay[locale] = translation.freeformAddress
  }
  const issues: SaanSeoiPlaceProjection['issues'] = []
  const phoneNumber: string[] = []
  for (const [index, value] of (source.phones ?? []).entries()) {
    const normalized = normalizeHongKongPhoneNumber(value)
    if (normalized) phoneNumber.push(normalized)
    else issues.push({ kind: 'invalidPhone', index, value })
  }
  const brandId = source.identifiers?.wikidata.brandId
  const brands =
    brandId || Object.keys(brandNames).length
      ? [{ identifiers: brandId ? { wikidata: brandId } : {}, names: brandNames }]
      : []
  if (source.address2dId || source.address3dId || source.address3dUnitId)
    issues.push({ kind: 'addressRecordsPending' })
  return {
    ssId: parsed.id,
    apiVersion: publication.resolvedApiVersion,
    releaseId: source.resourceReleaseId,
    snapshotId: source.snapshotId,
    facts: LocationFactsSchema.parse({
      names,
      phoneNumber,
      ...(source.emails !== undefined ? { emails: source.emails } : {}),
      ...(source.websites !== undefined ? { websites: source.websites } : {}),
      ...(source.socials !== undefined ? { socials: source.socials } : {}),
      ...(source.accessibility !== undefined
        ? { accessibility: source.accessibility }
        : {}),
      brands,
      ...(mapOperatingStatus(source.operatingStatus)
        ? { operatingStatus: mapOperatingStatus(source.operatingStatus) }
        : {}),
      location: {
        geometry: source.geometry,
        address: {
          status: 'unresolved',
          address2dId: source.address2dId,
          address3dId: source.address3dId,
          address3dUnitId: source.address3dUnitId,
          snapshotId: source.addressSnapshotId,
          rawSource: {},
          fallbackDisplay,
        },
      },
    }),
    rawSource: {
      resource: z.record(z.string(), z.unknown()).parse(resource),
      meta: z.record(z.string(), z.unknown()).parse(meta),
    },
    issues,
  }
}
