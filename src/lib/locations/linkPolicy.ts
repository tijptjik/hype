// VALIDATION
import { z } from 'zod'
// DOMAIN
import {
  locationRulesForOrigin,
  LocationChangeRulesSchema,
  LocationActionSchema,
} from './model'
import { equalLocationValue } from './baseline'
import { addressContent, unitContent } from './adoption'
import { canonicalLocationNames } from './canonicalNames'
// TYPES
import type {
  FeatureLocationOverrides,
  LocationFacts,
  ProjectLocationPolicy,
  LocationPosition,
} from './model'

// TABLE OF CONTENTS
// 1. Sparse link choices and inherited rules
// 2. Scoped customization retention

const choices = z
  .strictObject({
    establishment: LocationActionSchema.optional(),
    communications: LocationActionSchema.optional(),
    address: LocationActionSchema.optional(),
    unit: LocationActionSchema.optional(),
    coordinates: LocationChangeRulesSchema.shape.coordinates.optional(),
    relocation: LocationActionSchema.optional(),
    acceptMissing: z.boolean().optional(),
    // Strip retired choices before counting overrides, including explicit false.
    acceptUnresolved: z.boolean().optional(),
  })
  .transform(({ acceptUnresolved: _legacy, ...active }) => active)
export const LinkPolicySchema = z.strictObject({
  community: choices.optional(),
  saanseoi: choices.optional(),
})
export const LinkPolicyEditSchema = z.strictObject({
  expectedRevision: z.string().min(1),
  custom: LinkPolicySchema,
})
export type LinkPolicyEdit = z.infer<typeof LinkPolicyEditSchema>
export type LinkPolicy = z.infer<typeof LinkPolicySchema>
export type LinkChoices = z.infer<typeof choices>
export type LinkOrigin = keyof LinkPolicy

/** Remove empty columns without losing explicit false or choices equal to the parent.
 * @param input Stored or submitted rules. @returns Validated sparse choices.
 */
export function linkPolicy(input: unknown): LinkPolicy {
  const rules = LinkPolicySchema.parse(input ?? {})
  for (const origin of ['community', 'saanseoi'] as const) {
    if (!Object.keys(rules[origin] ?? {}).length) delete rules[origin]
  }
  return rules
}

/** Resolve both columns separately, even if their parent uses the same source settings.
 * @param parent Current inherited rules. @param custom Link choices.
 * @returns Adoption policy. Retention is enforced separately on the customized values.
 */
export function adoptionPolicy(
  parent: ProjectLocationPolicy,
  custom: LinkPolicy,
): ProjectLocationPolicy {
  if (!custom.community && !custom.saanseoi) return parent
  const column = (origin: LinkOrigin) => {
    const base = locationRulesForOrigin(parent, origin)
    const choice = custom[origin] ?? {}
    return {
      address: choice.address ?? base.address,
      unit: choice.unit ?? base.unit,
      establishment: choice.establishment ?? base.establishment,
      communications: choice.communications ?? base.communications ?? 'follow',
      coordinates: choice.coordinates ?? base.coordinates,
      relocation: choice.relocation ?? base.relocation,
      acceptMissing: choice.acceptMissing ?? base.acceptMissing,
    }
  }
  return {
    ...parent,
    ...column('saanseoi'),
    sameSources: false,
    community: column('community'),
  }
}

const contacts = [
  'phoneNumber',
  'emails',
  'websites',
  'socials',
  'accessibility',
] as const
const identity = [
  'brands',
  'branch',
  'branchId',
  'groupId',
  'brandId',
  'format',
  'confirmedUnnamed',
  'footprint',
] as const
/**
 * Keep ignored source values beneath any local customization when a revision advances.
 * @param before Accepted source values. @param incoming Latest evidence. @param rules Effective column.
 * @returns Projected facts, sparse storage pins and any unsafe unit combination.
 */
export function projectIncoming(
  before: LocationFacts,
  incoming: LocationFacts,
  rules: LinkChoices,
): {
  facts: LocationFacts
  retainedFacts: Record<string, unknown>
  retainedPosition: Record<string, unknown>
  incompatible: boolean
} {
  const facts = structuredClone(incoming)
  const retainedFacts: Record<string, unknown> = {}
  const retainedPosition: Record<string, unknown> = {}
  for (const field of [...contacts, ...identity, 'names', 'group', 'entity'] as const) {
    const rule = contacts.some(key => key === field)
      ? rules.communications
      : rules.establishment
    if (rule !== 'fixed' || equalLocationValue(before[field], incoming[field])) continue
    retainedFacts[field] = { value: before[field] }
    Object.assign(facts, { [field]: before[field] })
  }
  const old = before.location
  const next = facts.location
  if (rules.coordinates?.mode === 'fixed') next.geometry = old.geometry
  const street = rules.address === 'fixed'
  const unit = rules.unit === 'fixed'
  let incompatible = false
  if (street) next.address = structuredClone(old.address)
  if (street !== unit) {
    const other = unit ? old.address : incoming.location.address
    if (!equalLocationValue(unitContent(next.address), unitContent(other))) {
      // A published unit cannot safely be moved between different address inventories.
      if (next.address.authored && other.authored) {
        next.address.authored.unit = other.authored.unit
        next.address.authored.unitI18n = other.authored.unitI18n
      } else if (
        equalLocationValue(
          addressContent(old.address),
          addressContent(incoming.location.address),
        )
      ) {
        next.address = other
      } else {
        next.address = old.address
        incompatible = true
      }
    }
  }
  if (!equalLocationValue(next, incoming.location))
    retainedPosition.location = { value: next }
  return { facts, retainedFacts, retainedPosition, incompatible }
}

/** Report actual customizations independently of the destination of future edits.
 * @param edits Accepted link values. @param baseline Previously accepted shared position.
 * @returns Customized sections, including explicit clears.
 */
export function customizedSections(
  edits: FeatureLocationOverrides,
  baseline?: LocationPosition,
): (keyof LinkChoices)[] {
  const sections: (keyof LinkChoices)[] = []
  const owns = (key: (typeof contacts)[number] | (typeof identity)[number]) =>
    edits[key] && edits[key]?.mode !== 'inherit'
  if (
    identity.some(owns) ||
    Object.values(edits.names ?? {}).some(item => item.mode !== 'inherit')
  )
    sections.push('establishment')
  if (contacts.some(owns)) sections.push('communications')
  if (edits.address)
    for (const row of Object.values(edits.address.fields)) {
      for (const key of Object.keys(row)) {
        const section = ['unitExpression', 'floorExpression', 'unitPortion'].includes(
          key,
        )
          ? 'unit'
          : 'address'
        if (!sections.includes(section)) sections.push(section)
      }
    }
  const position = edits.location
  if (position?.mode === 'override') {
    if (position.scope !== 'address') sections.push('coordinates')
    if (position.scope !== 'geometry') {
      const address = position.value.address
      const unit =
        !baseline ||
        !equalLocationValue(unitContent(address), unitContent(baseline.address))
      if (
        !baseline ||
        !unit ||
        !equalLocationValue(addressContent(address), addressContent(baseline.address))
      )
        sections.push('address')
      if (unit) sections.push('unit')
    }
  }
  return [...new Set(sections)]
}

/** Retire only explicitly opted-in customizations on changed evidence, never the Organisation head.
 * @param edits Accepted customizations. @param before Prior source including independent position pin.
 * @param after New source. @param rules Effective rules for the actual origin, including proposed Review decisions.
 * @param fields Changed fields eligible for this transaction.
 * @returns Per-link projection and whether incompatible unit evidence requires review.
 */
export function incomingOverrides(
  edits: FeatureLocationOverrides,
  before: LocationFacts,
  after: LocationFacts,
  rules: LinkChoices = {},
  fields?: string[],
): { overrides: FeatureLocationOverrides; incompatible: boolean } {
  const overrides = structuredClone(edits)
  const eligible = (field: string) => !fields || fields.includes(field)
  const changed = (field: keyof LocationFacts) =>
    eligible(field) && !equalLocationValue(before[field], after[field])
  const release = (key: keyof FeatureLocationOverrides) => {
    delete overrides[key]
    if (overrides.freshness) delete overrides.freshness[key]
  }
  for (const field of [...contacts, ...identity]) {
    const rule = contacts.some(key => key === field)
      ? rules.communications
      : rules.establishment
    if (!changed(field)) continue
    if (rule === 'replace' || rule === 'review') release(field)
    else if (rule === 'follow' && overrides.freshness) delete overrides.freshness[field]
  }
  if (changed('names') && overrides.names) {
    if (rules.establishment === 'replace' || rules.establishment === 'review') {
      const prior = canonicalLocationNames(before.names),
        next = canonicalLocationNames(after.names)
      overrides.names = canonicalLocationNames(overrides.names)
      for (const tag of Object.keys(overrides.names))
        if (prior[tag] !== next[tag]) delete overrides.names[tag]
      if (!Object.keys(overrides.names).length) release('names')
    }
    if (rules.establishment && overrides.freshness) delete overrides.freshness.names
  }
  const placement = overrides.location
  if (!changed('location') || placement?.mode !== 'override')
    return { overrides, incompatible: false }
  const old = before.location,
    next = after.location,
    local = placement.value
  const held = customizedSections(overrides, old)
  const retain = (key: 'unit' | 'address' | 'coordinates', different: boolean) => {
    const rule = key === 'coordinates' ? rules.coordinates?.mode : rules[key]
    return (
      held.includes(key) && (!different || (rule !== 'replace' && rule !== 'review'))
    )
  }
  const geometry = retain(
    'coordinates',
    !equalLocationValue(old.geometry, next.geometry),
  )
  const street = retain(
    'address',
    !equalLocationValue(addressContent(old.address), addressContent(next.address)),
  )
  const unit = retain(
    'unit',
    !equalLocationValue(unitContent(old.address), unitContent(next.address)),
  )
  const address = structuredClone(street ? local.address : next.address)
  if (street !== unit) {
    const other = unit ? local.address : next.address
    if (!equalLocationValue(unitContent(address), unitContent(other))) {
      // Never splice a published unit into a different inventory or manufacture publisher evidence.
      if (!address.authored || !other.authored) return { overrides, incompatible: true }
      address.authored.unit = other.authored.unit
      address.authored.unitI18n = other.authored.unitI18n
    }
  }
  release('location')
  if (street || unit || geometry)
    overrides.location = {
      mode: 'override',
      value: { address, geometry: geometry ? local.geometry : next.geometry },
      ...(!geometry
        ? { scope: 'address' as const }
        : !street && !unit
          ? { scope: 'geometry' as const }
          : {}),
    }
  return { overrides, incompatible: false }
}
