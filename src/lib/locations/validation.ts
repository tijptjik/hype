import { IdentityCatalogueContentSchema } from './identityCatalogue'
import { LocalizedCurationTextSchema } from './curationIdentity'
import { AccessibilitySchema } from './accessibility'
// AUTHORED CONTENT LOCALES
import {
  contentLocaleMap,
  contentStorageTag,
  adaptContentMap,
} from '#lib/i18n/contentRecords.js'
import { AddressCorrectionSchema } from './placement'
// VALIDATION
import { z } from 'zod'
import { LocationEntitySchema } from './factsDetails'
import { LocationFootprintSchema } from './footprint'
import { OperatingStatusSchema, BuildingStatusSchema } from './lifecycle'
import { LocalLocationAddressSchema } from '#lib/addresses/localLocationAddress.js'
import { AddressDivisionOverridesSchema } from '#lib/addresses/divisions.js'
// TYPES
import type {
  FeatureLocationOverrides,
  LocationFacts,
  LocationPosition,
  LocationOverride,
} from './model'
import type { LocationKind } from './kinds'

const names = z.record(z.string(), z.string())
/** Bounded name fields before the writer resolves the effective Location kind. */
export const LocationNameFieldsSchema = contentLocaleMap(z.string().trim().max(1000))
  .transform(value => adaptContentMap(value, contentStorageTag))
  .refine(value => Object.keys(value).length <= 100, 'Keep no more than 100 languages')

/** Complete authored name set; absent locales are explicitly removed by the correction writer. */
export const LocationNamesEditSchema = LocationNameFieldsSchema.refine(
  value => Object.keys(value).length > 0 && Object.values(value).every(Boolean),
  'Keep at least one name and fill each selected language',
)
const buildingNames = LocationNameFieldsSchema.transform(value =>
  Object.fromEntries(Object.entries(value).filter(([, name]) => name)),
)

/** Select the name rules for a Location edit.
 * @param kind Effective kind after applying any classification change.
 * @returns A validator that omits blank building translations and permits an unnamed building.
 */
export function locationNamesEditSchema(
  kind: LocationKind,
): z.ZodType<Record<string, string>> {
  return kind === 'building' ? buildingNames : LocationNamesEditSchema
}
const brands = z.array(
  z.strictObject({
    identifiers: names,
    names,
    logo: z
      .string()
      .regex(/^\/api\/identity-catalogue\/logos\/[a-f0-9-]+$/)
      .nullable()
      .optional(),
  }),
)
const location = z.strictObject({
  geometry: z.strictObject({
    type: z.literal('Point'),
    coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
  }),
  address: z
    .strictObject({
      divisionOverrides: AddressDivisionOverridesSchema.optional(),
      status: z.enum(['resolved', 'unresolved']),
      authored: LocalLocationAddressSchema.optional(),
      canonical: z
        .strictObject({
          addressId: z.string().min(1),
          revisionId: z.string().min(1),
          content: LocalLocationAddressSchema,
        })
        .optional(),
      address2dId: z.string().min(1).nullable(),
      address3dId: z.string().min(1).nullable(),
      address3dUnitId: z.string().min(1).nullable(),
      snapshotId: z.string().min(1).nullable(),
      rawSource: z.record(z.string(), z.unknown()),
      fallbackDisplay: names,
      displayOverrides: names.optional(),
    })
    .refine(
      address =>
        !address.authored ||
        (address.status === 'unresolved' &&
          !address.address2dId &&
          !address.address3dId &&
          !address.address3dUnitId &&
          !address.snapshotId &&
          !Object.keys(address.rawSource).length),
      'Authored addresses cannot claim canonical publication evidence',
    )
    .refine(
      address =>
        address.status !== 'resolved' ||
        (address.snapshotId !== null &&
          Boolean(
            address.address2dId || address.address3dId || address.address3dUnitId,
          )),
      'Resolved addresses require canonical identity and a pinned snapshot',
    ),
}) satisfies z.ZodType<LocationPosition>

/**
 * Construct the three-state override validator without collapsing clear into inherit.
 * @param valueSchema Validator for a whole replacement value.
 * @returns Validator for inherit, clear or a validated replacement.
 */
function override<T>(valueSchema: z.ZodType<T>): z.ZodType<LocationOverride<T>> {
  return z.discriminatedUnion('mode', [
    z.strictObject({ mode: z.literal('inherit') }),
    z.strictObject({ mode: z.literal('clear') }),
    z.strictObject({ mode: z.literal('override'), value: valueSchema }),
  ])
}

/** Validated display projection; factsSnapshot owns the discriminated storage envelope. */
export const LocationFactsSchema = z.strictObject({
  group: IdentityCatalogueContentSchema.extend({
    id: z.string(),
    kind: z.literal('group'),
    version: z.number().int().positive(),
  }).optional(),
  footprint: LocationFootprintSchema.nullable().optional(),
  entity: LocationEntitySchema.optional(),
  confirmedUnnamed: z.boolean().optional(),
  operatingStatus: OperatingStatusSchema.nullable().optional(),
  buildingStatus: BuildingStatusSchema.nullable().optional(),
  successorLocationId: z.string().trim().min(1).max(200).nullable().optional(),
  branch: LocalizedCurationTextSchema.optional(),
  format: LocalizedCurationTextSchema.optional(),
  branchId: z.string().max(200).optional(),
  groupId: z.string().min(1).nullable().optional(),
  brandId: z.string().min(1).nullable().optional(),
  names,
  phoneNumber: z.array(z.string()),
  emails: z
    .array(
      z.strictObject({
        address: z.string().trim().max(254).email(),
        label: z
          .string()
          .trim()
          .max(80)
          .regex(/^[^\r\n]*$/)
          .transform(label => label || undefined)
          .optional(),
      }),
    )
    .max(30)
    .refine(
      rows => new Set(rows.map(row => row.address.toLowerCase())).size === rows.length,
      'Enter each email address only once',
    )
    .optional(),
  websites: z
    .array(
      z
        .string()
        .url()
        .refine(value => {
          const url = new URL(value)
          return (
            ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password
          )
        }),
    )
    .max(30)
    .optional(),
  socials: z
    .record(
      z.string().max(50),
      z
        .string()
        .url()
        .refine(value => {
          const url = new URL(value)
          return (
            ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password
          )
        }),
    )
    .optional(),
  accessibility: AccessibilitySchema.nullable().optional(),
  brands,
  location,
}) satisfies z.ZodType<LocationFacts>

export const FeatureLocationOverridesSchema = z.strictObject({
  branch: override(LocalizedCurationTextSchema).optional(),
  format: override(LocalizedCurationTextSchema).optional(),
  branchId: override(z.string().max(200)).optional(),
  groupId: override(z.string().min(1)).optional(),
  brandId: override(z.string().min(1)).optional(),
  freshness: z
    .record(
      z.string(),
      z.strictObject({ mode: z.enum(['retain', 'follow']), original: z.unknown() }),
    )
    .optional(),
  emails: override(LocationFactsSchema.shape.emails.unwrap()).optional(),
  websites: override(LocationFactsSchema.shape.websites.unwrap()).optional(),
  socials: override(LocationFactsSchema.shape.socials.unwrap()).optional(),
  accessibility: override(AccessibilitySchema).optional(),
  address: AddressCorrectionSchema.optional(),
  confirmedUnnamed: override(z.boolean()).optional(),
  footprint: override(LocationFootprintSchema).optional(),
  operatingStatus: z
    .discriminatedUnion('mode', [
      z.strictObject({ mode: z.literal('inherit') }),
      z.strictObject({
        mode: z.literal('override'),
        value: OperatingStatusSchema.nullable(),
      }),
    ])
    .optional(),
  buildingStatus: z
    .discriminatedUnion('mode', [
      z.strictObject({ mode: z.literal('inherit') }),
      z.strictObject({
        mode: z.literal('override'),
        value: BuildingStatusSchema.nullable(),
      }),
    ])
    .optional(),
  successorLocationId: z
    .discriminatedUnion('mode', [
      z.strictObject({ mode: z.literal('inherit') }),
      z.strictObject({
        mode: z.literal('override'),
        value: z.string().trim().min(1).max(200).nullable(),
      }),
    ])
    .optional(),
  names: z.record(z.string(), override(z.string())).optional(),
  phoneNumber: override(z.array(z.string())).optional(),
  brands: override(brands).optional(),
  location: z
    .discriminatedUnion('mode', [
      z.strictObject({ mode: z.literal('inherit') }),
      z.strictObject({ mode: z.literal('clear') }),
      z.strictObject({
        mode: z.literal('override'),
        value: location,
        scope: z.enum(['address', 'geometry']).optional(),
      }),
    ])
    .optional(),
}) satisfies z.ZodType<FeatureLocationOverrides>
