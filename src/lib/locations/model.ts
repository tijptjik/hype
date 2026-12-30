// VALIDATION
import { z } from 'zod'
import type { LocationEntity } from './factsDetails'
import type { LocationFootprint } from './footprint'
import type { OperatingStatus, BuildingStatus } from './lifecycle'
import type { LocalLocationAddress } from '#lib/addresses/localLocationAddress.js'

/** Explicit clear differs from inheritance, including for empty arrays and locales. */
export type LocationOverride<T> =
  { mode: 'inherit' } | { mode: 'override'; value: T } | { mode: 'clear' }

export type LocationBrand = {
  logo?: string | null
  identifiers: Record<string, string>
  names: Record<string, string>
}

/** Publication-pinned references; address records retain SaanSeoi's own schema. */
export type LocationAddress = {
  /** Local hood/locality selections; administrative and landform memberships remain marker-derived. */
  divisionOverrides?: import('#lib/addresses/divisions.js').AddressDivisionOverrides
  /** Locally authored SaanSeoi content; never a claim of upstream publication. */
  authored?: LocalLocationAddress
  /** Immutable retained publisher content; never locally authored. */
  canonical?: { addressId: string; revisionId: string; content: LocalLocationAddress }
  status: 'resolved' | 'unresolved'
  address2dId: string | null
  address3dId: string | null
  address3dUnitId: string | null
  snapshotId: string | null
  rawSource: Record<string, unknown>
  fallbackDisplay: Record<string, string>
  /** Explicit complete labels in an effective local projection; empty strings suppress display. */
  displayOverrides?: Record<string, string>
}

/** Location is adopted atomically so a new unit cannot inherit an old building. */
export type LocationPosition = {
  geometry: { type: 'Point'; coordinates: [number, number] }
  address: LocationAddress
}

/** Public Location contacts are independent of account identities. */
export type PublicEmail = { address: string; label?: string }

/** Normalized Feature display projection; persisted revisions use LocationFactsSnapshot. */
export type LocationFacts = {
  /** Curated corporate affiliation resolved from an accepted catalogue version. */
  group?: import('./identityCatalogue').IdentityCatalogueRecord

  /** Optional area geometry; the Location point remains the map anchor. */
  footprint?: LocationFootprint | null
  /** Additional typed facts survive editing without becoming generic Feature properties. */
  entity?: LocationEntity
  /** Explicit confirmation that a building has no name; omission means unreviewed. */
  confirmedUnnamed?: boolean
  /** Absent in legacy snapshots means unknown; never rewrite immutable history. */
  operatingStatus?: OperatingStatus | null
  buildingStatus?: BuildingStatus | null
  /** Explicit successor or relocated branch; prior names/addresses remain in immutable revisions. */
  successorLocationId?: string | null
  /** Hype-authored establishment branch designation; absent upstream. */
  branch?: Record<string, string>
  format?: Record<string, string>
  branchId?: string
  groupId?: string | null
  brandId?: string | null
  names: Record<string, string>
  phoneNumber: string[]
  emails?: PublicEmail[]
  websites?: string[]
  socials?: Record<string, string>
  accessibility?: import('./accessibility').Accessibility | null
  brands: LocationBrand[]
  location: LocationPosition
}

export type FeatureLocationOverrides = {
  /** Explicit consent to supersede an Organisation correction when underlying evidence changes. */
  freshness?: Record<string, { mode: 'retain' | 'follow'; original: unknown }>
  branch?: LocationOverride<Record<string, string>>
  format?: LocationOverride<Record<string, string>>
  branchId?: LocationOverride<string>
  groupId?: LocationOverride<string>
  brandId?: LocationOverride<string>
  emails?: LocationOverride<PublicEmail[]>
  websites?: LocationOverride<string[]>
  socials?: LocationOverride<Record<string, string>>
  accessibility?: LocationOverride<import('./accessibility').Accessibility>

  address?: import('./placement').AddressCorrection
  confirmedUnnamed?: LocationOverride<boolean>
  footprint?: LocationOverride<LocationFootprint>
  operatingStatus?:
    | { mode: 'inherit' }
    | { mode: 'override'; value: OperatingStatus | null }
  buildingStatus?:
    | { mode: 'inherit' }
    | { mode: 'override'; value: BuildingStatus | null }
  successorLocationId?: { mode: 'inherit' } | { mode: 'override'; value: string | null }
  names?: Record<string, LocationOverride<string>>
  phoneNumber?: LocationOverride<string[]>
  brands?: LocationOverride<LocationBrand[]>
  // Legacy replacements without a scope own both components.
  location?: LocationOverride<LocationPosition> & { scope?: 'address' | 'geometry' }
}

export const RelocationPolicySchema = z.enum(['fixed', 'review', 'follow'])
// The legacy Layer column only accepts the original three values.
export const LocationActionSchema = RelocationPolicySchema.or(z.literal('replace'))
export type RelocationPolicy = z.infer<typeof RelocationPolicySchema>
export type LocationAction = z.infer<typeof LocationActionSchema>

/** Source-specific rules retain independent location controls. */
export const LocationChangeRulesSchema = z.strictObject({
  coordinates: z.discriminatedUnion('mode', [
    z.strictObject({ mode: z.literal('fixed') }),
    z.strictObject({ mode: z.literal('replace') }),
    z.strictObject({ mode: z.literal('follow') }),
    z.strictObject({ mode: z.literal('review') }),
    z.strictObject({
      mode: z.literal('withinDistance'),
      maxMetres: z.number().finite().nonnegative(),
    }),
  ]),
  address: LocationActionSchema,
  unit: LocationActionSchema,
  establishment: LocationActionSchema,
  communications: LocationActionSchema.optional(),
  relocation: LocationActionSchema.optional(),
  // Legacy records may contain either flag. Neither matching nor missing values exempt changes from review.
  acceptMissing: z.boolean().optional(),
  acceptUnresolved: z.boolean().optional(),
})
export type LocationChangeRules = z.infer<typeof LocationChangeRulesSchema>

/** Existing root rules remain SaanSeoi rules; community rules are independently configurable. */
export const ProjectLocationPolicySchema = LocationChangeRulesSchema.extend({
  version: z.literal(1),
  // Outgoing staff edits are independent of both incoming source policies.
  defaultSaveDestination: z.enum(['community', 'internal']).optional(),
  discoveryRadiusMetres: z.number().int().min(50).max(1000).optional(),
  sameSources: z.boolean().optional(),
  community: LocationChangeRulesSchema.optional(),
}).transform(
  ({
    acceptUnresolved: _legacy,
    acceptMissing: _missing,
    relocation: _move,
    community,
    ...policy
  }) => {
    if (community) {
      delete community.acceptUnresolved
      delete community.acceptMissing
      delete community.relocation
    }
    return { ...policy, ...(community && { community }) }
  },
)

export type ProjectLocationPolicy = z.infer<typeof ProjectLocationPolicySchema>

/** Community changes follow by default, including empty sections. */
export const DEFAULT_COMMUNITY_LOCATION_RULES: LocationChangeRules = {
  coordinates: { mode: 'follow' },
  address: 'follow',
  unit: 'follow',
  establishment: 'follow',
  communications: 'replace',
}

/** SaanSeoi imports require review except for communications. */
export const DEFAULT_PROJECT_LOCATION_POLICY: ProjectLocationPolicy = {
  version: 1,
  coordinates: { mode: 'review' },
  address: 'review',
  unit: 'review',
  establishment: 'review',
  communications: 'follow',
}

/**
 * Read historical Layer preferences for compatibility. Placement uses source address rules.
 * @param projectPolicy Persisted Project policy; null/absence uses Hype defaults.
 * @param layerPolicy Nullable Layer override; null/absence means inherit.
 * @returns Legacy Layer projection.
 * @remarks Resolving consent never applies a move or reopens a rejected candidate.
 */
export function resolveRelocationPolicy(
  projectPolicy: unknown,
  layerPolicy?: RelocationPolicy | null,
): LocationAction {
  const policy = ProjectLocationPolicySchema.parse(
    projectPolicy ?? DEFAULT_PROJECT_LOCATION_POLICY,
  )
  return layerPolicy == null
    ? policy.address
    : RelocationPolicySchema.parse(layerPolicy)
}

/** Resolve the selected origin without conflating a shared correction with publisher evidence.
 * @param policy Validated effective Organisation/Project policy.
 * @param origin Authenticated revision provenance, never a client-selected bypass.
 * @returns Explicit or inherited source rules, falling back to automatic community adoption.
 */
export function locationRulesForOrigin(
  policy: ProjectLocationPolicy,
  origin: 'saanseoi' | 'community',
): LocationChangeRules {
  return origin === 'community' && !policy.sameSources
    ? (policy.community ?? DEFAULT_COMMUNITY_LOCATION_RULES)
    : policy
}
