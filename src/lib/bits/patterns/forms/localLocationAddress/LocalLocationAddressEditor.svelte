<script lang="ts">
// ICONS
import LifecycleIcon from 'virtual:icons/lucide/history'
import BrandIcon from 'virtual:icons/lucide/tag'
import IdentityIcon from 'virtual:icons/lucide/id-card'
// LOCATION EVIDENCE
import { setOriginals } from '#lib/bits/patterns/forms/localLocationAddress/originals.js'

// CONTEXT
import { provideLocationParts } from '../linkedFields/linkedFields.svelte.js'
// COMPONENTS
import BuildingConstituents from '#lib/bits/patterns/forms/locationRelationships/BuildingConstituents.svelte'
let reviewForm: HTMLFormElement

import IdentityCataloguePicker from '../identityCatalogue/IdentityCataloguePicker.svelte'
import { saveSharedLocationDirectoryCorrection } from '#lib/api/locationShared.remote.js'
import type { SharedCorrectionPatch } from '#lib/locations/sharedCorrection.js'
import LocationValueAction from '../featureLocation/LocationValueAction.svelte'
import { equalLocationValue } from '#lib/locations/baseline.js'
// COMPONENTS
import Tabs from '#lib/bits/core/tabs/Tabs.svelte'
import CommunityCurationLocks from './CommunityCurationLocks.svelte'
import LocationBrands from '../featureLocation/LocationBrands.svelte'
import LocationCommunications from '../featureLocation/LocationCommunications.svelte'
import { UNKNOWN_ACCESSIBILITY } from '#lib/locations/accessibility.js'
import type { LocationProfileEdit } from '#lib/locations/profileEdit.js'
import LocationAccessibility from '../featureLocation/LocationAccessibility.svelte'
// SVELTE
import { onDestroy, tick, untrack } from 'svelte'
import { Button } from '#lib/bits/core/index.js'
// COMPONENTS
import FormFeatureAddress from '../formFeatureAddress/FormFeatureAddress.svelte'
import LocationRelationships from '../locationRelationships/LocationRelationships.svelte'
import AddressEditorLayout from '../formFeatureAddress/AddressEditorLayout.svelte'
import LocalAddressParseReview from './LocalAddressParseReview.svelte'
import ProviderOriginalDot from './ProviderOriginalDot.svelte'
import { getVenueAreas, updateVenueLevels } from '#lib/api/venueArea.remote.js'
import {
  displayFloors,
  expandVenueLevels,
  compareVenueLevels,
  type Level,
} from '#lib/addresses/levels.js'
import FloorStack from '../formFeatureAddress/FloorStack.svelte'
import VenueAreas from './VenueAreas.svelte'
import LocationSidePanel from './LocationSidePanel.svelte'
import LocationRecordDetails from './LocationRecordDetails.svelte'
import LocationLocaleField from './LocationLocaleField.svelte'
import { TextInput } from '#lib/bits/custom/form/index.js'
import BuildingStreetAddresses from './BuildingStreetAddresses.svelte'
import {
  BuildingStreetsEditSchema,
  buildingStreetLabel,
  primaryBuildingStreet,
  streetFromContent,
  type BuildingStreet,
} from '#lib/locations/buildingStreetAddresses.js'
import BuildingUnnamedField from './BuildingUnnamedField.svelte'
import DraftLocationNameFields from '../featureLocation/DraftLocationNameFields.svelte'
import LocaleToolbar from '#lib/bits/custom/localeControls/LocaleToolbar.svelte'
import { contentStorageTag } from '#lib/i18n/contentRecords.js'
import { normalizeContentLocales } from '#lib/content-locales/model.js'
import { contentLocaleOptions } from '../contentLocaleDefaults/contentLocaleOptions.js'
import type { ProfileLocaleState } from '../featureLocation/profileLocales.js'
import LocationLifecycleFields from './LocationLifecycleFields.svelte'
import { lifecycleLabel } from '#lib/locations/lifecycle.i18n.js'
import {
  lifecycleStatus,
  validateLocationStatusKind,
  type LocationLifecycleSummary,
} from '#lib/locations/lifecycle.js'
import LocationKindField from './LocationKindField.svelte'
import MapPrimitive from '../formMapSection/components/MapPrimitive.svelte'
import LocationIndoorMap from './LocationIndoorMap.svelte'
import ExpandableMap from '#lib/bits/patterns/maps/ExpandableMap.svelte'
import LocationAvatar from '#lib/bits/custom/locationIcon/LocationAvatar.svelte'
import LocationIcon from '#lib/bits/custom/locationIcon/LocationIcon.svelte'
// API
import {
  getCommunityCurationLocks,
  setCommunityCurationLocks,
} from '#lib/api/locationCurationLocks.remote.js'
import {
  saveLocalLocationAddress,
  searchDirectoryLocationPlaces,
} from '#lib/api/locationDirectory.remote.js'
import { discoverLocationKind } from '#lib/locations/combinedDiscovery.js'
import type { AddressDivision } from '#lib/addresses/divisions.js'
import { canonicalLocationNames } from '#lib/locations/canonicalNames.js'
import { canonicalContentTag } from '#lib/i18n/contentRecords.js'
import { locationNamesEditSchema } from '#lib/locations/validation.js'
import { buildingNameLabel, locationKindLabel } from '#lib/locations/kinds.i18n.js'
import { facilitySymbol } from '#lib/indoor/facilities.js'
import { canonicalFacilityLabel } from '#lib/indoor/facilityLabels.js'
import type { LocationKind } from '#lib/locations/kinds.js'
import type { LocationDiscoveryType } from '#lib/locations/kinds.js'
// DOMAIN
import {
  addressBuildingNames,
  buildingProfileNames,
} from '#lib/locations/addressIdentity.js'
import { buildingPreviewTerms } from '#lib/locations/buildingPreview.js'
import {
  buildingPartAddress,
  buildingPartDisplay,
} from '#lib/locations/buildingPartDisplay.js'
import {
  emptyFeatureAddress,
  getAddressDisplay,
} from '#lib/addresses/featureAddress.js'
import { geocodeAddressCandidates } from '#lib/api/external/geocoding.js'
import {
  applyLocalAddressParse,
  prepareLocalLocationAddress,
  localAddressDraft,
  localAddressContent,
  localAddressDisplayOverrides,
} from '#lib/addresses/locationDraft.js'
// I18N
import { getLocaleKey, m } from '#lib/i18n.js'
// TYPES
import type { CurationLockField } from '#lib/locations/curationLocks.js'
import type { HeaderFormActionsState } from '#lib/context/headerState.types.js'
import type { AddressParseResult } from '@saanseoi/address'
import type { FeatureAddress } from '#lib/addresses/featureAddress.js'
import type { LocationResource } from '#lib/locations/resource.js'

let {
  place: sourcePlace,
  queryScope,
  isEditing = false,
  // Header facets retain the parent-owned draft across Profile and Relationships.
  recordView = 'core',
  onEditingChange,
  onControlsChange,
  onSaved,
}: {
  place: LocationResource
  queryScope: string
  recordView?: string
  isEditing?: boolean
  onEditingChange: (editing: boolean) => void
  onControlsChange: (controls: Partial<HeaderFormActionsState>) => void
  onSaved: () => Promise<void>
} = $props()
const communityRecord = $derived(['linked', 'unresolved'].includes(sourcePlace.state))
// The standalone record displays community facts, never an Organisation's consuming overrides.
const place = $derived(
  communityRecord && sourcePlace.sharedFacts
    ? { ...sourcePlace, facts: sourcePlace.sharedFacts, organisationRevision: null }
    : sourcePlace,
)
const canEditRecord = $derived(
  Boolean(place.canEditAddress && (!communityRecord || place.canEditShared)),
)
/** Disable closed community fields on the standalone Location record.
 * @param field Canonical curation field. @returns Whether this community field is locked.
 */
function communityClosed(field: CurationLockField): boolean {
  if ((field === 'location.address' || field === 'location.geometry') && inherited)
    return true
  return communityRecord && place.communityLocks?.openFields[field] === false
}
let branch = $state<Record<string, string>>({})
let branchId = $state('')
let profileValues = $state<LocationProfileEdit['values']>({})
let brandLink = $state<string | null>(null)
const editableFacts = $derived(
  communityRecord ? (place.sharedFacts ?? place.facts) : place.facts,
)
const changedBrand = $derived(brandLink !== (editableFacts?.brandId ?? null))
const retainedBrands = $derived(
  !editableFacts?.brandId ? (editableFacts?.brands ?? []) : [],
)
let draft = $state<FeatureAddress | null>(null)
let editing = $state(false)
provideLocationParts()
type IdentityField = 'brandId' | 'branch' | 'branchId'
let shownIdentity = $state<Partial<Record<IdentityField, boolean>>>({})
const identityLabels = $derived({
  brandId: m.location_catalogue_brand(),
  branch: m.location_field_branch(),
  branchId: m.location_field_branch_id(),
})
let clearedIdentity = $state<Partial<Record<IdentityField, boolean>>>({})
const identityValues = $derived({
  brandId: brandLink,
  branch,
  branchId,
})
const sourceIdentity = $derived({
  brandId: editableFacts?.brandId ?? null,
  branch: place.providerOriginals?.values?.branch ?? editableFacts?.branch ?? {},
  branchId: editableFacts?.branchId ?? '',
})
function hasIdentity(value: string | null | Record<string, string>): boolean {
  return typeof value === 'string'
    ? Boolean(value.trim())
    : Object.values(value ?? {}).some(name => name?.trim())
}
/** Only hide empty controls. A cleared catalogue link keeps its pending unlink. */
function identityAction(
  field: IdentityField,
  action: 'reset' | 'clear' | 'remove',
): void {
  if (action === 'remove') {
    shownIdentity[field] = false
    return
  }
  const reset = action === 'reset'
  clearedIdentity[field] = !reset
  switch (field) {
    case 'brandId':
      brandLink = reset ? sourceIdentity.brandId : null
      break
    case 'branch':
      branch = reset ? { ...sourceIdentity.branch } : {}
      break
    case 'branchId':
      branchId = reset ? sourceIdentity.branchId : ''
      break
  }
}
/** Drop only the reverted contact, preserving unrelated pending changes. */
function changeContacts(values: LocationProfileEdit['values']): void {
  const next = { ...profileValues, ...values }
  for (const field of ['emails', 'websites', 'socials', 'phoneNumber'] as const) {
    if (
      field in values &&
      equalLocationValue(
        values[field],
        editableFacts?.[field] ?? (field === 'socials' ? {} : []),
      )
    )
      delete next[field]
  }
  profileValues = next
}
const editableIdentity = $derived({
  brandId:
    communityRecord &&
    place.canEditShared &&
    !communityClosed('brandId') &&
    !communityClosed('brands') &&
    !communityClosed('groupId'),
  branch: !communityClosed('branch'),
  branchId: !communityRecord,
})
const availableIdentity = $derived(
  (Object.keys(identityLabels) as IdentityField[]).filter(
    key => editableIdentity[key] && !shownIdentity[key],
  ),
)
/** Reveal an optional editor without changing its saved value. */
async function revealIdentity(key: IdentityField): Promise<void> {
  shownIdentity[key] = true
  await tick()
  reviewForm
    ?.querySelector<HTMLElement>(
      `[data-identity-field="${key}"] :is(input:not([type=hidden]),[role=button],button):not([disabled],[data-value-action])`,
    )
    ?.focus()
}
let statusCleared = $state(false)
let showStatus = $state(false)
let showSuccessor = $state(false)
let successorCleared = $state(false)
/** Show the status fields without staging any changes. */
async function revealStatus(successor = false): Promise<void> {
  if (successor) showSuccessor = true
  else showStatus = true
  await tick()
  const section = reviewForm?.querySelector<HTMLElement>(
    '[data-location-section="statuses"]',
  )
  const control = section?.querySelector<HTMLElement>(
    successor ? 'input[role=combobox]' : 'button[role=combobox]',
  )
  ;(control ?? section)?.focus()
}
let kind = $state<LocationKind>('unknown')
const activeKind = $derived(editing ? kind : place.kind)
let streetDraft = $state<BuildingStreet[]>([])
let originalStreets = $state<BuildingStreet[]>([])
const streetRows = $derived(editing ? streetDraft : (place.buildingStreets ?? []))
const streetChange = $derived(
  activeKind === 'building' &&
    editing &&
    JSON.stringify(streetDraft) !== JSON.stringify(originalStreets)
    ? {
        expectedHeads: originalStreets.flatMap(row => (row.head ? [row.head] : [])),
        rows: streetDraft,
      }
    : undefined,
)
const invalidStreets = $derived(
  streetChange && !BuildingStreetsEditSchema.safeParse(streetChange).success,
)
const primaryStreet = $derived(
  activeKind === 'building' ? primaryBuildingStreet(streetRows) : undefined,
)
const primaryDisplay = $derived.by(() => {
  const selected = primaryStreet
  return selected ? (tag: string) => buildingStreetLabel(selected, tag) : undefined
})
let explicitNames = $state<Record<string, string>>({})
let localeState = $state<ProfileLocaleState>({
  selectedLocales: normalizeContentLocales([
    getLocaleKey(),
    'en',
    'zh-Hant',
    'zh-Hans',
  ]),
  visibleLocales: normalizeContentLocales([getLocaleKey(), 'en', 'zh-Hant', 'zh-Hans']),
  expanded: false,
})
let lifecycle = $state<LocationLifecycleSummary>({})
let successorLocationId = $state<string | null>(null)
let initialLifecycleSignature = $state('')
let unnamedChoice = $state(false)
// Use the exact address language until the editor supplies a separate Location name.
const names = $derived(
  kind === 'building' && draft && !unnamedChoice && !communityClosed('names')
    ? addressBuildingNames(draft, explicitNames)
    : explicitNames,
)
const hasDraftName = $derived(Object.values(names).some(value => value.trim()))
const confirmedUnnamed = $derived(kind === 'building' && !hasDraftName && unnamedChoice)
let expectedKind = $state<LocationKind>('unknown')
let numberMapController = $state.raw<
  import('#lib/map/controller.js').MapController | null
>(null)
const supplied = $derived(place.providerBaseline)
setOriginals(() =>
  supplied
    ? {
        shared: false,
        position: supplied.location,
        accessibility: supplied.accessibility,
      }
    : undefined,
)
const contactOriginals = $derived(
  supplied
    ? {
        phoneNumber: supplied.phoneNumber,
        emails: supplied.emails,
        websites: supplied.websites,
        socials: supplied.socials,
      }
    : place.providerOriginals?.values,
)
const providerPoint = $derived(
  supplied?.location.geometry.coordinates ?? place.providerOriginals?.coordinates,
)
let releaseReference: (() => void) | undefined
// A reference belongs to the displayed revision, mode and map instance only.
$effect(() => {
  void [place.id, place.sharedRevision, editing, recordView, numberMapController]
  return () => {
    releaseReference?.()
    releaseReference = undefined
  }
})
function showProviderPoint(): void {
  const controller = numberMapController
  if (!controller || !providerPoint) return
  releaseReference?.()
  const dot = document.createElement('span')
  dot.dataset.providerReference = ''
  dot.className =
    'pointer-events-none absolute z-10 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-sky-600 shadow-md'
  controller.jumpTo({ center: providerPoint })
  releaseReference = controller.showReferencePoint?.(providerPoint, dot)
}
let coordinates = $state<[number, number]>([0, 0])
let expectedRevisionId = $state('')
let expectedOrganisationRevision = $state<string | null>(null)
let parseReview = $state.raw<AddressParseResult | undefined>()
let busy = $state(false)
let failed = $state(false)
let saved = $state(false)
type LookupCandidate = {
  id: string
  kind: 'establishment' | 'address'
  address: FeatureAddress
  names?: Record<string, string>
}
let lookupCandidates = $state<LookupCandidate[]>([])
let lookupUnavailable = $state<LocationDiscoveryType[]>([])
let lookupPartial = $state(false)
let establishmentAddressSelected = $state(false)
let lookingUp = $state(false)
let lookupFailed = $state(false)
let lookupVersion = 0
let coordinateInvalid = $state(false)
let initialSignature = $state('')
let initialAddressSignature = $state('')
/** Ignore empty locale maps left by reset while preserving deliberate null corrections. */
function addressSignature(value: FeatureAddress | null): string {
  if (!value) return ''
  const overrides = Object.fromEntries(
    Object.entries(value.overrides).filter(([, fields]) => Object.keys(fields).length),
  )
  return JSON.stringify({ ...value, overrides })
}
let initialNamesSignature = $state('')
const lifecycleInvalid = $derived.by(() => {
  if (!editing) return false
  try {
    validateLocationStatusKind(kind, lifecycle)
    return false
  } catch {
    return true
  }
})
const editedNames = $derived(locationNamesEditSchema(kind).safeParse(names))
onDestroy(() => {
  lookupVersion++
  onControlsChange({ content: null })
})
const retainedAddress = $derived<FeatureAddress>({
  ...emptyFeatureAddress(),
  ...(place.facts
    ? {
        source: place.facts.location.address,
        coordinates: place.facts.location.geometry.coordinates,
        matchStatus: place.facts.location.address.status,
      }
    : {}),
})
// Older local records retain display text only; parse a view copy without changing saved evidence.
const presentationAddress = $derived.by(() => {
  // Containment provides display text, not a street-address parsing candidate.
  if (place.kind === 'building_part' && place.parentLocation) {
    return buildingPartAddress(
      retainedAddress,
      place.facts?.names ?? {},
      place.parentLocation,
    )
  }
  if (retainedAddress.source.authored || retainedAddress.source.rawSource.data)
    return retainedAddress
  const preview = localAddressDraft(prepareLocalLocationAddress(retainedAddress))
  preview.source.fallbackDisplay = buildingPartDisplay(place)
  preview.source.divisionOverrides = retainedAddress.source.divisionOverrides
  return preview
})
const venueQuery = $derived(
  activeKind === 'establishment' || activeKind === 'service_point'
    ? getVenueAreas({
        venueId: place.id,
        organisationId: place.editingOrganisationId ?? null,
      })
    : undefined,
)
let overrideAddress = $state(false)
const host = $derived(venueQuery?.current?.host)
const inherited = $derived(
  host && !host.custom && !(editing && overrideAddress) ? host.position : null,
)
const address = $derived<FeatureAddress>(
  inherited
    ? {
        version: 1,
        source: inherited.address,
        coordinates: inherited.geometry.coordinates,
        matchStatus: inherited.address.status,
        overrides: {},
      }
    : editing && draft
      ? draft
      : presentationAddress,
)
let toolbarGeography = $state.raw<{
  id: string
  coordinates: number[]
  divisions: AddressDivision[]
} | null>(null)
const point = $derived(
  inherited?.geometry.coordinates ??
    (editing ? coordinates : (place.facts?.location.geometry.coordinates ?? [0, 0])),
)
const effectiveDivisions = $derived(
  toolbarGeography?.id === place.id &&
    toolbarGeography.coordinates[0] === point[0] &&
    toolbarGeography.coordinates[1] === point[1]
    ? toolbarGeography.divisions
    : [],
)
let pendingLevels = $state<Level[] | null>(null)
let levelVersion = 0
let levelRows = $state<HTMLFieldSetElement>()
const venueLevels = $derived(
  pendingLevels ?? venueQuery?.current?.levels.toSorted(compareVenueLevels) ?? [],
)
const expandedLevels = $derived(pendingLevels && expandVenueLevels(pendingLevels))
const invalidLevels = $derived(pendingLevels !== null && !expandedLevels)

/** Keep the original revision fence across changes to the discrete venue levels.
 * @param levels Updated rows. @returns Nothing.
 */
function changeLevels(levels: Level[]): void {
  if (pendingLevels === null) levelVersion = venueQuery?.current?.levelVersion ?? 0
  pendingLevels = levels
}
/** Add a repeatable Level field without authoring a blanket floor on the shared street.
 * @returns Completion after focusing the new reference.
 */
async function addLevel(): Promise<void> {
  if (!venueQuery?.current?.canEdit || busy || venueLevels.length >= 100) return
  const index = venueLevels.length
  changeLevels([...venueLevels, { floorType: 'F', floorRef: '' }])
  await tick()
  levelRows
    ?.querySelector<HTMLInputElement>(`input[aria-label="Venue level ${index + 1}"]`)
    ?.focus()
}
/** Format the operational floors separately from the shared street address.
 * @param tag Display language. @returns Localized venue address with discrete levels.
 */
function venueDisplay(tag: string): string {
  const locale =
    tag.toLowerCase() === 'zh-hant'
      ? 'zhHant'
      : tag.toLowerCase() === 'zh-hans'
        ? 'zhHans'
        : 'en'
  return getAddressDisplay(
    address,
    locale,
    effectiveDivisions,
    activeKind,
    point,
    venueLevels,
  )
}

let readPanelOpen = $state(true)
const boundedEditor = $derived(
  (!editing || (Boolean(place.facts) && !communityClosed('location.address'))) &&
    recordView === 'core',
)
const buildingRoleLabels = $derived(
  activeKind === 'building'
    ? [
        place.buildingRoles?.physical && m.location_role_physical_building(),
        place.buildingRoles?.constituent && m.location_role_constituent_building(),
      ].filter(Boolean)
    : [],
)
const kindLabel = $derived(
  activeKind === 'building_part' && place.indoorSource?.category
    ? canonicalFacilityLabel(facilitySymbol(place.indoorSource.category).label)
    : locationKindLabel(activeKind),
)
const status = $derived(lifecycleStatus(editing ? lifecycle : place.facts))
/** Capture an independent editable copy and both revision fences; no source evidence is rewritten.
 * @returns Nothing; concurrent changes cannot silently replace this draft.
 */
function edit(): void {
  if (
    !canEditRecord ||
    place.state === 'redirect' ||
    !editableFacts ||
    !place.revisionId
  )
    return
  statusCleared = false
  showStatus = Boolean(editableFacts.operatingStatus || editableFacts.buildingStatus)
  showSuccessor = Boolean(editableFacts.successorLocationId)
  successorCleared = false
  originalStreets = structuredClone(place.buildingStreets ?? [])
  streetDraft = structuredClone(place.buildingStreets ?? [])
  branch = structuredClone(editableFacts?.branch ?? {})
  branchId = editableFacts?.branchId ?? ''
  brandLink = editableFacts?.brandId ?? null
  // Keep populated fields mounted while clearing them, including non-current translations.
  clearedIdentity = {}
  shownIdentity = {
    brandId: communityRecord && Boolean(brandLink),
    branch: Object.values(branch).some(text => text.trim()),
    branchId: !communityRecord && Boolean(branchId),
  }
  profileValues = {}
  const retained = {
    ...$state.snapshot(retainedAddress),
    source: editableFacts.location.address,
    coordinates: editableFacts.location.geometry.coordinates,
  }
  draft = localAddressDraft(prepareLocalLocationAddress(retained, retained))
  // Restore explicit complete labels as editable overrides rather than recomposing them.
  for (const [tag, label] of Object.entries(retained.source.displayOverrides ?? {}))
    draft.overrides[tag] = { formattedAddress: label }
  draft.divisionOverrides = {
    ...retained.source.divisionOverrides,
    ...draft.divisionOverrides,
  }
  coordinates = [...editableFacts.location.geometry.coordinates]
  kind = expectedKind = place.kind
  lifecycle = {
    operatingStatus: editableFacts.operatingStatus,
    buildingStatus: editableFacts.buildingStatus,
  }
  successorLocationId = editableFacts.successorLocationId ?? null
  initialLifecycleSignature = JSON.stringify(lifecycle) ?? ''
  explicitNames = Object.fromEntries(
    Object.entries(canonicalLocationNames(editableFacts.names))
      .filter(([, name]) => name?.trim())
      .map(([tag, value]) => [contentStorageTag(tag), value]),
  )
  unnamedChoice = editableFacts.confirmedUnnamed === true
  parseReview = undefined
  expectedRevisionId = place.revisionId
  expectedOrganisationRevision = place.organisationRevision ?? null
  editing = true
  initialSignature = JSON.stringify([
    addressSignature(draft),
    coordinates,
    explicitNames,
    confirmedUnnamed,
    kind,
    lifecycle,
    successorLocationId,
  ])
  initialAddressSignature = addressSignature(draft)
  initialNamesSignature = JSON.stringify(explicitNames)
  lookupCandidates = []
  lookupUnavailable = []
  lookupPartial = false
  establishmentAddressSelected = false
  lookupFailed = false
  saved = failed = false
}

/** Preview structured address choices without moving the Location marker or changing saved evidence.
 * @returns Resolves after the current lookup, ignoring responses after cancellation or replacement.
 */
async function lookup(query?: string): Promise<void> {
  if (!editing || busy || lookingUp) return
  const version = ++lookupVersion
  lookingUp = true
  lookupFailed = false
  try {
    const found = await discoverLocationKind<LookupCandidate>(kind, {
      address: async () => {
        const results = await geocodeAddressCandidates(
          query?.trim()
            ? { address: query.trim() }
            : { lng: coordinates[0], lat: coordinates[1] },
        )
        return {
          rows: results.flatMap((result, index) =>
            result.addressMeta.address
              ? [
                  {
                    id: `address:${result.addressMeta.address.source.address2dId ?? index}`,
                    kind: 'address' as const,
                    address: result.addressMeta.address,
                  },
                ]
              : [],
          ),
          partial: false,
          limited: results.length >= 10,
        }
      },
      establishment: async () => {
        if (!place.editingOrganisationId && !place.canEditShared)
          return { rows: [], partial: false, limited: false }
        const results = await searchDirectoryLocationPlaces({
          locationId: place.id,
          organisationId: place.editingOrganisationId ?? undefined,
          kind,
          q: query?.trim().slice(0, 200) || undefined,
          coordinates,
          locale:
            getLocaleKey() === 'zhHant'
              ? 'zh-hant'
              : getLocaleKey() === 'zhHans'
                ? 'zh-hans'
                : 'en',
        })
        return {
          ...results,
          rows: results.rows.map(row => ({
            id: `establishment:${row.id}`,
            kind: 'establishment' as const,
            names: row.facts.names,
            address: {
              ...emptyFeatureAddress(),
              source: row.facts.location.address,
              coordinates: row.facts.location.geometry.coordinates,
            },
          })),
        }
      },
    })
    if (version !== lookupVersion) return
    lookupCandidates = [
      ...new Map(found.rows.map(candidate => [candidate.id, candidate])).values(),
    ]
    lookupUnavailable = found.unavailable
    lookupPartial = found.partial
    lookupFailed = !lookupCandidates.length
  } catch {
    if (version === lookupVersion) lookupFailed = true
  } finally {
    if (version === lookupVersion) lookingUp = false
  }
}

/** Move the draft marker while discarding obsolete address previews.
 * @param next Proposed WGS84 coordinate pair. @returns Nothing; invalid coordinates remain unsaved.
 */
function moveMarker(next: number[]): void {
  if (communityClosed('location.geometry')) return
  coordinateInvalid =
    !next.every(Number.isFinite) || Math.abs(next[0]) > 180 || Math.abs(next[1]) > 90
  if (coordinateInvalid) return
  coordinates = [next[0], next[1]]
  lookupFailed = false
  lookupVersion++
  lookingUp = false
  lookupCandidates = []
  lookupUnavailable = []
  lookupPartial = false
}

/** Stage selected source details without asserting that an address/building identifies an establishment.
 * @param candidate Explicitly selected preview. @returns Nothing; the header Save still owns persistence.
 */
function selectLookup(candidate: LookupCandidate): void {
  const selections = draft?.divisionOverrides
  draft = localAddressDraft(
    prepareLocalLocationAddress($state.snapshot(address), candidate.address),
  )
  draft.divisionOverrides = selections
  if (candidate.kind === 'establishment' && candidate.names)
    explicitNames = { ...explicitNames, ...candidate.names }
  else if (kind === 'establishment') establishmentAddressSelected = true
  else if (kind === 'address') {
    const content = localAddressContent($state.snapshot(draft))
    const derived = Object.fromEntries(
      Object.entries(content.i18n).flatMap(([tag, fields]) => {
        const name = fields.formattedAddress
        return name ? [[tag, name]] : []
      }),
    )
    if (Object.keys(derived).length) explicitNames = { ...explicitNames, ...derived }
  }
  if (kind === 'building')
    draft = localAddressDraft({
      ...localAddressContent($state.snapshot(draft)),
      unit: null,
      unitI18n: {},
    })
  draft.divisionOverrides = selections
  lookupCandidates = []
}
/** Save names, address and marker atomically; linked Features retain their independent adoption decisions.
 * @returns Resolves after refreshing the accepted Location, or retains the draft on failure.
 */
async function save(): Promise<void> {
  if (
    !canEditRecord ||
    busy ||
    lookingUp ||
    coordinateInvalid ||
    !editedNames.success ||
    lifecycleInvalid ||
    invalidStreets ||
    invalidLevels ||
    !draft
  )
    return
  busy = true
  failed = false
  try {
    const namingChange =
      confirmedUnnamed !== Boolean(editableFacts?.confirmedUnnamed)
        ? confirmedUnnamed
        : undefined
    if (communityRecord) {
      if (!place.canEditShared || !editableFacts)
        throw new Error('Shared editing unavailable')
      const patch: SharedCorrectionPatch = {}
      if (namingChange !== undefined)
        patch.confirmedUnnamed = { mode: 'override', value: namingChange }
      if (JSON.stringify(names) !== initialNamesSignature)
        patch.names = { mode: 'override', value: editedNames.data }
      if (
        addressSignature(draft) !== initialAddressSignature ||
        JSON.stringify(coordinates) !==
          JSON.stringify(editableFacts.location.geometry.coordinates)
      ) {
        const address =
          addressSignature(draft) !== initialAddressSignature
            ? {
                status: 'unresolved' as const,
                address2dId: null,
                address3dId: null,
                address3dUnitId: null,
                snapshotId: null,
                rawSource: {},
                fallbackDisplay: {},
                authored: localAddressContent($state.snapshot(draft)),
                displayOverrides: localAddressDisplayOverrides($state.snapshot(draft)),
                divisionOverrides: draft.divisionOverrides,
              }
            : editableFacts.location.address
        patch.location = {
          mode: 'override',
          value: {
            geometry: { type: 'Point', coordinates: $state.snapshot(coordinates) },
            address,
          },
        }
      }
      for (const field of ['operatingStatus', 'buildingStatus'] as const)
        if (lifecycle[field] !== editableFacts[field])
          patch[field] = { mode: 'override', value: lifecycle[field] ?? null }
      if (successorLocationId !== (editableFacts.successorLocationId ?? null))
        patch.successorLocationId = { mode: 'override', value: successorLocationId }
      if (JSON.stringify(branch) !== JSON.stringify(editableFacts?.branch ?? {}))
        patch.branch = { mode: 'override', value: branch }
      for (const field of [
        'phoneNumber',
        'emails',
        'websites',
        'socials',
        'accessibility',
      ] as const) {
        const value = profileValues[field]
        if (value !== undefined)
          Object.assign(patch, { [field]: { mode: 'override', value } })
      }
      if (changedBrand)
        patch.brandId = brandLink
          ? { mode: 'override', value: brandLink }
          : { mode: 'inherit' }
      if (Object.keys(patch).length || streetChange)
        await saveSharedLocationDirectoryCorrection({
          locationId: place.id,
          organisationId: place.editingOrganisationId ?? undefined,
          sourceRevisionId: expectedRevisionId,
          expectedDraftVersion: place.draftVersion ?? undefined,
          expectedRevision: place.sharedRevision ?? null,
          patch: Object.keys(patch).length ? patch : undefined,
          buildingStreets: streetChange && $state.snapshot(streetChange),
        })
    } else if (
      !pendingLevels ||
      JSON.stringify([
        addressSignature(draft),
        coordinates,
        names,
        confirmedUnnamed,
        kind,
        lifecycle,
        successorLocationId,
      ]) !== initialSignature ||
      JSON.stringify(branch) !== JSON.stringify(editableFacts?.branch ?? {}) ||
      branchId !== (editableFacts?.branchId ?? '')
    )
      await saveLocalLocationAddress({
        locationId: place.id,
        organisationId: place.editingOrganisationId ?? undefined,
        expectedOrganisationRevision,
        buildingStreets: streetChange && $state.snapshot(streetChange),
        expectedRevisionId,
        kind: kind !== expectedKind ? kind : undefined,
        expectedKind,
        confirmedUnnamed: namingChange,
        ...(JSON.stringify(lifecycle) !== initialLifecycleSignature
          ? $state.snapshot(lifecycle)
          : {}),
        successorLocationId:
          successorLocationId !== (place.facts?.successorLocationId ?? null)
            ? successorLocationId
            : undefined,
        branch:
          JSON.stringify(branch) !== JSON.stringify(editableFacts?.branch ?? {})
            ? $state.snapshot(branch)
            : undefined,
        branchId: branchId !== (editableFacts?.branchId ?? '') ? branchId : undefined,
        names:
          JSON.stringify(names) !== initialNamesSignature
            ? editedNames.data
            : undefined,
        address:
          addressSignature(draft) !== initialAddressSignature
            ? localAddressContent($state.snapshot(draft))
            : undefined,
        displayOverrides:
          addressSignature(draft) !== initialAddressSignature
            ? localAddressDisplayOverrides($state.snapshot(draft))
            : undefined,
        divisionOverrides:
          addressSignature(draft) !== initialAddressSignature
            ? draft.divisionOverrides
            : undefined,
        coordinates,
        parseReview,
      })
    if (expandedLevels && venueQuery) {
      await updateVenueLevels({
        venueId: place.id,
        organisationId: place.editingOrganisationId ?? null,
        version: levelVersion,
        levels: $state.snapshot(expandedLevels),
      })
      pendingLevels = null
      await venueQuery.refresh()
    }
    if (overrideAddress) await venueQuery?.refresh()
    overrideAddress = false
    await onSaved()
    editing = false
    onEditingChange(false)
    saved = true
  } catch {
    failed = true
  } finally {
    busy = false
  }
}
const title = $derived(
  activeKind === 'building'
    ? buildingNameLabel(
        editing ? names : buildingProfileNames(place),
        editing ? confirmedUnnamed : place.facts?.confirmedUnnamed,
      )
    : canonicalLocationNames(place.facts?.names ?? {})[
        canonicalContentTag(getLocaleKey())
      ] ||
        place.facts?.names.en ||
        Object.values(place.facts?.names ?? {}).find(Boolean) ||
        place.id,
)

// Keep every stored language reachable from the shared names/address toolbar.
const contentLocales = $derived(
  normalizeContentLocales([
    ...Object.keys(editing ? names : (place.facts?.names ?? {})),
    ...streetRows.flatMap(row => Object.keys(row.names)),
    ...Object.keys(address.overrides),
    ...Object.keys(address.accessHints ?? {}),
    ...Object.keys(
      (
        address.association?.content ??
        address.canonical?.content ??
        address.source.canonical?.content ??
        address.source.authored
      )?.i18n ?? {},
    ),
  ]),
)
const selectedLocales = $derived(
  normalizeContentLocales([...localeState.selectedLocales, ...contentLocales]),
)
const editorLocaleState = $derived({
  ...localeState,
  selectedLocales,
  visibleLocales: [
    ...localeState.visibleLocales,
    ...selectedLocales.filter(tag => !localeState.selectedLocales.includes(tag)),
  ],
})

/** Discard this edit and invalidate outstanding lookup responses.
 * @returns Nothing; accepted Location facts remain unchanged.
 */
function cancel(): void {
  overrideAddress = false
  pendingLevels = null
  editing = false
  draft = null
  explicitNames = {}
  failed = false
  lookupVersion++
  lookingUp = false
  coordinateInvalid = false
  lookupCandidates = []
  onEditingChange(false)
  lookupUnavailable = []
  lookupPartial = false
  establishmentAddressSelected = false
}
$effect(() => {
  if (isEditing && !editing) untrack(edit)
  else if (!isEditing && editing && !busy) untrack(cancel)
})
$effect(() => {
  onControlsChange({
    dirty:
      editing &&
      (pendingLevels !== null ||
        Boolean(streetChange) ||
        Object.keys(profileValues).length > 0 ||
        changedBrand ||
        JSON.stringify(branch) !== JSON.stringify(editableFacts?.branch ?? {}) ||
        branchId !== (editableFacts?.branchId ?? '') ||
        JSON.stringify([
          addressSignature(draft),
          coordinates,
          names,
          confirmedUnnamed,
          kind,
          lifecycle,
          successorLocationId,
        ]) !== initialSignature),
    isSubmitting: busy || lookingUp,
    disableSave: invalidLevels || Boolean(invalidStreets),
    hasIssues:
      invalidLevels ||
      coordinateInvalid ||
      (editing && !editedNames.success) ||
      lifecycleInvalid ||
      Boolean(invalidStreets),
    canEdit: Boolean(canEditRecord && place.state !== 'redirect' && place.facts),
    content: place.canManageCommunityLocks ? lockControls : null,
    canPublish: false,
    showPublishAction: false,
    showDeleteAction: false,
    submit: () => {
      reviewForm?.requestSubmit()
    },
    reset: cancel,
  })
})
</script>

{#snippet lockControls()}
  <CommunityCurationLocks
    disabled={busy}
    openFields={place.communityLocks?.openFields ?? {}}
    load={async () => {
      const controls = getCommunityCurationLocks({ locationId: place.id })
      await controls.refresh()
      return await controls
    }}
    save={async (expectedRevision, openFields) => {
      await setCommunityCurationLocks({
        locationId: place.id,
        expectedRevision,
        openFields,
      })
      await onSaved()
    }}
  />
{/snippet}

{#snippet buildingStreetList(locales: string[])}
  <BuildingStreetAddresses
    rows={streetRows}
    invalid={Boolean(invalidStreets)}
    {locales}
    onChange={rows => (streetDraft = rows)}
    seed={() => {
      if (!draft) return null
      const row = streetFromContent(localAddressContent($state.snapshot(draft)))
      return row.number && Object.keys(row.names).length ? row : null
    }}
  />
{/snippet}

{#snippet locationParts(section: 'brand' | 'lifecycle')}
  {#if section === 'brand' &&
    activeKind === 'establishment' &&
    availableIdentity.length}
    <fieldset class="min-w-0">
      <legend class="text-muted-foreground mb-3 text-sm">
        {m.location_brand_heading()}
      </legend>
      <div class="flex flex-wrap gap-2">
        {#each availableIdentity as key (key)}
          <Button
            type="button"
            size="sm"
            style="outline"
            text={identityLabels[key]}
            disabled={busy}
            onClick={() => void revealIdentity(key)}
          />
        {/each}
      </div>
    </fieldset>
  {/if}
  {#if section === 'lifecycle' &&
    (!showStatus || !showSuccessor) &&
    (activeKind === 'building' || activeKind === 'establishment')}
    <fieldset class="min-w-0">
      <legend class="text-muted-foreground mb-3 text-sm">
        {m.location_lifecycle_title()}
      </legend>
      <div class="flex flex-wrap gap-2">
        {#if !showStatus}
          <Button
            type="button"
            size="sm"
            style="outline"
            disabled={busy}
            text={m.location_lifecycle_status()}
            onClick={() => void revealStatus()}
          />
        {/if}
        {#if !showSuccessor}
          <Button
            type="button"
            size="sm"
            style="outline"
            disabled={busy}
            text={m.location_lifecycle_successor()}
            onClick={() => void revealStatus(true)}
          />
        {/if}
      </div>
    </fieldset>
  {/if}
{/snippet}

{#snippet optionalIdentity(field: IdentityField)}
  {#if !busy && editableIdentity[field]}
    <div class={field === 'brandId' ? 'flex items-center' : 'absolute top-0 right-0'}>
      <LocationValueAction
        compact
        label={identityLabels[field]}
        populated={hasIdentity(identityValues[field])}
        changed={hasIdentity(sourceIdentity[field]) &&
          !equalLocationValue(identityValues[field], sourceIdentity[field])}
        cleared={clearedIdentity[field]}
        onAction={action => identityAction(field, action)}
      />
    </div>
  {/if}
{/snippet}

{#snippet editIdentity()}
  <div class="col-span-full min-w-0">
    {#if editing}
      <section
        class="border-border space-y-5 border-b pb-6"
        aria-label={m.location_record_identity()}
      >
        {#if communityClosed('location.address') || !place.facts}
          <h2 class="flex min-h-10 items-center gap-2 text-lg font-semibold">
            <IdentityIcon
              class="text-primary size-5 shrink-0"
              aria-hidden="true"
            />{m.location_record_identity()}
          </h2>
        {/if}
        {#if communityRecord &&
          Object.values(place.communityLocks?.openFields ?? {}).some(
            value => value === false,
          )}
          <p class="text-muted-foreground text-sm">
            Some community fields are locked. A save that changes a locked field is
            rejected as a whole.
          </p>
        {/if}
        {#if !communityRecord &&
          place.ssId === null &&
          place.ownerOrganisationId === place.editingOrganisationId &&
          kind !== 'building_part'}
          <div
            class="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-8"
          >
            <LocationKindField
              value={kind}
              disabled={busy}
              onChange={next => {
                kind = next
                lifecycle = {
                  operatingStatus:
                    next === 'establishment' ? lifecycle.operatingStatus : null,
                  buildingStatus: next === 'building' ? lifecycle.buildingStatus : null,
                }
                lookupVersion++
                lookingUp = false
                lookupCandidates = []
                lookupUnavailable = []
                lookupPartial = false
                establishmentAddressSelected = false
                if (next === 'building' && draft) {
                  const selections = draft.divisionOverrides
                  draft = localAddressDraft({
                    ...localAddressContent($state.snapshot(draft)),
                    unit: null,
                    unitI18n: {},
                  })
                  draft.divisionOverrides = selections
                }
              }}
            />
          </div>
        {/if}
        <DraftLocationNameFields
          {names}
          providerNames={supplied?.names ?? place.providerOriginals?.names}
          kind={activeKind}
          localeState={editorLocaleState}
          translations={localeState.expanded}
          isEditing={!busy && !communityClosed('names')}
          recordKey={place.id}
          onChange={next => {
            if (Object.values(next).some(value => value.trim())) unnamedChoice = false
            // Editing one translation keeps the other address-derived names live.
            for (const [tag, value] of Object.entries(next)) {
              const key = contentStorageTag(tag)
              if (names[key] !== value) explicitNames[key] = value
            }
          }}
        />
        {#if activeKind === 'building'}
          <BuildingUnnamedField
            checked={confirmedUnnamed}
            hasName={hasDraftName}
            disabled={busy || communityClosed('names')}
            onChange={checked => (unnamedChoice = checked)}
          />
        {/if}
        {#if establishmentAddressSelected}
          <p role="status" class="text-muted-foreground text-sm">
            {m.location_establishment_address_help()}
          </p>
        {/if}
      </section>
    {/if}
  </div>
{/snippet}

{#snippet editSections()}
  {#if activeKind === 'establishment' &&
    (retainedBrands.length || Object.values(shownIdentity).some(Boolean))}
    <section
      aria-label={m.location_brand_heading()}
      data-location-section="brands"
      class="col-span-full min-w-0 space-y-3"
    >
      <h3 class="flex min-h-10 items-center gap-2 text-lg font-semibold">
        <BrandIcon
          class="text-primary size-5 shrink-0"
          aria-hidden="true"
        />{m.location_brand_heading()}
      </h3>
      <div
        class="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] items-start gap-4"
      >
        {#if communityRecord && shownIdentity.brandId}
          <div class="group/value min-w-0" data-identity-field="brandId">
            <IdentityCataloguePicker
              kind="brand"
              inlineLabel={identityLabels.brandId}
              value={brandLink}
              organisationId={place.editingOrganisationId}
              disabled={busy || !editableIdentity.brandId}
              onChange={id => {
                brandLink = id
              }}
            >
              {#snippet action()}
                {@render optionalIdentity('brandId')}
              {/snippet}
            </IdentityCataloguePicker>
          </div>
        {/if}
        {#if shownIdentity.branch}
          <div class="group/value relative min-w-0 pr-8" data-identity-field="branch">
            {@render optionalIdentity('branch')}
            <LocationLocaleField
              label={identityLabels.branch}
              value={branch}
              originalNames={supplied?.branch}
              shared={false}
              localeState={editorLocaleState}
              translations={localeState.expanded}
              disabled={busy || !editableIdentity.branch}
              onChange={next => (branch = next)}
            />
          </div>
        {/if}
        {#if shownIdentity.branchId && !communityRecord}
          <div class="group/value relative min-w-0 pr-8" data-identity-field="branchId">
            {@render optionalIdentity('branchId')}
            <TextInput
              name=""
              label={identityLabels.branchId}
              value={branchId}
              isEditing={!busy}
              inputAttrs={{ maxlength: 200 }}
              controlClass="bg-transparent!"
              onValueChange={next => (branchId = next)}
            />
          </div>
        {/if}
      </div>
      {#if retainedBrands.length}
        <LocationBrands brands={retainedBrands} hideHeading />
        {#if brandLink}
          <p class="text-muted-foreground text-sm">
            {m.location_brand_replace_warning()}
          </p>
        {/if}
      {/if}
    </section>
  {/if}
  {#if activeKind === 'establishment'}
    <VenueAreas
      disabled={busy}
      venueId={place.id}
      organisationId={place.editingOrganisationId ?? null}
      {editing}
    />
  {/if}
  <div
    class="col-span-full min-w-0 scroll-mt-6"
    tabindex="-1"
    data-location-section="communications"
    hidden={!communityRecord || activeKind !== 'establishment'}
  >
    {#if communityRecord && activeKind === 'establishment'}
      <LocationCommunications
        standalone
        value={{ ...editableFacts, ...profileValues }}
        isEditing={!busy && Boolean(place.canEditShared)}
        originals={contactOriginals}
        onChange={changeContacts}
      />
    {/if}
  </div>
  <div
    class="col-span-full min-w-0 scroll-mt-6"
    tabindex="-1"
    data-location-section="statuses"
    hidden={(!showStatus && !showSuccessor) ||
      !['establishment', 'building'].includes(activeKind)}
  >
    {#if editing}
      <h3 class="mb-3 flex min-h-10 items-center gap-2 text-lg font-semibold">
        <LifecycleIcon
          class="text-primary size-5 shrink-0"
          aria-hidden="true"
        />{m.location_lifecycle_title()}
      </h3>
      <LocationLifecycleFields
        locationId={place.id}
        organisationId={place.state === 'manual'
          ? (place.editingOrganisationId ?? undefined)
          : undefined}
        value={editing ? lifecycle : (place.facts ?? undefined)}
        successorLocationId={editing
          ? successorLocationId
          : place.facts?.successorLocationId}
        {showStatus}
        {showSuccessor}
        {successorCleared}
        onSuccessorAction={action => {
          if (action === 'remove') {
            showSuccessor = false
            return
          }
          successorCleared = action === 'clear'
          successorLocationId =
            action === 'clear' ? null : (editableFacts?.successorLocationId ?? null)
        }}
        onSuccessorChange={next => {
          successorCleared = false
          successorLocationId = next
        }}
        kind={activeKind}
        isEditing={editing}
        disabled={busy}
        provider={supplied}
        original={editableFacts ?? undefined}
        cleared={statusCleared}
        onStatusAction={action => {
          statusCleared = action === 'clear'
          if (action === 'remove') {
            showStatus = false
            return
          }
          lifecycle =
            action === 'reset'
              ? {
                  operatingStatus: editableFacts?.operatingStatus,
                  buildingStatus: editableFacts?.buildingStatus,
                }
              : { operatingStatus: null, buildingStatus: null }
          if (
            lifecycleStatus(lifecycle) === 'unknown' &&
            lifecycleStatus(editableFacts ?? undefined) === 'unknown'
          )
            lifecycle = JSON.parse(initialLifecycleSignature)
        }}
        onChange={next => {
          statusCleared = false
          lifecycle = next
        }}
      />
    {/if}
  </div>
{/snippet}

{#snippet savedSections()}
  {#if place.kind === 'establishment'}
    <VenueAreas
      venueId={place.id}
      organisationId={place.editingOrganisationId ?? null}
    />
  {/if}
  {#if place.facts}
    <LocationBrands
      standalone
      brands={place.facts.brands ?? []}
      location={{
        brandId: place.facts.brandId,
        organisationId: place.editingOrganisationId,
      }}
    />
    <LocationCommunications
      standalone
      originals={contactOriginals}
      value={place.facts}
      isEditing={false}
    />
  {/if}
{/snippet}

{#snippet localeControls()}
  <LocaleToolbar
    horizontal={true}
    class="ml-auto min-w-max shrink-0"
    {selectedLocales}
    visibleLocales={editorLocaleState.visibleLocales}
    expanded={localeState.expanded}
    options={contentLocaleOptions(getLocaleKey())}
    allowAdd={editing}
    disabled={busy}
    {contentLocales}
    onExpandedChange={expanded => (localeState.expanded = expanded)}
    onChange={change => (localeState = { ...change, expanded: localeState.expanded })}
  />
{/snippet}

{#snippet levelFields()}
  {#if venueLevels.length || pendingLevels}
    {#if editing && venueQuery?.current?.canEdit}
      <FloorStack
        bind:root={levelRows}
        levels={venueLevels}
        disabled={busy}
        onChange={changeLevels}
        onReset={pendingLevels ? () => (pendingLevels = null) : undefined}
      >
        {#snippet actions()}
          <button
            type="button"
            class="text-primary rounded px-2 text-xs"
            onclick={addLevel}
          >
            + {m.location_contact_new()}
          </button>
        {/snippet}
      </FloorStack>
    {:else}
      <div class="col-span-full text-sm" data-venue-levels>
        <span class="text-muted-foreground">{m.feature_address_floorExpression()}</span>
        {displayFloors(venueLevels, getLocaleKey())}
      </div>
    {/if}
  {/if}
{/snippet}

{#snippet recordAddress()}
  <fieldset
    disabled={busy || communityClosed('location.address')}
    class="@container col-span-full min-w-0 {editing && boundedEditor
      ? 'flex min-h-0 flex-1 flex-col'
      : ''}"
  >
    <AddressEditorLayout
      independentScroll={editing && boundedEditor}
      onResolved={resolved => (toolbarGeography = { id: place.id, ...resolved })}
      {venueLevels}
      venueLevelFields={venueLevels.length || pendingLevels ? levelFields : undefined}
      onAddVenueLevel={activeKind === 'establishment' &&
      !venueLevels.length &&
      editing &&
      venueQuery?.current?.canEdit
        ? () => void addLevel()
        : undefined}
      locationParts={communityClosed('location.address') ? undefined : locationParts}
      identityFields={communityClosed('location.address') ? undefined : editIdentity}
      afterAccessibility={!editing
        ? savedSections
        : communityClosed('location.address')
          ? undefined
          : editSections}
      coordinates={point}
      readOnlyClass="grid-cols-[repeat(auto-fit,minmax(min(100%,24rem),1fr))] gap-x-8"
      localeState={editorLocaleState}
      translations={localeState.expanded}
      showLocaleToolbar={false}
      identityControls={editing ? localeControls : undefined}
      divisions={effectiveDivisions}
      {primaryDisplay}
      buildingStreets={activeKind === 'building' ? streetRows : undefined}
      streetAddresses={activeKind === 'building' && place.canEditBuildingStreets
        ? buildingStreetList
        : undefined}
      hideDisplayAddress={!editing}
      onLocaleStateChange={next => (localeState = next)}
      suggestionKey={JSON.stringify([place.id, point])}
      onSuggestStreetNumber={async () =>
        (await numberMapController?.getStreetNumberAt?.([point[0], point[1]])) ?? null}
      locationKind={activeKind}
      accessibilityLocationId={place.id}
      accessibilityDraft={profileValues.accessibility ??
        editableFacts?.accessibility ??
        undefined}
      onAccessibilityDraftChange={communityRecord &&
      place.canEditShared &&
      !communityClosed('accessibility')
        ? value => {
            if (value && !Object.keys(value).length) return
            const next = { ...UNKNOWN_ACCESSIBILITY, ...value }
            if (
              equalLocationValue(next, {
                ...UNKNOWN_ACCESSIBILITY,
                ...editableFacts?.accessibility,
              })
            )
              delete profileValues.accessibility
            else profileValues.accessibility = next
          }
        : undefined}
      {address}
      isEditing={editing}
      showAccessHints={false}
      show3dAddressOptions={activeKind !== 'building'}
      onChange={next => {
        if (!communityClosed('location.address')) draft = next
      }}
    >
      {#snippet recordPanel(view)}
        <LocationRecordDetails
          {place}
          isEditing={true}
          communicationsVisible={communityRecord && activeKind === 'establishment'}
          {view}
        />
      {/snippet}
      {#snippet displayAddressActions()}
        {#if editing && draft && !primaryStreet}
          <LocalAddressParseReview
            {draft}
            locationKind={activeKind}
            disabled={busy || communityClosed('location.address')}
            onAccept={proposal => {
              if (!draft) return
              parseReview = proposal
              draft = applyLocalAddressParse($state.snapshot(draft), proposal.content)
            }}
          />
        {/if}
      {/snippet}
    </AddressEditorLayout>
  </fieldset>
{/snippet}

{#snippet recordContent()}
  <Tabs
    class={boundedEditor ? 'flex min-h-0 flex-1 flex-col' : ''}
    contentClass={boundedEditor ? 'min-h-0 flex-1' : ''}
    panelClass={boundedEditor ? 'h-full' : ''}
    value={recordView}
    showList={false}
    label={m.location_record_views()}
    items={[
      { value: 'core', label: m.location_record_identity() },
      { value: 'relationships', label: m.location_record_relationships() },
    ]}
  >
    {#snippet children(view)}
      {#if view === 'core'}
        <div
          class={editing
            ? boundedEditor
              ? 'flex h-full min-h-0 min-w-0 flex-col'
              : 'min-w-0 space-y-3'
            : 'border-border/60 grid h-full min-h-0 grid-rows-[minmax(0,1fr)] gap-6 border-t px-6 transition-[grid-template-columns] duration-250 ease-out motion-reduce:transition-none'}
          style:grid-template-columns={editing
            ? undefined
            : readPanelOpen
              ? '320px minmax(0,1fr)'
              : '32px minmax(0,1fr)'}
        >
          {#if !editing}
            <LocationSidePanel
              open={readPanelOpen}
              overlay={false}
              toggle={() => (readPanelOpen = !readPanelOpen)}
            >
              {#snippet record(view)}
                <LocationRecordDetails {place} {view} />
              {/snippet}
            </LocationSidePanel>
          {:else if !place.facts || communityClosed('location.address')}
            <LocationRecordDetails {place} isEditing={editing} />
          {/if}
          <div
            class={editing
              ? 'min-w-0 shrink-0 space-y-4 px-6 empty:hidden'
              : 'min-h-0 min-w-0 space-y-6 overflow-y-auto overscroll-contain py-5'}
          >
            <BuildingConstituents
              members={(place.buildingConstituents ?? []).map(member => ({
                ...member,
                locationId: member.childLocationId,
              }))}
              organisationId={place.editingOrganisationId ?? undefined}
            />
            {#if host}
              <section data-inherited-address class="space-y-2 px-4 text-sm">
                <a
                  class="text-primary hover:underline"
                  href={'/admin/locations/' +
                    host.id +
                    (place.editingOrganisationId
                      ? '?organisation=' +
                        encodeURIComponent(place.editingOrganisationId)
                      : '')}
                  >Edit building · {host.name}</a
                >
                {#if inherited}
                  <p data-address-display-text>{venueDisplay(getLocaleKey())}</p>
                  {#if editing}
                    {#if !communityRecord ||
                      place.communityLocks?.openFields['location.address'] !== false}
                      <button
                        class="text-primary"
                        type="button"
                        onclick={() => {
                          const baseline = $state.snapshot(address)
                          draft = localAddressDraft(
                            prepareLocalLocationAddress(baseline),
                          )
                          overrideAddress = true
                        }}
                      >
                        Override address
                      </button>
                    {/if}
                    {#if activeKind === 'establishment'}
                      {#if venueLevels.length || pendingLevels}
                        {@render levelFields()}
                      {:else if venueQuery?.current?.canEdit}
                        <button
                          class="text-primary ml-4"
                          type="button"
                          onclick={addLevel}
                        >
                          + Add floor
                        </button>
                      {/if}
                    {/if}
                  {/if}
                {:else}
                  <p>Using an address override</p>
                {/if}
              </section>
            {/if}
            {#if !place.facts}
              <LocationAccessibility standalone locationId={place.id} readOnly />
            {/if}
            {#if lifecycleInvalid}
              <p role="alert" class="text-destructive text-sm">
                {m.location_lifecycle_invalid()}
              </p>
            {/if}
            {#if place.facts}
              {#if coordinateInvalid}
                <p role="alert" class="text-destructive text-sm">
                  {m.feature_address_coordinates_invalid()}
                </p>
              {/if}
              {#if editing}
                {#if lookupPartial && !lookupUnavailable.length}
                  <p role="status" class="text-muted-foreground text-sm">
                    {m.feature_location_search_partial()}
                  </p>
                {/if}
                {#if lookupUnavailable.length}
                  <p role="status" class="text-muted-foreground text-sm">
                    {m.location_search_incomplete()}:
                    {lookupUnavailable.map(type => locationKindLabel(type)).join(', ')}.
                  </p>
                {/if}
                {#if lookupFailed}
                  <p role="alert" class="text-destructive text-sm">
                    {m.feature_address_failed()}
                  </p>
                {/if}
                {#each lookupCandidates as candidate (candidate.id)}
                  <button
                    type="button"
                    class="border-border hover:text-primary block w-full border-b py-3 text-left text-sm"
                    onclick={() => selectLookup(candidate)}
                  >
                    <span
                      class="text-muted-foreground mb-1 flex items-center gap-2 text-xs"
                      ><LocationIcon kind={candidate.kind} class="size-4" />
                      {locationKindLabel(candidate.kind)}</span
                    >
                    {#if candidate.names}
                      <span class="block font-medium"
                        >{candidate.names[
                          getLocaleKey() === 'en'
                            ? 'en'
                            : getLocaleKey() === 'zhHant'
                              ? 'zh-hant'
                              : 'zh-hans'
                        ] ||
                          candidate.names.en ||
                          Object.values(candidate.names)[0]}</span
                      >
                    {/if}
                    {getAddressDisplay(candidate.address, getLocaleKey())}
                    <span class="text-muted-foreground mt-1 block text-xs"
                      >{candidate.kind === 'address'
                        ? m.location_use_address()
                        : m.location_use_preview_details()}</span
                    >
                  </button>
                {/each}
              {/if}
              {#if !editing}
                {@render recordAddress()}
              {/if}
            {/if}
            {#if saved}
              <p role="status" class="text-muted-foreground text-sm">
                {m.location_address_saved()}
              </p>
            {/if}
            {#if failed}
              <p role="alert" class="text-destructive text-sm">
                {m.location_address_failed()}
              </p>
            {/if}
          </div>
          {#if editing && place.facts}
            {#if communityClosed('location.address')}
              <div class="px-6">
                {@render editIdentity()}{@render locationParts(
                  'brand',
                )}{@render locationParts('lifecycle')}
              </div>
            {/if}
            {#if !inherited}
              {@render recordAddress()}
            {/if}
            {#if communityClosed('location.address')}
              <div class="space-y-5 px-6">{@render editSections()}</div>
            {/if}
          {/if}
        </div>
      {:else if view === 'relationships'}
        <div class="space-y-4 px-4 py-3 sm:px-6">
          <LocationRelationships
            previewTerms={place.kind === 'building'
              ? buildingPreviewTerms(
                  place.facts?.names ?? {},
                  presentationAddress,
                  place.buildingStreets ?? [],
                )
              : []}
            onCompositionSaved={onSaved}
            onAddressChanged={async () => {
              await onSaved()
              // A relationship reorder can refresh a clean street draft while another profile field is being edited.
              if (!streetChange) {
                originalStreets = structuredClone(place.buildingStreets ?? [])
                streetDraft = structuredClone(place.buildingStreets ?? [])
              }
            }}
            locationId={place.id}
            kind={place.kind}
            organisationId={place.editingOrganisationId ?? null}
            {queryScope}
            canEdit={editing && Boolean(place.canEditAddress)}
          />

          {#if place.facts?.successorLocationId}
            <a
              class="text-primary text-sm underline"
              href={`/admin/locations/${encodeURIComponent(place.facts.successorLocationId)}`}
            >
              {m.location_successor_id()}: {place.facts.successorLocationId}
            </a>
          {/if}
        </div>
      {/if}
    {/snippet}
  </Tabs>
{/snippet}

<form
  class="contents"
  bind:this={reviewForm}
  onsubmit={event => {
    event.preventDefault()
    void save()
  }}
>
  {#if place.facts}
    <FormFeatureAddress
      localeState={editorLocaleState}
      displayAddressInToolbar={true}
      toolbarDivisions={effectiveDivisions}
      primaryDisplay={activeKind === 'establishment' && venueLevels.length
        ? venueDisplay
        : primaryDisplay}
      locationKind={activeKind}
      {address}
      coordinates={point}
      isEditing={editing && !inherited}
      isLoading={busy || lookingUp}
      fixedMap={true}
      hideDetails={true}
      toolbarInfoBeforeCoordinates={true}
      toolbarInfo={editing ? undefined : localeControls}
      showLookup={false}
      show3dAddressOptions={activeKind !== 'building'}
      onCoordinateChange={moveMarker}
      onCoordinateValidityChange={valid => (coordinateInvalid = !valid)}
      onLookup={lookup}
      onChange={next => (draft = next)}
      onSelectCandidate={candidate => {
        const selections = draft?.divisionOverrides
        draft = localAddressDraft(
          prepareLocalLocationAddress($state.snapshot(address), candidate),
        )
        draft.divisionOverrides = selections
      }}
    >
      {#snippet map()}
        {@const indoorMap = place.indoorSource?.href
          ? place.indoorSource
          : place.buildingInterior}
        <div
          class="grid h-full min-h-0 min-w-0"
          class:grid-cols-2={Boolean(indoorMap)}
          data-location-profile-maps
        >
          {#if indoorMap}
            <div
              class="border-border relative min-h-0 min-w-0 overflow-hidden border-r"
              data-location-indoor-map
            >
              <ExpandableMap label="indoor map">
                {#snippet children(expanded)}
                  <LocationIndoorMap
                    {expanded}
                    source={indoorMap}
                    locationId={place.id}
                    contextMap={numberMapController}
                  />
                {/snippet}
              </ExpandableMap>
            </div>
          {/if}
          <div
            class="relative min-h-0 min-w-0 overflow-hidden"
            data-location-context-map
          >
            <ExpandableMap
              label="context map"
              onResize={() => numberMapController?.resize()}
            >
              {#snippet children(expanded)}
                <MapPrimitive
                  premisesMapId={indoorMap?.mapId}
                  initialZoom={indoorMap ? 18 : 20}
                  onMapReady={controller => (numberMapController = controller)}
                  coordinates={point}
                  addressMeta={{ address }}
                  markerClickTolerance={3}
                  draggable={editing && !busy && !communityClosed('location.geometry')}
                  onCoordinateChange={moveMarker}
                />
              {/snippet}
            </ExpandableMap>
          </div>
        </div>
      {/snippet}
      {#snippet coordinateIndicator()}
        {#if providerPoint &&
          (point[0] !== providerPoint[0] || point[1] !== providerPoint[1])}
          <ProviderOriginalDot
            original={providerPoint.join(', ')}
            disabled={!numberMapController}
            onLocate={showProviderPoint}
          />
        {/if}
      {/snippet}
      {#snippet locationControl()}
        <div class="text-primary flex min-w-0 items-center gap-2" data-location-record>
          <span
            class="flex min-w-0 items-center gap-2"
            data-tooltip={buildingRoleLabels.join(' · ') || kindLabel}
          >
            <LocationAvatar
              kind={activeKind}
              category={place.indoorSource?.category}
              class="size-6"
            />
            <span class="min-w-0 text-sm font-semibold break-words whitespace-normal"
              >{title}</span
            >
          </span>
          <ProviderOriginalDot
            original={place.providerOriginals?.names[
              canonicalContentTag(getLocaleKey())
            ]}
            value={title}
          />
          {#if buildingRoleLabels.length}
            <span class="text-muted-foreground min-w-0 text-xs" data-building-role>
              {buildingRoleLabels.join(' · ')}
            </span>
          {:else if activeKind === 'establishment' && title}
            <span class="sr-only">{kindLabel}</span>
          {:else}
            <span
              class="text-muted-foreground hidden shrink-0 text-xs @min-[900px]:inline"
              >{kindLabel}</span
            >
          {/if}
          {#if status !== 'unknown'}
            <span class="text-muted-foreground shrink-0 text-xs" data-location-status
              >{lifecycleLabel(status)}{#if supplied &&
                lifecycleStatus(supplied) !== 'unknown'}
                <ProviderOriginalDot
                  field="status"
                  original={lifecycleLabel(lifecycleStatus(supplied))}
                  value={lifecycleLabel(status)}
                />
              {/if}</span
            >
          {/if}
        </div>
      {/snippet}
      {#snippet locationContent()}
        {@render recordContent()}
      {/snippet}
    </FormFeatureAddress>
  {:else}
    {@render recordContent()}
  {/if}
</form>
