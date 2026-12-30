// DOMAIN
import {
  periodAddress,
  type OperatingPeriodEdit,
} from '#lib/locations/operatingPeriod.js'
// SERVICES
import { venueAreas } from './venueArea'
import { commonLevel } from '#lib/locations/venueLevel.js'
import { setFeatureLevels } from '#lib/addresses/addressExpressions.js'
import { operatingPeriods } from './operatingPeriods'
import { readFeatureLocationRevisionMemberships } from './featureLocationRevision'
import { canonicalLocationNames } from '#lib/locations/canonicalNames.js'
import { automaticDivisions } from './automaticAddress'
// DRIZZLE
import { sql, type SQL } from 'drizzle-orm'
// DOMAIN
import { linkPolicy, type LinkPolicyEdit } from '#lib/locations/linkPolicy.js'
import { addressSourceCoordinates } from '#lib/addresses/sourceCoordinates.js'
import { canonicalContentTag } from '#lib/i18n/contentRecords.js'
import { equalLocationValue } from '#lib/locations/baseline.js'
import { equalRevisionValue } from '#lib/revisions/merge.js'
import {
  FeatureLocationOverridesSchema,
  LocationFactsSchema,
} from '#lib/locations/validation.js'
import {
  ADDRESS_LOCALES,
  FeatureAddressSchema,
  getAddressDisplay,
} from '#lib/addresses/featureAddress.js'
import { readLocationFacts } from '#lib/locations/factsSnapshot.js'
import { localIdentityFromAddress } from '#lib/locations/addressIdentity.js'
import { prepareRevisionCheck } from './revisionBatch'
import { readLocationResetSources } from './locationReset'
import { resolveFeatureLocation } from '#lib/locations/resolve.js'
import { readPhoneNumbers } from '#lib/utils/phone-property.js'
// SERVICES
import {
  prepareSharedLocationCorrection,
  readSharedLocationCorrection,
  sharedLocationFacts,
  type PreparedSharedCorrection,
} from './locationShared'
import type { SharedCorrectionPatch } from '#lib/locations/sharedCorrection.js'
import {
  prepareOrganisationLocationWrite,
  readOrganisationLocation,
} from './organisationLocation'
// TYPES
import type { FeatureLocationOverrides } from '#lib/locations/model.js'
import type { Database } from '#lib/types.js'
import type { BatchItem } from 'drizzle-orm/batch'
import type { FeatureRevisionContent } from '#lib/revisions/featureContent.js'
import type { LocationReset } from '#lib/locations/reset.js'
import {
  LocationProfileEditSchema,
  type LocationProfileEdit,
} from '#lib/locations/profileEdit.js'
import type { LocationBrandEdit } from '#lib/locations/brandEdit.js'

/** Normalize empty division metadata only for the position conflict check.
 * @param choice Stored or accepted position choice.
 * @returns Comparable choice, preserving every populated override and scope.
 */
function comparablePosition(choice: FeatureLocationOverrides['location']) {
  if (choice?.mode !== 'override') return choice ?? null
  const { divisionOverrides, ...address } = choice.value.address
  if (divisionOverrides && Object.keys(divisionOverrides).length) return choice
  return { ...choice, value: { ...choice.value, address } }
}

/** Route direct staff form changes by field ownership and prepare one atomic history write.
 * @param db Database. @param input Server-owned ancestry, accepted content and authorized form candidate.
 * @returns Guarded correction writes and a comparison containing only separately authorized differences.
 * @remarks The normal Feature validator still checks all remaining fields; no client can grant itself Organisation correction authority.
 */
export async function prepareFeatureLocationFormCorrection(
  db: Database,
  input: {
    featureId: string
    organisationId: string
    actorId: string
    guard: SQL
    previous: FeatureRevisionContent
    content: FeatureRevisionContent
    policyEdit?: LinkPolicyEdit
    areaEdit?: { expectedRevision: string; areaIds: string[] }
    periodEdit?: OperatingPeriodEdit
    reset?: LocationReset
    names?: Record<string, string>
    fieldModes?: Partial<
      Record<
        | 'names'
        | 'phoneNumber'
        | 'emails'
        | 'websites'
        | 'socials'
        | 'brands'
        | 'location'
        | 'geometry',
        'community' | 'internal'
      >
    >
    authorizeCommunity?: () => Promise<{ canEdit: boolean; superAdmin: boolean }>
    /** Server-resolved default; internal identities never contribute to community curations. */
    defaultFieldMode?: 'community' | 'internal'
    nameMode?: 'inherit' | 'independent'
    nameOverrides?: Record<string, string>
    profileEdit?: LocationProfileEdit
    brandEdit?: LocationBrandEdit
    authorizeOrganisation?: () => Promise<void>
  },
): Promise<{
  queries: BatchItem<'sqlite'>[]
  comparison: FeatureRevisionContent
  authorized: boolean
  preparedSharedCorrections?: PreparedSharedCorrection[]
}> {
  const association = input.content.placement.location
  const comparison = structuredClone(input.previous)
  const queries: BatchItem<'sqlite'>[] = []
  const preparedSharedCorrections: PreparedSharedCorrection[] = []
  if (!association) {
    if (input.areaEdit || input.periodEdit || input.profileEdit || input.policyEdit)
      throw new Error('LOCATION_REQUIRED')
    return { queries, comparison, authorized: false }
  }
  const original = input.previous.placement.location
  if (!original) throw new Error('LOCATION_CHANGED')
  if (
    (input.areaEdit &&
      (input.areaEdit.expectedRevision !== original.associationVersion ||
        association.locationId !== original.locationId)) ||
    (input.periodEdit &&
      (input.periodEdit.expectedRevision !== original.associationVersion ||
        association.locationId !== original.locationId)) ||
    (input.policyEdit &&
      (input.policyEdit.expectedRevision !== original.associationVersion ||
        association.locationId !== original.locationId)) ||
    (input.reset && input.reset.expectedRevision !== original.associationVersion) ||
    (input.brandEdit &&
      input.brandEdit.expectedRevision !== original.associationVersion)
  )
    throw new Error('LOCATION_CHANGED')
  const profileEdit = input.profileEdit
    ? LocationProfileEditSchema.parse(input.profileEdit)
    : undefined
  if (profileEdit && profileEdit.expectedRevision !== original.associationVersion)
    throw new Error('LOCATION_CHANGED')
  let overrides = FeatureLocationOverridesSchema.parse(association.acceptedOverrides)
  if (overrides.names) overrides.names = canonicalLocationNames(overrides.names)
  const beforeOverrides = structuredClone(overrides)
  // Only server-held accepted choices can be contributed without a new field edit.
  const promotion = input.reset?.propagate
  const promote = new Set(promotion?.fields)
  const promoteNames = new Set(promotion?.names.map(tag => canonicalContentTag(tag)))
  if (promotion) {
    for (const key of promote) {
      if (input.reset?.[key]) throw new Error('LOCATION_CHANGED')
      if (key === 'address' || key === 'geometry') {
        const position = beforeOverrides.location
        if (
          input.reset?.location ||
          association.addressRevisionId ||
          association.occupancyRevisionId ||
          position?.mode !== 'override' ||
          (position.scope && position.scope !== key)
        )
          throw new Error('LOCATION_CHANGED')
      } else if (!beforeOverrides[key] || beforeOverrides[key]?.mode === 'inherit')
        throw new Error('LOCATION_CHANGED')
    }
    for (const tag of promoteNames)
      if (
        !beforeOverrides.names?.[tag] ||
        beforeOverrides.names[tag].mode === 'inherit' ||
        input.reset?.names.some(key => canonicalContentTag(key) === tag)
      )
        throw new Error('LOCATION_CHANGED')
  }
  let organisationChanged = false,
    authorized = false
  // Feature-owned geometry and lifecycle flags are not writes to either shared or Organisation facts.
  comparison.placement = structuredClone(input.content.placement)
  comparison.profile.isIntangible = input.content.profile.isIntangible
  // Only the universal phone property creates a linked Location override; WhatsApp and custom phone controls remain Feature-owned.
  for (const id of new Set([
    ...Object.keys(input.previous.properties),
    ...Object.keys(input.content.properties),
  ])) {
    const previous = input.previous.properties[id]
    const after = input.content.properties[id]
    if (
      previous?.selection.definition.key !== 'phoneNumber' &&
      after?.selection.definition.key !== 'phoneNumber'
    )
      continue
    if (
      equalRevisionValue(previous ?? null, after ?? null) &&
      !input.reset?.phoneNumber
    )
      continue
    // Stage a field choice until its internal or community destination is resolved below.
    // The Organisation write below retains its concurrency fence and atomic Feature history.
    const phones = input.reset?.phoneNumber
      ? []
      : readPhoneNumbers(after?.selection.value ?? '')
    if (!phones) throw new Error('INVALID_PHONE_NUMBER')
    overrides.phoneNumber = input.reset?.phoneNumber
      ? { mode: 'inherit' }
      : { mode: 'override', value: phones }
    organisationChanged = true
    if (after && !input.reset?.phoneNumber)
      after.selection.value = JSON.stringify(phones)
    if (after) comparison.properties[id] = structuredClone(after)
    else delete comparison.properties[id]
    authorized = true
  }
  const nameModeChanged =
    input.nameMode &&
    input.nameMode !== (original.acceptancePolicy?.nameMode ?? 'inherit')
  // Changing inheritance requires Organisation authority and uses pinned Location evidence.
  if (nameModeChanged && input.nameMode) {
    if (!input.authorizeOrganisation)
      throw new Error('ORGANISATION_LOCATION_EDIT_FORBIDDEN')
    await input.authorizeOrganisation()
    association.acceptancePolicy = {
      ...association.acceptancePolicy,
      nameMode: input.nameMode,
    }
    if (input.nameMode === 'inherit') {
      const project = await db.get<{ projectId: string }>(
        sql`SELECT projectId FROM feature WHERE id=${input.featureId}`,
      )
      if (!project) throw new Error('LOCATION_SOURCE_UNAVAILABLE')
      const sources = await readLocationResetSources(db, {
        locationId: association.locationId,
        projectId: project.projectId,
        factsRevisionId: association.factsRevisionId,
        locationRevisionId: association.locationRevisionId,
        acceptancePolicy: association.acceptancePolicy,
        preparedSharedCorrections,
      })
      if (!sources) throw new Error('LOCATION_SOURCE_UNAVAILABLE')
      const effective = resolveFeatureLocation(
        sources.facts,
        sources.locationFacts.location,
        overrides,
      )
      for (const [locale, row] of Object.entries(input.content.translations)) {
        const name =
          Object.entries(effective.names).find(
            ([tag]) => canonicalContentTag(tag) === canonicalContentTag(locale),
          )?.[1] ?? ''
        row.title = { value: name, generated: false }
        if (input.content.profile.nameTemplate?.baseNames) {
          input.content.profile.nameTemplate.baseNames[locale] = name
        }
        if (comparison.translations[locale])
          comparison.translations[locale].title = structuredClone(row.title)
      }
    }
    authorized = true
  }
  // Direct links predate naming rules. Only an explicit, authorized mixed-source edit
  // may install the fixed Location rule. Never accept a replacement rule from the form.
  if (
    input.nameMode === 'inherit' &&
    !input.previous.profile.nameTemplate &&
    input.nameOverrides &&
    Object.keys(input.nameOverrides).length
  ) {
    if (!nameModeChanged) {
      if (!input.authorizeOrganisation)
        throw new Error('ORGANISATION_LOCATION_EDIT_FORBIDDEN')
      await input.authorizeOrganisation()
    }
    input.content.profile.nameTemplate = { rule: { base: 'location', conditions: [] } }
    comparison.profile.nameTemplate = structuredClone(
      input.content.profile.nameTemplate,
    )
    for (const [locale, row] of Object.entries(input.content.translations))
      row.nameOverride = input.nameOverrides[canonicalContentTag(locale)] ?? null
    authorized = true
  }
  if (!nameModeChanged && original.acceptancePolicy?.nameMode !== 'independent') {
    for (const [locale, row] of Object.entries(input.content.translations)) {
      const prior = input.previous.translations[locale]
      if (equalRevisionValue(prior?.title ?? null, row.title)) continue
      overrides.names ??= {}
      overrides.names[canonicalContentTag(locale)] = {
        mode: 'override',
        value: row.title.value ?? '',
      }
      organisationChanged = true
      if (comparison.translations[locale])
        comparison.translations[locale].title = structuredClone(row.title)
    }
  }
  if (input.names) {
    overrides.names ??= {}
    for (const [locale, value] of Object.entries(input.names)) {
      overrides.names[canonicalContentTag(locale)] = { mode: 'override', value }
      if (association.acceptancePolicy?.nameMode !== 'independent') {
        const key = Object.keys(input.content.translations).find(
          key => canonicalContentTag(key) === canonicalContentTag(locale),
        )
        if (key) {
          input.content.translations[key].title = { value, generated: false }
          if (comparison.translations[key])
            comparison.translations[key].title = { value, generated: false }
          if (input.content.profile.nameTemplate?.baseNames)
            input.content.profile.nameTemplate.baseNames[key] = value
        }
      }
    }
    organisationChanged = true
  }
  // Address edits remain Feature-owned unless the editor explicitly resets Organisation inheritance.
  for (const [locale, row] of Object.entries(input.content.translations))
    if (comparison.translations[locale])
      comparison.translations[locale].address = structuredClone(row.address)
  // Display preference and marker projection belong to the Feature, not Organisation address evidence.
  const previousAddress = structuredClone(input.previous.placement.addressMeta)
  const nextAddress = structuredClone(input.content.placement.addressMeta)
  for (const metadata of [previousAddress, nextAddress]) {
    const address = metadata?.address
    if (address && typeof address === 'object' && !Array.isArray(address)) {
      delete address.locationDisplayMode
      delete address.markerCoordinates
    }
  }
  const resetAddress = Boolean(input.reset?.location || input.reset?.address)
  const resetMarker = Boolean(input.reset?.location || input.reset?.geometry)
  const moved = !equalRevisionValue(
    input.previous.placement.geometry,
    input.content.placement.geometry,
  )
  const markerChanged =
    moved &&
    !resetMarker &&
    !association.occupancyRevisionId &&
    !association.addressRevisionId &&
    association.acceptancePolicy?.locationMode !== 'independent'
  // Dragging a pin invalidates the match badge without changing the street address.
  if (moved)
    for (const metadata of [previousAddress, nextAddress]) {
      const address = metadata?.address
      if (address && typeof address === 'object' && !Array.isArray(address))
        delete address.matchStatus
    }
  const addressChanged =
    !resetAddress && !equalRevisionValue(previousAddress, nextAddress)
  const parsedAddress = FeatureAddressSchema.safeParse(
    input.content.placement.addressMeta?.address,
  )
  const editedAddress =
    addressChanged && parsedAddress.success && !parsedAddress.data.association
      ? parsedAddress.data
      : null
  // A switch replaces placement only. Never turn its destination into a shared correction.
  if (input.periodEdit) {
    if (
      moved ||
      addressChanged ||
      resetAddress ||
      resetMarker ||
      promotion ||
      (Array.isArray(association.acceptancePolicy?.areaIds) &&
        association.acceptancePolicy.areaIds.length)
    )
      throw new Error(
        'Save or discard other placement changes before switching operating periods.',
      )
    if (!input.authorizeOrganisation)
      throw new Error('ORGANISATION_LOCATION_EDIT_FORBIDDEN')
    await input.authorizeOrganisation()
    const { choices, guard } = await operatingPeriods(
      db,
      association.locationId,
      input.organisationId,
    )
    const period = choices.find(row => row.id === input.periodEdit?.occupancyRevisionId)
    if (!period || choices.length < 2) throw new Error('LOCATION_CHANGED')
    queries.push(prepareRevisionCheck(db, guard))
    // Replace only the accepted Feature placement. Organisation and community records remain untouched.
    const address = periodAddress(period.canonical, parsedAddress.data)
    association.occupancyRevisionId = period.id
    association.addressRevisionId = period.canonical.revisionId
    association.acceptedGeometry = period.geometry
    association.acceptanceProposalId = null
    association.membershipRevisionIds = []
    input.content.placement.geometry = period.geometry
    input.content.placement.addressMeta = {
      address,
    } as typeof input.content.placement.addressMeta
    const divisions = await automaticDivisions(db, address, period.geometry)
    for (const [locale, tag] of Object.entries(ADDRESS_LOCALES)) {
      const key = Object.keys(input.content.translations).find(
        key => canonicalContentTag(key) === canonicalContentTag(tag),
      )
      if (!key) continue
      const row = input.content.translations[key]
      row.address = {
        value: getAddressDisplay(
          address,
          locale as keyof typeof ADDRESS_LOCALES,
          divisions,
          'establishment',
          period.geometry.coordinates,
        ),
        generated: true,
        properties: {},
      }
      if (comparison.translations[key])
        comparison.translations[key].address = structuredClone(row.address)
    }
    comparison.placement = structuredClone(input.content.placement)
  }
  if (editedAddress || markerChanged || resetAddress || resetMarker) {
    if (!input.authorizeOrganisation)
      throw new Error('ORGANISATION_LOCATION_EDIT_FORBIDDEN')
    await input.authorizeOrganisation()
    const project = await db.get<{ projectId: string }>(
      sql`SELECT projectId FROM feature WHERE id=${input.featureId}`,
    )
    if (!project) throw new Error('LOCATION_SOURCE_UNAVAILABLE')
    const sources = await readLocationResetSources(db, {
      locationId: association.locationId,
      projectId: project.projectId,
      factsRevisionId: association.factsRevisionId,
      locationRevisionId: association.locationRevisionId,
      acceptancePolicy: association.acceptancePolicy,
      preparedSharedCorrections,
    })
    if (!sources) throw new Error('LOCATION_SOURCE_UNAVAILABLE')
    const base = sources.locationFacts.location
    const prior = beforeOverrides.location
    const old = prior?.mode === 'override' ? prior.value : base
    // Unscoped replacements predate independent destinations. Preserve their other half.
    const keepAddress =
      !resetAddress &&
      (editedAddress || (prior?.mode === 'override' && prior.scope !== 'geometry'))
    const keepMarker =
      !resetMarker &&
      (markerChanged || (prior?.mode === 'override' && prior.scope !== 'address'))
    const geometry = markerChanged
      ? LocationFactsSchema.shape.location.shape.geometry.parse(
          input.content.placement.geometry,
        )
      : keepMarker
        ? (LocationFactsSchema.shape.location.shape.geometry.safeParse(
            input.previous.placement.geometry,
          ).data ?? old.geometry)
        : base.geometry
    if (markerChanged) association.acceptedGeometry = geometry
    let address = keepAddress ? old.address : base.address
    if (editedAddress) {
      editedAddress.coordinates ??= base.geometry.coordinates
      address = localIdentityFromAddress('address', {}, editedAddress, 'shared').facts
        .location.address
    }
    overrides.location =
      keepAddress || keepMarker
        ? {
            mode: 'override',
            value: { address, geometry },
            ...(keepAddress && keepMarker
              ? {}
              : { scope: keepAddress ? ('address' as const) : ('geometry' as const) }),
          }
        : { mode: 'inherit' }
    organisationChanged = true
  }
  // Direct profile contacts do not depend on a configured Feature property.
  for (const field of ['phoneNumber', 'emails', 'websites', 'socials'] as const) {
    const value = profileEdit?.values[field]
    if (value === undefined) continue
    Object.assign(overrides, { [field]: { mode: 'override', value } })
    organisationChanged = true
    if (field === 'phoneNumber') {
      for (const [id, property] of Object.entries(input.content.properties)) {
        if (property.selection.definition.key !== 'phoneNumber') continue
        property.selection.value = JSON.stringify(value)
        comparison.properties[id] = structuredClone(property)
      }
    }
  }
  if (
    profileEdit?.values.accessibility &&
    overrides.accessibility?.mode !== 'inherit' &&
    overrides.accessibility
  ) {
    overrides.accessibility = { mode: 'inherit' }
    organisationChanged = true
  }
  if (input.brandEdit) {
    overrides.brands = input.brandEdit.choice
    organisationChanged = true
  }
  if (
    input.reset &&
    (input.reset.brands ||
      input.reset.accessibility ||
      input.reset.names.length ||
      resetAddress ||
      resetMarker ||
      input.reset.emails ||
      input.reset.websites ||
      input.reset.socials ||
      input.reset.phoneNumber)
  ) {
    for (const locale of input.reset.names) {
      overrides.names ??= {}
      for (const tag of Object.keys(overrides.names))
        if (canonicalContentTag(tag) === canonicalContentTag(locale))
          overrides.names[tag] = { mode: 'inherit' }
    }
    if (input.reset.brands) overrides.brands = { mode: 'inherit' }
    if (input.reset.accessibility) overrides.accessibility = { mode: 'inherit' }
    if (input.reset.emails) overrides.emails = { mode: 'inherit' }
    if (input.reset.websites) overrides.websites = { mode: 'inherit' }
    if (input.reset.socials) overrides.socials = { mode: 'inherit' }

    if (input.reset.phoneNumber) overrides.phoneNumber = { mode: 'inherit' }
    organisationChanged = true
  }
  const modes = {
    ...((original.acceptancePolicy?.fieldEditModes as Record<string, string>) ?? {}),
    ...input.fieldModes,
  }
  // Existing private choices remain private without requiring an editor round trip.
  for (const field of [
    'phoneNumber',
    'emails',
    'websites',
    'socials',
    'brands',
    'location',
    'geometry',
    'names',
  ] as const) {
    const position = beforeOverrides.location
    const owned =
      field === 'geometry' || field === 'location'
        ? position?.mode === 'override' &&
          (!position.scope ||
            position.scope === (field === 'location' ? 'address' : 'geometry'))
        : field === 'names'
          ? Object.entries(beforeOverrides.names ?? {}).some(
              ([locale, choice]) =>
                choice.mode !== 'inherit' &&
                (!input.names ||
                  Object.keys(input.names).some(
                    tag => canonicalContentTag(tag) === canonicalContentTag(locale),
                  )),
            )
          : beforeOverrides[field] && beforeOverrides[field]?.mode !== 'inherit'
    if (owned && !input.fieldModes?.[field]) modes[field] = 'internal'
  }
  if (input.fieldModes) {
    if (!input.authorizeOrganisation)
      throw new Error('ORGANISATION_LOCATION_EDIT_FORBIDDEN')
    await input.authorizeOrganisation()
    association.acceptancePolicy = {
      ...association.acceptancePolicy,
      fieldEditModes: {
        ...((original.acceptancePolicy?.fieldEditModes as Record<string, string>) ??
          {}),
        ...input.fieldModes,
      },
    }
    authorized = true
  }
  // Contribute only changed fields, never reset-to-inherit. Shared fields follow their new pins.
  // Mobility answers are community facts, with no Organisation-owned parallel copy.
  let sharedTags: string[] = []
  const patch: SharedCorrectionPatch = profileEdit?.values.accessibility
    ? { accessibility: { mode: 'override', value: profileEdit.values.accessibility } }
    : {}
  for (const field of [
    'names',
    'phoneNumber',
    'emails',
    'websites',
    'socials',
    'brands',
  ] as const) {
    const choice = overrides[field]
    if (equalLocationValue(beforeOverrides[field] ?? null, choice ?? null)) continue
    const mode = modes[field] ?? input.defaultFieldMode ?? 'internal'
    if (mode !== 'community' || !choice) continue
    if (field === 'names') {
      const names = Object.fromEntries(
        Object.entries(overrides.names ?? {})
          .filter(
            ([locale, choice]) =>
              choice.mode === 'override' &&
              !equalRevisionValue(beforeOverrides.names?.[locale] ?? null, choice),
          )
          .map(([locale, choice]) => [
            locale,
            choice.mode === 'override' ? choice.value : '',
          ]),
      )
      sharedTags = Object.keys(names)
      if (sharedTags.length) patch.names = { mode: 'override', value: names }
    } else if ('mode' in choice && choice.mode !== 'inherit') {
      Object.assign(patch, { [field]: choice })
    }
  }
  // Explicit reverse inheritance promotes exactly the selected scopes, including deliberate clears.
  if (promotion) {
    organisationChanged = true
    for (const field of promote) {
      if (field === 'address' || field === 'geometry') continue
      if (field === 'accessibility' && patch.accessibility) continue
      const choice = overrides[field]
      if (!choice || choice.mode === 'inherit') throw new Error('LOCATION_CHANGED')
      Object.assign(patch, { [field]: choice })
    }
    if (promoteNames.size) {
      const names =
        patch.names?.mode === 'override'
          ? (patch.names.value as Record<string, string>)
          : {}
      for (const tag of promoteNames) {
        const choice = overrides.names?.[tag]
        if (!choice || choice.mode === 'inherit') throw new Error('LOCATION_CHANGED')
        names[tag] = choice.mode === 'override' ? choice.value : ''
      }
      patch.names = { mode: 'override', value: names }
      sharedTags = Object.keys(names)
    }
  }
  const shareAddress =
    promote.has('address') ||
    (editedAddress && (modes.location ?? input.defaultFieldMode) === 'community')
  const shareMarker =
    promote.has('geometry') ||
    (markerChanged && (modes.geometry ?? input.defaultFieldMode) === 'community')
  if (Object.keys(patch).length || shareAddress || shareMarker) {
    if (!input.authorizeCommunity) throw new Error('SHARED_LOCATION_EDIT_FORBIDDEN')
    const rights = await input.authorizeCommunity()
    const source = await db.get<{ id: string; facts: string }>(
      sql`SELECT r.id,r.facts FROM locationRevisionContent r JOIN location l ON l.id=r.locationId WHERE l.id=${association.locationId} AND l.state IN ('linked','unresolved') ORDER BY r.version DESC LIMIT 1`,
    )
    if (!source) throw new Error('LOCATION_SOURCE_UNAVAILABLE')
    const head = await readSharedLocationCorrection(db, association.locationId)
    // Do not overwrite a shared value which has changed since this Feature accepted it.
    if (promotion) {
      const project = await db.get<{ projectId: string }>(
        sql`SELECT projectId FROM feature WHERE id=${input.featureId}`,
      )
      if (!project) throw new Error('LOCATION_SOURCE_UNAVAILABLE')
      const pinned = await readLocationResetSources(db, {
        locationId: association.locationId,
        projectId: project.projectId,
        factsRevisionId: association.factsRevisionId,
        locationRevisionId: association.locationRevisionId,
        acceptancePolicy: original.acceptancePolicy,
      })
      if (!pinned) throw new Error('LOCATION_SOURCE_UNAVAILABLE')
      const latest = (
        await sharedLocationFacts(
          db,
          association.locationId,
          readLocationFacts(source.facts),
          head?.id ?? null,
        )
      ).facts
      // Address and pin share one revision. Never adopt a pending change to the other half.
      if (
        (promote.has('address') || promote.has('geometry')) &&
        !equalLocationValue(pinned.locationFacts.location, latest.location)
      )
        throw new Error('LOCATION_CHANGED')
      for (const field of promote) {
        const same =
          field === 'geometry' || field === 'address'
            ? equalLocationValue(
                pinned.locationFacts.location[field],
                latest.location[field],
              )
            : equalLocationValue(pinned.facts[field] ?? null, latest[field] ?? null)
        if (!same) throw new Error('LOCATION_CHANGED')
      }
      for (const tag of promoteNames)
        if (
          canonicalLocationNames(pinned.facts.names)[tag] !==
          canonicalLocationNames(latest.names)[tag]
        )
          throw new Error('LOCATION_CHANGED')
    }
    // Never copy an unrelated private address or pin to the community record.
    if ((shareAddress || shareMarker) && overrides.location?.mode === 'override') {
      const community = await sharedLocationFacts(
        db,
        association.locationId,
        readLocationFacts(source.facts),
        head?.id ?? null,
      )
      const base = community.facts.location
      if (promote.has('geometry')) {
        // An explicitly promoted pin follows the shared marker after the contribution.
        overrides.location.value.geometry =
          LocationFactsSchema.shape.location.shape.geometry.parse(
            input.content.placement.geometry,
          )
        association.acceptedGeometry = overrides.location.value.geometry
        if (association.acceptancePolicy)
          delete association.acceptancePolicy.locationMode
      }
      patch.location = {
        mode: 'override',
        value: {
          address: shareAddress ? overrides.location.value.address : base.address,
          geometry: shareMarker ? overrides.location.value.geometry : base.geometry,
        },
      }
    }
    // Rebase the form on the contributed address so a reload cannot replay draft overrides.
    if (shareAddress && editedAddress && overrides.location?.mode === 'override') {
      const source = overrides.location.value.address
      const address = FeatureAddressSchema.parse({
        version: 1,
        // Explicit undefined values fail JSON validation when saving the revision.
        ...(editedAddress.locationDisplayMode !== undefined && {
          locationDisplayMode: editedAddress.locationDisplayMode,
        }),
        ...(editedAddress.accessHints !== undefined && {
          accessHints: editedAddress.accessHints,
        }),
        source,
        coordinates: editedAddress.coordinates,
        matchStatus: source.status,
        overrides: {},
      })
      input.content.placement.addressMeta = {
        ...input.content.placement.addressMeta,
        address,
      } as typeof input.content.placement.addressMeta
      comparison.placement.addressMeta = structuredClone(
        input.content.placement.addressMeta,
      )
    }
    // A shared edit follows that component going forward. Keep the other private choice intact.
    if ((shareAddress || shareMarker) && overrides.location?.mode === 'override') {
      const old = overrides.location
      const retain = shareAddress ? 'geometry' : 'address'
      overrides.location =
        !(shareAddress && shareMarker) && (!old.scope || old.scope === retain)
          ? { ...old, scope: retain }
          : { mode: 'inherit' }
    }
    // Release only the submitted locales, before merging unchanged community translations.
    if (patch.names?.mode === 'override' && overrides.names)
      for (const tag of sharedTags) overrides.names[tag] = { mode: 'inherit' }
    // A locale edit merges with community names, never publishes unrelated internal translations.
    if (patch.names?.mode === 'override') {
      const community = await sharedLocationFacts(
        db,
        association.locationId,
        readLocationFacts(source.facts),
        head?.id ?? null,
      )
      const mergedNames = {
        ...canonicalLocationNames(community.facts.names),
        ...canonicalLocationNames(patch.names.value as Record<string, string>),
      }
      for (const tag of promoteNames)
        if (!mergedNames[tag]?.trim()) delete mergedNames[tag]
      patch.names.value = mergedNames
    }
    const shared = await prepareSharedLocationCorrection(db, {
      locationId: association.locationId,
      sourceRevisionId: source.id,
      expectedRevision: head?.id ?? null,
      actorId: input.actorId,
      rights,
      guard: input.guard,
      patch,
      provenance: {
        kind: 'feature-community-edit',
        featureId: input.featureId,
        authorOrganisationId: input.organisationId,
      },
    })
    // A second private copy would mask later automatic updates, even after pinning their revisions.
    for (const field of [
      'phoneNumber',
      'emails',
      'websites',
      'socials',
      'brands',
    ] as const)
      if (patch[field]) overrides[field] = { mode: 'inherit' }
    if (promote.has('accessibility')) overrides.accessibility = { mode: 'inherit' }
    queries.push(...shared.queries)
    preparedSharedCorrections.push({
      id: shared.id,
      locationId: association.locationId,
      corrections: shared.corrections,
    })
    const priorPins = (association.acceptancePolicy?.factsSharedFields ?? []) as {
      field: string
      revision: string | null
    }[]
    const fields = Object.keys(patch).filter(field => field !== 'location')
    association.acceptancePolicy = {
      ...association.acceptancePolicy,
      factsSharedFields: [
        ...priorPins.filter(pin => !fields.includes(pin.field)),
        ...fields.map(field => ({ field, revision: shared.id })),
      ],
      retainedFacts: Object.fromEntries(
        Object.entries(association.acceptancePolicy?.retainedFacts ?? {}).filter(
          ([key]) =>
            !fields.includes(key) && !(key === 'group' && fields.includes('groupId')),
        ),
      ),
      ...(patch.location
        ? { locationSharedRevision: shared.id, retainedPosition: {} }
        : {}),
      lastSharedRevision: shared.id,
    }
  }
  if (organisationChanged) {
    if (!input.authorizeOrganisation)
      throw new Error('ORGANISATION_LOCATION_EDIT_FORBIDDEN')
    await input.authorizeOrganisation()
    // Merge only authored choices into the current Organisation head, preserving other Features' field edits.
    const current = await readOrganisationLocation(
      db,
      input.organisationId,
      association.locationId,
    )
    const merged = structuredClone(current?.overrides ?? beforeOverrides)
    // A shared edit must not release a newer private translation.
    const currentNames = canonicalLocationNames(merged.names ?? {})
    for (const tag of sharedTags)
      if (
        !equalLocationValue(
          currentNames[tag] ?? { mode: 'inherit' },
          beforeOverrides.names?.[tag] ?? { mode: 'inherit' },
        )
      )
        throw new Error('LOCATION_CHANGED')
    for (const field of [
      'names',
      'phoneNumber',
      'emails',
      'websites',
      'socials',
      'brands',
      'location',
      'accessibility',
    ] as const) {
      // Reusing this Location releases the Feature's copies without changing Organisation defaults.
      if (
        input.reset?.associationOnly &&
        field !== 'names' &&
        (field === 'location'
          ? (resetAddress || resetMarker) && !editedAddress && !markerChanged
          : input.reset[field] && overrides[field]?.mode === 'inherit')
      )
        continue
      // An accepted Feature can suppress contacts even when its pinned Organisation
      // already inherits. Release only this link; keep newer heads conflict-checked.
      if (
        (field === 'phoneNumber' ||
          field === 'emails' ||
          field === 'websites' ||
          field === 'socials') &&
        input.reset?.[field] &&
        current &&
        current.revision === original.factsOrganisationRevision &&
        (current.overrides[field]?.mode ?? 'inherit') === 'inherit' &&
        overrides[field]?.mode === 'inherit'
      )
        continue
      // A newer private edit must neither be released nor silently adopted during contribution.
      if (
        current &&
        field !== 'names' &&
        field !== 'location' &&
        (patch[field] ||
          (field !== 'accessibility' && field !== 'brands' && input.reset?.[field])) &&
        !equalLocationValue(
          current.overrides[field] ?? { mode: 'inherit' },
          beforeOverrides[field] ?? { mode: 'inherit' },
        )
      )
        throw new Error('LOCATION_CHANGED')
      if (equalLocationValue(beforeOverrides[field] ?? null, overrides[field] ?? null))
        continue
      // A Feature can retain a private address even though its pinned Organisation
      // already inherits. Release only the link in this case, without editing the head.
      if (
        field === 'location' &&
        (resetAddress || resetMarker) &&
        current &&
        current.revision === original.locationOrganisationRevision &&
        (current.overrides.location?.mode ?? 'inherit') === 'inherit' &&
        overrides.location?.mode === 'inherit'
      )
        continue
      if (
        field === 'location' &&
        current &&
        !equalLocationValue(
          comparablePosition(current.overrides.location),
          comparablePosition(beforeOverrides.location),
        )
      )
        throw new Error('LOCATION_CHANGED')
      if (field === 'names') {
        merged.names = canonicalLocationNames(merged.names ?? {})
        for (const [locale, choice] of Object.entries(overrides.names ?? {})) {
          if (!equalLocationValue(beforeOverrides.names?.[locale] ?? null, choice))
            merged.names[locale] = choice
        }
      } else Object.assign(merged, { [field]: overrides[field] })
    }
    // A reset accepts only the requested fields. Other pending Organisation edits stay unaccepted.
    // A policy may have retired an override for this link only. Do not restore it from the Organisation on an unrelated save.
    const sameHead =
      current &&
      current.revision === original.factsOrganisationRevision &&
      current.revision === original.locationOrganisationRevision
    const accepted = FeatureLocationOverridesSchema.parse(
      input.reset || sameHead || original.acceptancePolicy?.linkRules
        ? overrides
        : merged,
    )
    // Later edits to another field must not revive a correction this Feature explicitly released.
    for (const field of [
      'phoneNumber',
      'emails',
      'websites',
      'socials',
      'brands',
      'accessibility',
      'location',
    ] as const) {
      if (
        beforeOverrides[field]?.mode === 'inherit' &&
        overrides[field]?.mode === 'inherit'
      )
        accepted[field] = { mode: 'inherit' }
    }
    // A link-only reset needs no Organisation revision. Keep normal guards for unrelated edits.
    if (
      !input.reset?.associationOnly ||
      !equalLocationValue(merged, current?.overrides ?? beforeOverrides)
    ) {
      overrides = FeatureLocationOverridesSchema.parse(merged)
      queries.push(
        prepareRevisionCheck(
          db,
          current
            ? sql`(SELECT revision FROM organisationLocationHead WHERE organisationId=${input.organisationId} AND locationId=${association.locationId})=${current.revision}`
            : sql`NOT EXISTS(SELECT 1 FROM organisationLocationHead WHERE organisationId=${input.organisationId} AND locationId=${association.locationId})`,
        ),
      )
      const write = await prepareOrganisationLocationWrite(db, {
        organisationId: input.organisationId,
        locationId: association.locationId,
        actorId: input.actorId,
        overrides,
        guard: input.guard,
        provenance: { kind: 'feature-staff-edit', featureId: input.featureId },
      })
      queries.push(...write.queries, prepareRevisionCheck(db, write.guard))
      association.factsOrganisationRevision = write.revision
      association.locationOrganisationRevision = write.revision
    }
    association.acceptedOverrides = accepted as typeof association.acceptedOverrides
    overrides = accepted
    authorized = true
  }
  if (
    input.reset &&
    (input.reset.brands ||
      input.reset.accessibility ||
      input.reset.names.length ||
      resetAddress ||
      resetMarker ||
      input.reset.emails ||
      input.reset.websites ||
      input.reset.socials ||
      input.reset.phoneNumber)
  ) {
    const project = await db.get<{ projectId: string }>(
      sql`SELECT projectId FROM feature WHERE id=${input.featureId}`,
    )
    if (!project) throw new Error('LOCATION_SOURCE_UNAVAILABLE')
    const sources = await readLocationResetSources(db, {
      locationId: association.locationId,
      projectId: project.projectId,
      factsRevisionId: association.factsRevisionId,
      locationRevisionId: association.locationRevisionId,
      acceptancePolicy: association.acceptancePolicy,
      preparedSharedCorrections,
    })
    if (!sources) throw new Error('LOCATION_SOURCE_UNAVAILABLE')
    const effective = resolveFeatureLocation(
      sources.facts,
      sources.locationFacts.location,
      overrides,
    )
    // Reset materializes only accepted evidence; a newer community phone still follows adoption policy.
    if (input.reset.phoneNumber) {
      for (const [id, property] of Object.entries(input.content.properties)) {
        if (property.selection.definition.key !== 'phoneNumber') continue
        property.selection.value = JSON.stringify(effective.phoneNumber ?? [])
        comparison.properties[id] = structuredClone(property)
      }
    }
    // A linked establishment name must never replace an independent Feature title.
    for (const requested of input.reset.names) {
      if (association.acceptancePolicy?.nameMode === 'independent') continue
      const matches = (tag: string) =>
        canonicalContentTag(tag) === canonicalContentTag(requested)
      const locale = Object.keys(input.content.translations).find(matches)
      if (!locale) continue
      const row = input.content.translations[locale]
      const value =
        effective.names[Object.keys(effective.names).find(matches) ?? locale] ?? ''
      if (row) row.title = { value, generated: false }
      if (input.content.profile.nameTemplate?.baseNames)
        input.content.profile.nameTemplate.baseNames[locale] = value
      if (comparison.translations[locale] && row)
        comparison.translations[locale].title = structuredClone(row.title)
    }
    if (resetAddress || resetMarker) {
      if (
        !effective.location ||
        association.occupancyRevisionId ||
        association.addressRevisionId
      )
        throw new Error('LOCATION_SOURCE_UNAVAILABLE')
      if (resetMarker) {
        input.content.placement.geometry = effective.location.geometry
        association.acceptedGeometry = effective.location.geometry
        if (association.acceptancePolicy)
          delete association.acceptancePolicy.locationMode
      }
      if (resetAddress) {
        const prior = FeatureAddressSchema.safeParse(
          input.content.placement.addressMeta?.address,
        )
        const address = FeatureAddressSchema.parse({
          version: 1,
          ...(prior.data?.locationDisplayMode
            ? { locationDisplayMode: prior.data.locationDisplayMode }
            : {}),
          // Access directions belong to the Feature and have no shared counterpart.
          ...(prior.data?.accessHints ? { accessHints: prior.data.accessHints } : {}),
          source: effective.location.address,
          coordinates: addressSourceCoordinates(effective.location.address),
          matchStatus: effective.location.address.status,
          overrides: {},
        })
        input.content.placement.addressMeta = {
          ...input.content.placement.addressMeta,
          address,
        } as typeof input.content.placement.addressMeta
      }
      const address = FeatureAddressSchema.safeParse(
        input.content.placement.addressMeta?.address,
      ).data
      if (address) {
        const geometry = input.content.placement.geometry
        const divisions = await automaticDivisions(db, address, geometry)
        for (const [locale, tag] of Object.entries(ADDRESS_LOCALES)) {
          const key = Object.keys(input.content.translations).find(
            key => canonicalContentTag(key) === canonicalContentTag(tag),
          )
          if (!key) continue
          const row = input.content.translations[key]
          if (!resetAddress && !row.address.generated) continue
          row.address = {
            value: getAddressDisplay(
              address,
              locale as keyof typeof ADDRESS_LOCALES,
              divisions,
              sources.facts.entity?.kind,
              geometry.type === 'Point' ? geometry.coordinates : null,
            ),
            generated: true,
            properties: {},
          }
          if (comparison.translations[key])
            comparison.translations[key].address = structuredClone(row.address)
        }
      }
      comparison.placement = structuredClone(input.content.placement)
    }
  }
  // Retire only the superseded placement after unrelated Organisation edits have merged.
  if (input.periodEdit) {
    delete association.acceptedOverrides.location
    delete association.acceptedOverrides.address
    if (association.acceptancePolicy) delete association.acceptancePolicy.locationMode
  }
  // Change only this Feature's targets after processing genuine address edits.
  if (input.areaEdit) {
    if (!input.authorizeOrganisation)
      throw new Error('ORGANISATION_LOCATION_EDIT_FORBIDDEN')
    await input.authorizeOrganisation()
    const ids = input.areaEdit.areaIds
    const choices = (
      await venueAreas(db, [association.locationId], input.organisationId)
    ).filter(area => !area.expired)
    if (
      !choices.length ||
      choices.filter(area => ids.includes(area.id)).length !== ids.length
    )
      throw new Error('LOCATION_CHANGED')
    const policy = { ...association.acceptancePolicy }
    if (ids.length) policy.areaIds = ids
    else delete policy.areaIds
    association.acceptancePolicy = policy

    // Project the selected floor locally without sending it to Organisation or shared facts.
    const meta = input.content.placement.addressMeta
    const parsed = FeatureAddressSchema.safeParse(meta?.address)
    if (parsed.success && meta) {
      const level = commonLevel(choices, ids)
      const address = setFeatureLevels(parsed.data, level ? [level] : [])
      meta.address = JSON.parse(JSON.stringify(address))
      const geometry = input.content.placement.geometry
      const divisions = await automaticDivisions(db, address, geometry)
      for (const [locale, tag] of Object.entries(ADDRESS_LOCALES)) {
        const key = Object.keys(input.content.translations).find(
          key => canonicalContentTag(key) === canonicalContentTag(tag),
        )
        if (!key) continue
        const row = input.content.translations[key]
        // A location-only submission can omit generation flags. Preserve manual labels
        // and keep generated rows refreshable when the next choice clears a floor.
        const prior = input.previous.translations[key]?.address
        if (!prior?.generated && !row.address.generated) continue
        row.address.generated = true
        row.address.value = getAddressDisplay(
          address,
          locale as keyof typeof ADDRESS_LOCALES,
          divisions,
          'establishment',
          geometry?.type === 'Point' ? geometry.coordinates : null,
        )
        if (comparison.translations[key])
          comparison.translations[key].address = structuredClone(row.address)
      }
      comparison.placement.addressMeta = structuredClone(meta)
    }
  }
  // Apply future consent after resolving current edits, sharing the same version rotation.
  if (input.policyEdit) {
    const custom = linkPolicy(input.policyEdit.custom)
    const policy = { ...association.acceptancePolicy }
    if (Object.keys(custom).length)
      policy.linkRules = JSON.parse(JSON.stringify(custom))
    else delete policy.linkRules
    association.acceptancePolicy = policy
  }
  // Changed association evidence requires a fresh token and matching membership versions.
  if (!equalRevisionValue(original, association)) {
    association.associationVersion = crypto.randomUUID()
    if (input.periodEdit)
      association.memberships = await readFeatureLocationRevisionMemberships(
        db,
        association,
      )
    for (const membership of association.memberships)
      membership.bindingVersion = association.associationVersion
  }
  comparison.placement.location = structuredClone(association)
  return {
    queries,
    preparedSharedCorrections,
    comparison,
    authorized:
      authorized ||
      addressChanged ||
      !equalRevisionValue(input.previous.placement, input.content.placement) ||
      input.previous.profile.isIntangible !== input.content.profile.isIntangible,
  }
}
