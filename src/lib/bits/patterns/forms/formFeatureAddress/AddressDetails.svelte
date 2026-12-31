<script lang="ts">
// LOCATION EVIDENCE
import ProviderOriginalDot from '#lib/bits/patterns/forms/localLocationAddress/ProviderOriginalDot.svelte'
import {
  getOriginals,
  ownsAddressComponent,
  addressOriginal,
} from '#lib/bits/patterns/forms/localLocationAddress/originals.js'
const originalSource = getOriginals()

import LocationSidePanel from '../localLocationAddress/LocationSidePanel.svelte'
// TRANSLATION REVIEW
import { MultilingualReview } from '#lib/forms/multilingualReview.svelte.js'
import MultilingualReviewPanel from '../translationReview/MultilingualReviewPanel.svelte'
import TranslationSuggestion from '../translationReview/TranslationSuggestion.svelte'

// LINKED FIELD CONTROLS
import LocationTransfer from '../linkedFields/LocationTransfer.svelte'
import LinkedFieldsToolbar from '../linkedFields/LinkedFieldsToolbar.svelte'
import LinkedFieldToggle from '../linkedFields/LinkedFieldToggle.svelte'
import {
  getLocationParts,
  getLinkedFields,
  type ContactField,
} from '../linkedFields/linkedFields.svelte.js'
const linkedFields = getLinkedFields()
const parts = getLocationParts()
const contactOptions = $derived(Object.keys(parts?.contacts ?? {}) as ContactField[])
const offerBrand = $derived(
  parts?.brand && (!linkedFields || linkedFields.visible('brands')),
)

// ADDRESS LOCALES
import { addressLocaleLabel } from './addressLocaleLabel.js'
// SVELTE
import { onDestroy, tick, type Snippet } from 'svelte'
import { slide, type SlideParams, type TransitionConfig } from 'svelte/transition'
import { flip } from 'svelte/animate'
import { cubicInOut } from 'svelte/easing'
import { MediaQuery } from 'svelte/reactivity'
// I18N
import { getLocaleKey, m, translateText, toLocaleKey } from '#lib/i18n.js'
// COMPONENTS
import LocaleToolbar from '#lib/bits/custom/localeControls/LocaleToolbar.svelte'
import {
  displayedLocales,
  nameLocales,
  shortLocaleLabel,
} from '#lib/bits/custom/localeControls/localeControls.js'
import {
  normalizeContentLocale,
  normalizeContentLocales,
} from '#lib/content-locales/model.js'
import { contentLocaleOptions } from '../contentLocaleDefaults/contentLocaleOptions.js'
import type { ProfileLocaleState } from '../featureLocation/profileLocales.js'
import LocationAssociationStatus from '../featureLocation/LocationAssociationStatus.svelte'
import DraftLocationAccessibility from '../featureLocation/DraftLocationAccessibility.svelte'
import LocationAccessibility from '../featureLocation/LocationAccessibility.svelte'
// API
import { getLocationAccessibility } from '#lib/api/locationAccessibility.remote.js'
// COMPONENTS
import FormI18nSourceBar from '../formI18nSection/components/FormI18nSourceBar.svelte'
import FormI18nInlineRow from '../formI18nSection/components/FormI18nInlineRow.svelte'
import FormI18nTranslationBar from '../formI18nSection/components/FormI18nTranslationBar.svelte'
import AddressNamePicker from './AddressNamePicker.svelte'
import { animateAddressColumns } from './animateAddressColumns.js'
import { adaptivePlaceholder } from './adaptivePlaceholder.js'
import {
  phaseEditorValue,
  setPhaseEditorValue,
  validPhaseReference,
  type PhaseEditorType,
} from '#lib/addresses/phaseEditor.js'
import { parseStreetNumber, streetNumberIssue } from '#lib/addresses/streetNumber.js'
import { loadAddressNames, setAddressName } from '#lib/addresses/nameCatalogue.js'
import { normalizeNameSearch } from '#lib/addresses/nameSearch.js'
import FloorStack from './FloorStack.svelte'
import FloorTypeSelect from './FloorTypeSelect.svelte'
import AddressDisplayField from './AddressDisplayField.svelte'
import { ADDRESS_BLOCK_TYPES } from '@saanseoi/address/content'
import AddressReadOnly from './AddressReadOnly.svelte'
import type { BuildingStreet } from '#lib/locations/buildingStreetAddresses.js'
import { Button } from '#lib/bits/core/index.js'
import { TextInput, SelectField } from '#lib/bits/custom/form/index.js'
// ICONS
import SearchIcon from 'virtual:icons/lucide/search'
import AddressIcon from 'virtual:icons/lucide/map'
import MarkerIcon from 'virtual:icons/lucide/map-pin'
import UnitIcon from 'virtual:icons/lucide/door-open'
import SwapIcon from 'virtual:icons/lucide/arrow-left-right'
import LocationValueAction from '../featureLocation/LocationValueAction.svelte'
import XIcon from 'virtual:icons/lucide/x'
import InfoIcon from 'virtual:icons/lucide/info'
import WarningIcon from 'virtual:icons/lucide/triangle-alert'
import SimpleTooltip from '#lib/bits/core/tooltip/SimpleTooltip.svelte'
import PanelLeftIcon from 'virtual:icons/lucide/panel-left'
// ADDRESS
import {
  buildingSelectionMode,
  fillBuildingDetails,
} from '#lib/addresses/buildingSelection.js'
import {
  loadBuildingDetails,
  type BuildingDetails,
  type BuildingAddressCandidate,
} from '#lib/sources/saanseoi.js'
import type { AddressName } from '#lib/addresses/nameCatalogue.js'
import {
  ADDRESS_LOCALES,
  emptyFeatureAddress,
  getAddressDisplay,
  getAddressLocale,
  getAddressPresentationLocale,
  setAddressOverride,
} from '#lib/addresses/featureAddress.js'
import {
  addressComponentValue,
  hasStructuredAddressComponents,
} from '#lib/addresses/presentation.js'
import {
  EDITABLE_ADDRESS_FIELDS,
  resetAddressComponent,
  clearAddressComponent,
  setAddressBlock,
  parseBlockReference,
  addressBlockTypeLabel,
  getExpressionSuggestions,
  setAddressExpression,
  setStructuredAddressExpression,
  getStructuredAddressType,
  addressUnitReference,
  addressFloorReference,
  featureLevels,
  setFeatureLevels,
  setAddressFloorReference,
  customAddressType,
  setCustomAddressUnit,
} from '#lib/addresses/addressExpressions.js'
import {
  UNIT_TYPES,
  formatFloor,
  parseUnitReference,
  parseFloorReference,
  FloorTypeSchema,
  UnitTypeSchema,
  floorTerms,
  unitTerms,
  addressTerm,
} from '#lib/addresses/address3d.js'
// TYPES
import {
  componentDiffers,
  type AddressOverrideFields,
} from '#lib/addresses/overviewOverrides.js'
import type { AccessibilityDraft } from '#lib/locations/accessibility.js'
import type { AddressDivision } from '#lib/addresses/divisions.js'
import type { FeatureAddress } from '#lib/addresses/featureAddress.js'
import type { BuildingSource } from '#lib/locations/buildingSource.js'
import type { EditableAddressField } from '#lib/addresses/addressExpressions.js'
import type { Locale, LocaleKey } from '#lib/types.js'
import type { FloorType } from '#lib/addresses/address3d.js'

let {
  address,
  localeState,
  onLocaleStateChange,
  showLocaleToolbar = true,
  activeBuildingSource,
  activeLocationNames = {},
  isLocationReplacementDraft = false,
  onMakeBuildingActive,
  onBuildingNameBlur,
  onSuggestStreetNumber,
  suggestionKey = '',
  coordinates,
  locationKind,
  recordPanel,
  locationParts,
  venueLevels = [],
  featureFloors = false,
  venueLevelFields: locationFields,
  onAddVenueLevel: addLocationLevel,
  venueAreas,
  identityFields,
  operatingPeriod,
  afterAccessibility,
  addressOverrideFields,
  displayAddressActions,
  streetAddresses,
  buildingStreets = [],
  primaryDisplay,
  identityControls,
  identityInfo,
  divisions = [],
  isEditing = false,
  show3dAddressOptions = true,
  showAccessHints = true,
  accessibilityLocationId,
  accessibilityDraft,
  accessibilityDraftKey,
  onAccessibilityDraftChange,
  hasLocation = true,
  hideDisplayAddress = false,
  displayStale = false,
  splitColumns = false,
  independentScroll = false,
  translations = $bindable(false),
  hasAvailableParts = $bindable(true),
  minimumEditorWidth = $bindable(560),
  partsOpen = true,
  partsOverlay = false,
  onToggleParts,
  onMatchLocation,
  emptyAddressActions,
  onChange,
}: {
  address: FeatureAddress
  showLocaleToolbar?: boolean
  localeState?: ProfileLocaleState
  onLocaleStateChange?: (state: ProfileLocaleState) => void
  activeBuildingSource?: BuildingSource
  activeLocationNames?: Record<string, string>
  isLocationReplacementDraft?: boolean
  onMakeBuildingActive?: (selection: {
    source: BuildingSource
    address: FeatureAddress
    names: Record<string, string>
  }) => void
  onBuildingNameBlur?: () => void
  onSuggestStreetNumber?: () => Promise<string | null>
  suggestionKey?: string
  coordinates?: readonly number[] | null
  locationKind?: string
  recordPanel?: Snippet<['details' | 'identifiers']>
  locationParts?: Snippet<['brand' | 'lifecycle']>
  venueLevels?: import('#lib/locations/venueLevel.js').Level[]
  featureFloors?: boolean
  venueLevelFields?: Snippet
  onAddVenueLevel?: () => void
  venueAreas?: import('#lib/locations/venueLevel.js').AreaTarget[]
  identityFields?: Snippet<[boolean]>
  addressOverrideFields?: AddressOverrideFields
  operatingPeriod?: Snippet
  afterAccessibility?: Snippet<[boolean]>
  displayAddressActions?: Snippet
  streetAddresses?: Snippet<[string[]]>
  buildingStreets?: BuildingStreet[]
  primaryDisplay?: (tag: string) => string
  identityControls?: Snippet
  identityInfo?: Snippet
  divisions?: AddressDivision[]
  isEditing?: boolean
  show3dAddressOptions?: boolean
  showAccessHints?: boolean
  accessibilityLocationId?: string
  accessibilityDraft?: AccessibilityDraft
  accessibilityDraftKey?: string
  onAccessibilityDraftChange?: (value: AccessibilityDraft | undefined) => void
  hasLocation?: boolean
  hideDisplayAddress?: boolean
  displayStale?: boolean
  splitColumns?: boolean
  independentScroll?: boolean
  translations?: boolean
  hasAvailableParts?: boolean
  minimumEditorWidth?: number
  partsOpen?: boolean
  partsOverlay?: boolean
  onToggleParts?: () => void
  emptyAddressActions?: Snippet
  onMatchLocation?: () => void
  onChange: (address: FeatureAddress) => void
} = $props()
/** Collapse locale rows and their own spacing as one continuous motion.
 * @param node Locale row or translated display group. @param options Shared motion duration.
 * @returns A slide that releases minimum height so the row can shrink all the way to zero.
 */
function localeSlide(node: Element, options: SlideParams): TransitionConfig {
  const transition = slide(node, { ...options, easing: cubicInOut })
  return {
    ...transition,
    css: (t, u) => `${transition.css?.(t, u) ?? ''};min-height:0;`,
  }
}
let translationActive = true
let translationGeneration = 0
onDestroy(() => {
  translationActive = false
})
$effect(() => {
  // Closing editing permanently retires requests from that editing session.
  if (!isEditing) translationGeneration += 1
})
const prefersReducedMotion = new MediaQuery('(prefers-reduced-motion: reduce)')
let editorRoot: HTMLElement
let priorExpansion: boolean | undefined
// Measure once on each side of the update. Moving whole sections avoids reflow for every
// frame of each nested row, and keeps newly added language labels beside their values.
$effect.pre(() => {
  const expanded = translations
  const previous = priorExpansion
  priorExpansion = expanded
  if (
    previous === undefined ||
    previous === expanded ||
    !isEditing ||
    !editorRoot ||
    prefersReducedMotion.current
  )
    return
  const root = editorRoot
  const blocks = [
    ...root.querySelectorAll<HTMLElement>(
      ':scope > :not([data-location-groups]), [data-location-groups] > :not([data-address-section]), [data-address-section] > *',
    ),
  ]
  const before = blocks.map(node => node.getBoundingClientRect().top)
  const animations: Animation[] = []
  let cancelled = false
  void tick().then(() => {
    if (cancelled || !root.isConnected || !root.animate) return
    const offsets = blocks.map(
      (node, i) => before[i] - node.getBoundingClientRect().top,
    )
    const timing = { duration: 180, easing: 'ease-out' }
    for (const [i, node] of blocks.entries()) {
      if (offsets[i] && node.isConnected)
        animations.push(
          node.animate(
            [{ transform: `translateY(${offsets[i]}px)` }, { transform: 'none' }],
            timing,
          ),
        )
    }
    if (expanded)
      for (const node of root.querySelectorAll<HTMLElement>(
        '[data-name-locale] ~ [data-name-locale],[data-address-field-row]',
      )) {
        if (
          !node.hasAttribute('data-name-locale') &&
          !node.parentElement?.previousElementSibling
        )
          continue
        animations.push(
          node.animate([{ opacity: 0, offset: 0.45 }, { opacity: 1 }], timing),
        )
      }
  })
  return () => {
    cancelled = true
    for (const animation of animations) animation.cancel()
  }
})
const locales = ['en', 'zhHant', 'zhHans'] as const
let clearedFields = $state<Partial<Record<EditableAddressField, boolean>>>({})
let dismissedFields = $state<Partial<Record<EditableAddressField, boolean>>>({})
let addedFields = $state<EditableAddressField[]>([])
let numberRequest = 0
let numberInput = $state<HTMLInputElement | null>(null)
const numberIssue = $derived(streetNumberIssue(address.overrides.en ?? {}))
const numberError = $derived(
  numberIssue === 'descending'
    ? m.address_number_descending()
    : numberIssue
      ? m.address_number_invalid()
      : '',
)
$effect(() => {
  numberInput?.setCustomValidity(numberError)
})
/** Normalize a complete number after the input's own blur/trim processing has settled.
 * @param input Edited number control. @param locale Current editor language.
 * @returns Nothing; malformed entries remain visible and block submission.
 */
function normalizeNumber(input: HTMLInputElement, locale: LocaleKey): void {
  void tick().then(() => {
    if (!input.isConnected) return
    const parsed = parseStreetNumber(input.value)
    if (parsed.valid)
      onChange(
        setAddressExpression(
          address,
          locale,
          'buildingNumberExpression',
          parsed.number.expression,
        ),
      )
  })
}
let numberCaveat = $state<{ value: string; key: string } | null>(null)
onDestroy(() => {
  numberRequest++
})
/** Adds an optional field, suggesting a map number only while the same empty draft remains active.
 * @param field Requested address part. @returns Resolves after optional map lookup.
 */
async function addField(field: EditableAddressField): Promise<void> {
  delete dismissedFields[field]
  addedFields = [...addedFields, field]
  if (field !== 'buildingNumberExpression' || !onSuggestStreetNumber) return
  const request = ++numberRequest
  const key = suggestionKey
  const source = JSON.stringify(address.source)
  try {
    const number = await onSuggestStreetNumber()
    if (
      !number ||
      request !== numberRequest ||
      key !== suggestionKey ||
      source !== JSON.stringify(address.source) ||
      !isEditing ||
      !addedFields.includes(field) ||
      locales.some(locale => addressComponentValue(address, locale, field).trim())
    )
      return
    onChange(setAddressExpression(address, getLocaleKey(), field, number))
    numberCaveat = { value: number, key }
  } catch {
    /* Map availability must not prevent manual address entry. */
  }
}
let accessibilityAdded = $state(false)
let accessibilityDismissed = $state(false)
const accessibilityRequest = $derived(
  accessibilityLocationId
    ? getLocationAccessibility({ locationId: accessibilityLocationId })
    : null,
)
const hasAccessibility = $derived(
  Boolean(
    (accessibilityRequest?.current?.record &&
      Object.values(accessibilityRequest.current.record.values).some(
        value => value !== 'unknown',
      )) ||
      accessibilityRequest?.current?.venues.length,
  ),
)
const ownsAccessibility = $derived(
  Boolean(linkedFields?.transfer?.owned('accessibility')),
)
const showAccessibility = $derived(
  !linkedFields?.transfer ||
    linkedFields.filter === 'all' ||
    linkedFields.filter ===
      (ownsAccessibility &&
      !linkedFields.transfer.pending('accessibility') &&
      !linkedFields.transfer.sharing('accessibility')
        ? 'internal'
        : 'community'),
)
const accessibilityVisible = $derived(
  showAccessibility &&
    locationKind !== 'address' &&
    !accessibilityDismissed &&
    Boolean(
      (accessibilityLocationId &&
        ((isEditing && accessibilityAdded) || hasAccessibility)) ||
        (isEditing &&
          onAccessibilityDraftChange &&
          (accessibilityAdded || accessibilityDraft !== undefined)),
    ),
)
const canAddAccessibility = $derived(
  locationKind !== 'address' &&
    Boolean(
      isEditing &&
        ((accessibilityLocationId && accessibilityRequest?.current !== null) ||
          onAccessibilityDraftChange) &&
        !accessibilityVisible,
    ),
)
// Adding a part changes only this editor; navigating to another Location cannot carry an unsaved panel across.
$effect(() => {
  accessibilityLocationId
  accessibilityDraftKey
  accessibilityAdded = false
  accessibilityDismissed = false
})
/** Reveal the shared fields in the address editor.
 * @returns Nothing; adding fields preserves the current editor scroll position.
 */
function addAccessibility(): void {
  accessibilityAdded = true
  accessibilityDismissed = false
  onAccessibilityDraftChange?.(accessibilityDraft ?? {})
}
let buildingRequest = 0
onDestroy(() => {
  buildingRequest++
})
let buildingLoading = $state(false)
let buildingFailed = $state(false)
let buildingSelection = $state<{
  name: AddressName
  source: BuildingSource
  details: BuildingDetails
  locale: LocaleKey
  streets: AddressName[]
  mismatch: boolean
  currentName: string
} | null>(null)
let selectedBuilding = $state<{
  source: BuildingSource
  address?: FeatureAddress
  names: Record<string, string>
  selectedName: string
  mismatch: boolean
  currentName: string
  needsAddress: boolean
} | null>(null)
$effect(() => {
  const selected = selectedBuilding
  if (!selected?.mismatch) return
  const sourceMatches = activeBuildingSource?.id === selected.source.id
  const selectedNames = new Set(
    Object.values(selected.names).map(normalizeNameSearch).filter(Boolean),
  )
  const draftNamesMatch =
    isLocationReplacementDraft &&
    Object.values(activeLocationNames)
      .map(normalizeNameSearch)
      .some(name => selectedNames.has(name))
  if (sourceMatches || draftNamesMatch)
    selectedBuilding = { ...selected, mismatch: false }
})
/** Compare a catalogue selection with retained identity, then fall back to current address names.
 * @param record Selected catalogue name. @param details Release-pinned address candidates.
 * @param previous Address before applying the selection.
 * @returns Whether the available evidence says the selected building differs from this Location.
 */
function buildingDiffersFromLocation(
  record: AddressName,
  details: BuildingDetails,
  previous: FeatureAddress,
): boolean {
  if (activeBuildingSource) return activeBuildingSource.id !== record.id
  if (previous.source.address2dId && details.addresses.length)
    return !details.addresses.some(
      candidate => candidate.id === previous.source.address2dId,
    )
  const selectedNames = new Set(
    [record.name, ...Object.values(record.names)]
      .map(name => normalizeNameSearch(name ?? ''))
      .filter(Boolean),
  )
  const previousBuildingNames = (Object.keys(ADDRESS_LOCALES) as LocaleKey[]).map(
    locale => String(getAddressPresentationLocale(previous, locale).buildingName ?? ''),
  )
  const referenceNames = [
    ...previousBuildingNames,
    ...(locationKind === 'building' ? Object.values(activeLocationNames) : []),
  ]
    .map(normalizeNameSearch)
    .filter(Boolean)
  return Boolean(
    referenceNames.length &&
      selectedNames.size &&
      !referenceNames.some(name => selectedNames.has(name)),
  )
}

/** Choose the clearest available label for the Location named by the existing evidence.
 * @param previous Address before selecting another building.
 * @returns Current Location name for the warning.
 */
function currentBuildingLabel(previous: FeatureAddress): string {
  const locale = ADDRESS_LOCALES[getLocaleKey()]
  const locationName =
    locationKind === 'building'
      ? activeLocationNames[locale] || Object.values(activeLocationNames).find(Boolean)
      : undefined
  if (locationName) return locationName
  return (
    (Object.keys(ADDRESS_LOCALES) as LocaleKey[])
      .map(key =>
        String(getAddressPresentationLocale(previous, key).buildingName ?? '').trim(),
      )
      .find(Boolean) ?? ''
  )
}
/** Resolve an explicit building choice without allowing a late response to replace a newer selection.
 * @param record Selected building, or null to clear. @param locale Active editor language.
 * @returns Completion after detail projection resolution.
 */
async function selectBuilding(
  record: AddressName | null,
  locale: LocaleKey,
): Promise<void> {
  const request = ++buildingRequest
  buildingSelection = null
  selectedBuilding = null
  buildingFailed = false
  const release = record?.release
  const mode = buildingSelectionMode(address, locationKind)
  buildingLoading = Boolean(release && mode !== 'name')
  const previous = address
  const selectedAddress = setAddressName(address, 'buildingName', record)
  const selectionSignature = (draft: FeatureAddress): string =>
    JSON.stringify(
      Object.keys(ADDRESS_LOCALES).map(
        key => getAddressLocale(draft, key as LocaleKey).buildingName,
      ),
    )
  const expectedSelection = selectionSignature(selectedAddress)
  onChange(selectedAddress)
  if (!record || !release || mode === 'name') return
  try {
    const [details, streets] = await Promise.all([
      loadBuildingDetails(record.id, release),
      loadAddressNames('streets').catch(() => []),
    ])
    if (
      request !== buildingRequest ||
      selectionSignature(address) !== expectedSelection
    )
      return
    // Address enrichment never proposes replacing an establishment with its building.
    const mismatch =
      buildingSelectionMode(address, locationKind) === 'association' &&
      buildingDiffersFromLocation(record, details, previous)
    const currentName = currentBuildingLabel(previous)
    const names = {
      ...record.names,
      ...(record.name ? { und: record.name } : {}),
    }
    const candidate = details.addresses.length === 1 ? details.addresses[0] : undefined
    const source = {
      id: record.id,
      release,
      ...(candidate ? { addressId: candidate.id } : {}),
    }
    buildingSelection = {
      name: record,
      source: { id: record.id, release },
      details,
      locale,
      streets,
      mismatch,
      currentName,
    }
    selectedBuilding = {
      source,
      address:
        details.addresses.length > 1
          ? undefined
          : fillBuildingDetails(
              emptyFeatureAddress(),
              record,
              details,
              candidate,
              false,
              locale,
              streets,
            ),
      names,
      selectedName:
        record.names[ADDRESS_LOCALES[locale]] ||
        record.name ||
        Object.values(record.names).find(Boolean) ||
        m.address_section_building(),
      mismatch,
      currentName,
      needsAddress: details.addresses.length > 1,
    }
    onChange(
      fillBuildingDetails(
        address,
        record,
        details,
        candidate,
        hasLocation,
        locale,
        streets,
      ),
    )
  } catch {
    if (request === buildingRequest) buildingFailed = true
  } finally {
    if (request === buildingRequest) buildingLoading = false
  }
}
/** Apply one of multiple published spatial candidates while retaining all existing edits.
 * @param candidate Explicit address choice. @returns Nothing.
 */
function chooseBuildingAddress(candidate: BuildingAddressCandidate): void {
  if (!buildingSelection) return
  const { name, source, details, locale, streets, mismatch, currentName } =
    buildingSelection
  const next = fillBuildingDetails(
    address,
    name,
    details,
    candidate,
    hasLocation,
    locale,
    streets,
  )
  onChange(next)
  selectedBuilding = {
    source: {
      ...source,
      addressId: candidate.id,
    },
    address: fillBuildingDetails(
      emptyFeatureAddress(),
      name,
      details,
      candidate,
      false,
      locale,
      streets,
    ),
    names: {
      ...name.names,
      ...(name.name ? { und: name.name } : {}),
    },
    selectedName:
      name.names[ADDRESS_LOCALES[locale]] ||
      name.name ||
      Object.values(name.names).find(Boolean) ||
      m.address_section_building(),
    mismatch,
    currentName,
    needsAddress: false,
  }
  buildingSelection = null
}

/** Start Location association from the resolved catalogue building selection.
 * @returns Nothing; association review owns the next confirmation.
 */
function makeSelectedBuildingActive(): void {
  if (!selectedBuilding?.address || selectedBuilding.needsAddress) return
  onMakeBuildingActive?.({
    source: selectedBuilding.source,
    address: selectedBuilding.address,
    names: selectedBuilding.names,
  })
}
// Address selectors use the neutral menu surface, including the portalled viewport and options.
const addressSelectContentClass =
  'bg-panel! [&>div]:bg-transparent! [&_[role=option]]:bg-transparent! [&_[role=option][data-highlighted]]:bg-foreground/5! [&_[role=option][data-state=checked]]:bg-foreground/5!'
const uid = $props.id()
let accessHintBeforeEdit = $state<Partial<Record<string, string>>>({})
let replacingNames = $state<Record<string, boolean>>({})
let typeOverrides = $state<Record<string, boolean>>({})
let phaseTypes = $state<Record<string, PhaseEditorType>>({})
let phaseDrafts = $state<Record<string, string | undefined>>({})
const phaseTimers = new Map<LocaleKey, ReturnType<typeof setTimeout>>()
onDestroy(() => phaseTimers.forEach(clearTimeout))
/** Explain a phase conversion without blocking or dropping the user's text.
 * @param locale Edited locale. @param message Conversion explanation. @returns Nothing.
 */
function explainPhase(locale: LocaleKey, message: string): void {
  const key = `${locale}-phaseExpression`
  referenceNotice[key] = message
  referenceNoticeOpen[key] = true
  clearTimeout(noticeTimers.get(key))
  noticeTimers.set(
    key,
    setTimeout(() => {
      referenceNoticeOpen[key] = false
      referenceNotice[key] = ''
    }, 5000),
  )
}
/** Accept free typing, reserving extraction for complete Phase/Stage words after a pause.
 * @param value Typed text. @param locale Edited language. @returns Nothing; updates the draft and schedules normalization.
 */
function editPhase(value: string, locale: LocaleKey): void {
  clearTimeout(phaseTimers.get(locale))
  let type = phaseTypes[locale] ?? phaseEditorValue(address, locale).type
  phaseDrafts[locale] = value
  if (type !== 'named' && !validPhaseReference(value)) {
    type = 'named'
    phaseTypes[locale] = type
    explainPhase(locale, m.address_phase_switched_to_name())
  }
  if (locale !== 'en' && type !== 'named') {
    const other = locale === 'zhHant' ? 'zhHans' : 'zhHant'
    if (phaseEditorValue(address, other).type !== 'named') {
      phaseDrafts[other] = value
      clearTimeout(phaseTimers.get(other))
    }
  }
  onChange(setPhaseEditorValue(address, locale, type, value))
  phaseTimers.set(
    locale,
    setTimeout(() => {
      const match = /^(Phase|Stage)(?:\s+(.+))?$/i.exec(value.trim())
      if (!match || !validPhaseReference(match[2] ?? '')) return
      const inferred = match[1].toLowerCase() as 'phase' | 'stage'
      phaseTypes[locale] = inferred
      phaseDrafts[locale] = match[2] ?? ''
      if (locale !== 'en') {
        const other = locale === 'zhHant' ? 'zhHans' : 'zhHant'
        if (phaseEditorValue(address, other).type !== 'named')
          phaseDrafts[other] = phaseDrafts[locale]
      }
      onChange(setPhaseEditorValue(address, locale, inferred, phaseDrafts[locale]!))
      explainPhase(locale, m.address_floor_type_inferred({ type: match[1] }))
    }, 650),
  )
}
/** Sync primary-language type choices while retaining explicit secondary-language choices.
 * @param field Typed component. @param locale Edited locale. @param type Chosen form type.
 * @returns Nothing; commits a coherent multilingual draft.
 */
function chooseLocalizedType(
  field: 'blockExpression' | 'phaseExpression',
  locale: LocaleKey,
  type: string,
): void {
  if (locale !== getLocaleKey()) typeOverrides[`${locale}-${field}`] = true
  let next = address
  for (const target of locale === getLocaleKey() ? locales : [locale]) {
    if (target !== locale && typeOverrides[`${target}-${field}`]) continue
    if (field === 'blockExpression') {
      const block = getAddressPresentationLocale(next, target)
      next = setAddressBlock(
        next,
        target,
        type,
        String(block.blockRef ?? ''),
        block.blockTypeBeforeNumber === true ||
          (block.blockTypeBeforeNumber == null && target === 'en'),
      )
    } else {
      const current = phaseEditorValue(next, target)
      clearTimeout(phaseTimers.get(target))
      phaseDrafts[target] = undefined
      const effectiveType =
        type !== 'named' && !validPhaseReference(current.value)
          ? 'named'
          : (type as PhaseEditorType)
      phaseTypes[target] = type as PhaseEditorType
      // Let the select commit its choice before reflecting a text-preserving fallback.
      if (effectiveType !== type)
        void tick().then(() => {
          phaseTypes[target] = effectiveType
        })
      next = setPhaseEditorValue(next, target, effectiveType, current.value)
      if (effectiveType !== type)
        explainPhase(target, m.address_phase_switched_to_name())
    }
  }
  onChange(next)
}
let explicitFloorType = $state<FloorType | undefined>()
let floorDraft = $state<string | undefined>()
let floorNotice = $state('')
let floorNoticeOpen = $state(false)
let floorInputTimer: ReturnType<typeof setTimeout> | undefined
let floorNoticeTimer: ReturnType<typeof setTimeout> | undefined
onDestroy(() => {
  clearTimeout(floorInputTimer)
  clearTimeout(floorNoticeTimer)
})
/** Resolve a paused or completed floor entry, keeping only its reference in the input.
 * @param locale Edited language. @returns Nothing; updates the composed expression and explains extracted terms.
 */
function normalizeFloorInput(locale: LocaleKey): void {
  clearTimeout(floorInputTimer)
  if (floorDraft === undefined) return
  const parsed = parseFloorReference(
    floorDraft,
    FloorTypeSchema.parse(getStructuredAddressType(address, 'floorExpression')),
  )
  explicitFloorType = parsed.floorType
  floorDraft = parsed.floorRef
  onChange(setAddressFloorReference(address, parsed.floorRef, parsed.floorType))
  if (parsed.extracted) explainFloor(parsed.floorType, locale)
}

/** Explain the type extracted from a pasted floor expression.
 * @param type Inferred type. @param locale Active display language.
 * @returns Nothing.
 */
function explainFloor(type: FloorType, locale: LocaleKey): void {
  floorNotice = m.address_floor_type_inferred({
    type: addressTerm(floorTerms[type], locale),
  })
  floorNoticeOpen = true
  clearTimeout(floorNoticeTimer)
  floorNoticeTimer = setTimeout(() => {
    floorNoticeOpen = false
    floorNotice = ''
  }, 5000)
}
let referenceDrafts = $state<Record<string, string | undefined>>({})
let referenceNotice = $state<Record<string, string>>({})
let referenceNoticeOpen = $state<Record<string, boolean>>({})
const referenceTimers = new Map<string, ReturnType<typeof setTimeout>>()
const noticeTimers = new Map<string, ReturnType<typeof setTimeout>>()
onDestroy(() => {
  referenceTimers.forEach(clearTimeout)
  noticeTimers.forEach(clearTimeout)
})
/** Normalize unit/block entries after a pause or blur, with a brief explanation.
 * @param field Reference field. @param locale Edited language. @returns Nothing.
 */
function normalizeReference(
  field: 'unitExpression' | 'blockExpression',
  locale: LocaleKey,
): void {
  const key = `${locale}-${field}`
  clearTimeout(referenceTimers.get(key))
  const raw = referenceDrafts[key]
  if (raw === undefined) return
  let label = ''
  if (field === 'unitExpression') {
    const parsed = parseUnitReference(
      raw,
      UnitTypeSchema.parse(getStructuredAddressType(address, field)),
    )
    referenceDrafts[key] = parsed.unitRef
    onChange(
      setStructuredAddressExpression(
        address,
        locale,
        field,
        parsed.unitRef,
        parsed.unitType,
      ),
    )
    if (parsed.extracted) label = addressTerm(unitTerms[parsed.unitType], locale)
  } else {
    const block = getAddressPresentationLocale(address, locale)
    const parsed = parseBlockReference(raw, String(block.blockType || 'block'))
    referenceDrafts[key] = parsed.blockRef
    if (locale !== 'en') {
      const otherKey = `${locale === 'zhHant' ? 'zhHans' : 'zhHant'}-${field}`
      referenceDrafts[otherKey] = parsed.blockRef
      clearTimeout(referenceTimers.get(otherKey))
    }
    onChange(
      setAddressBlock(
        address,
        locale,
        parsed.blockType,
        parsed.blockRef,
        block.blockTypeBeforeNumber === true ||
          (block.blockTypeBeforeNumber == null && locale === 'en'),
      ),
    )
    if (parsed.extracted) label = addressBlockTypeLabel(parsed.blockType, locale)
  }
  if (label) {
    referenceNotice[key] = m.address_floor_type_inferred({ type: label })
    referenceNoticeOpen[key] = true
    clearTimeout(noticeTimers.get(key))
    noticeTimers.set(
      key,
      setTimeout(() => {
        referenceNoticeOpen[key] = false
        referenceNotice[key] = ''
      }, 5000),
    )
  }
}
const labels = $derived<Record<EditableAddressField, string>>({
  formattedAddress: m.feature_address_formattedAddress(),
  buildingName: m.feature_address_buildingName(),
  buildingNumberExpression: m.feature_address_buildingNumberExpression(),
  blockExpression: m.feature_address_blockExpression(),
  phaseExpression: m.feature_address_phaseExpression(),
  premisesName: m.feature_address_premisesName(),
  streetName: m.feature_address_streetName(),
  floorExpression: m.feature_address_floorExpression(),
  unitExpression: m.feature_address_unitExpression(),
  unitPortion: m.feature_address_unitPortion(),
  accessHint: m.feature_address_accessHint(),
})
// Display text and access directions do not constitute structured address components.
const hasStructuredAddress = $derived(
  buildingStreets.length > 0 || hasStructuredAddressComponents(address),
)
let floorRoot = $state<HTMLFieldSetElement>()
const featureRows = $derived(featureFloors && isEditing ? featureLevels(address) : [])
const venueLevelFields = $derived(
  featureFloors &&
    isEditing &&
    (featureRows.length || address.unitDetails?.floorRef === null)
    ? featureFloorFields
    : locationFields,
)
const onAddVenueLevel = $derived(
  featureFloors ? (featureRows.length ? undefined : addFeatureLevel) : addLocationLevel,
)

/** Append a blank row without reordering the input before blur.
 * @returns Completion after focusing the new reference.
 */
async function addFeatureLevel(): Promise<void> {
  if (featureRows.length >= 100) return
  onChange(
    setFeatureLevels(address, [...featureRows, { floorType: 'F', floorRef: '' }]),
  )
  await tick()
  floorRoot
    ?.querySelectorAll<HTMLInputElement>('input[aria-label]')
    .item(featureRows.length - 1)
    ?.focus()
}
const availableFields = $derived(
  EDITABLE_ADDRESS_FIELDS.filter(
    field =>
      (!hideDisplayAddress || field !== 'formattedAddress') &&
      (!buildingStreets.length ||
        (field !== 'streetName' && field !== 'buildingNumberExpression')) &&
      ((showAccessHints && locationKind !== 'address') || field !== 'accessHint') &&
      (show3dAddressOptions ||
        !['floorExpression', 'unitExpression', 'unitPortion'].includes(field)),
  ),
)
// Keep missing values discoverable when an older override hides whole shared components.
const sharedAddress = $derived(
  originalSource?.()?.addressOwned ? originalSource?.()?.position?.address : undefined,
)
const visibleFields = $derived(
  availableFields.filter(
    field =>
      field === 'formattedAddress' ||
      addedFields.includes(field) ||
      Object.keys(address.overrides).some(
        tag => !addressLocaleKey(tag) && Boolean(additionalLocaleValue(tag, field)),
      ) ||
      (field === 'accessHint' &&
        Object.values(address.accessHints ?? {}).some(value => value?.trim())) ||
      locales.some(
        locale =>
          ownsAddressComponent(originalSource?.(), address, locale, field) ||
          Boolean(addressComponentValue(address, locale, field)) ||
          (sharedAddress &&
            Boolean(addressOriginal(originalSource?.(), address, locale, field))) ||
          (!dismissedFields[field] &&
            !['buildingName', 'streetName', 'premisesName'].includes(field) &&
            Object.hasOwn(address.overrides[ADDRESS_LOCALES[locale]] ?? {}, field) &&
            address.overrides[ADDRESS_LOCALES[locale]]?.[field] !== null),
      ),
  ),
)
$effect(() => {
  hasAvailableParts =
    Boolean(locationParts) ||
    addableAddressParts.length > 0 ||
    canAddAccessHint ||
    canAddAccessibility ||
    Boolean(contactOptions.length || offerBrand)
})
const addableAddressParts = $derived(
  availableFields.filter(
    field =>
      field !== 'accessHint' &&
      (field === 'floorExpression' && (venueLevelFields || onAddVenueLevel)
        ? Boolean(onAddVenueLevel)
        : !visibleFields.includes(field)),
  ),
)
const canAddAccessHint = $derived(
  availableFields.includes('accessHint') && !visibleFields.includes('accessHint'),
)
const examples = {
  formattedAddress: m.address_example_display,
  unitPortion: m.address_example_portion,
  unitExpression: m.address_example_unit,
  floorExpression: m.address_example_floor,
  blockExpression: m.address_example_block,
  phaseExpression: m.address_example_phase,
  premisesName: m.address_example_premises,
  buildingName: m.address_example_building,
  buildingNumberExpression: m.address_example_number,
  streetName: m.address_example_street,
  accessHint: m.address_example_access,
}
let localLocaleState = $state<ProfileLocaleState>({
  selectedLocales: ['en', 'zh-Hant', 'zh-Hans'],
  visibleLocales: ['en', 'zh-Hant', 'zh-Hans'],
  expanded: false,
})
const addressLocaleState = $derived(localeState ?? localLocaleState)
// Linked names can have translations even when the address and Feature title do not.
const locationNames = $derived(
  Object.fromEntries(
    Object.entries(activeLocationNames)
      .filter(([, name]) => name?.trim())
      .map(([tag, name]) => [normalizeContentLocale(tag) ?? tag, name]),
  ),
)
const contentLocales = $derived(
  normalizeContentLocales([
    ...Object.keys(locationNames),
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
  normalizeContentLocales([
    ...addressLocaleState.selectedLocales,
    ...contentLocales,
  ]).filter(tag => !/^und(?:-|$)/i.test(tag)),
)
const currentNameLocale = $derived(normalizeContentLocales([getLocaleKey()])[0])
const shownLocales = $derived(
  displayedLocales(
    {
      selectedLocales,
      visibleLocales: [
        ...addressLocaleState.visibleLocales,
        ...selectedLocales.filter(
          tag => !addressLocaleState.selectedLocales.includes(tag),
        ),
      ],
    },
    translations,
  ),
)
const primaryFirstLocales = $derived(
  translations
    ? nameLocales(shownLocales, currentNameLocale)
    : nameLocales(selectedLocales, currentNameLocale).slice(0, 1),
)
// Order visible viewer rows without reselecting languages hidden in the toolbar.
const viewerLocales = $derived(translations ? primaryFirstLocales : shownLocales)
const viewerPrimary = $derived(translations ? currentNameLocale : selectedLocales[0])
// Only omit the locale used by the linked header. Equal spellings across recorded locales are intentional.
const viewerNameRows = $derived.by(() => {
  if (isEditing || !translations || !identityFields) return []
  const headerLocale = locationNames[currentNameLocale]
    ? currentNameLocale
    : Object.keys(locationNames)[0]
  return viewerLocales.flatMap(tag => {
    const value = locationNames[tag]?.trim()
    return value && tag !== headerLocale ? [{ tag, value }] : []
  })
})
// Show all display languages together. In single-language mode the header can carry the primary.
const displayAddressRows = $derived(
  viewerLocales.flatMap(tag => {
    const locale = addressLocaleKey(tag)
    const value =
      primaryDisplay?.(tag) ??
      (locale
        ? getAddressDisplay(
            address,
            locale,
            divisions,
            locationKind,
            coordinates,
            venueLevels,
          )
        : additionalLocaleValue(tag, 'formattedAddress'))
    return value.trim() ? [{ tag, value }] : []
  }),
)
const viewerDisplayAddressRows = $derived(
  !translations && (hideDisplayAddress || hasStructuredAddress)
    ? displayAddressRows.filter(({ tag }) => tag !== selectedLocales[0])
    : displayAddressRows,
)
const activeLocales = $derived(
  shownLocales.flatMap(tag => {
    const key = addressLocaleKey(tag)
    return key ? [key] : []
  }),
)
/** Resolve structured address languages without treating other content languages as English.
 * @param tag Content language tag. @returns Supported structured locale, if present.
 */
function addressLocaleKey(tag: string): LocaleKey | undefined {
  return locales.find(key => ADDRESS_LOCALES[key] === tag.toLowerCase())
}
let animateLocales = $state(false)
let localeFrame = 0
onDestroy(() => {
  if (localeFrame) cancelAnimationFrame(localeFrame)
})
/** Accept shared form-local visibility and ordering.
 * @param state New locale state. @returns Nothing.
 */
function changeLocaleState(state: ProfileLocaleState): void {
  animateLocales = true
  cancelAnimationFrame(localeFrame)
  localeFrame = requestAnimationFrame(() => {
    animateLocales = false
  })
  localLocaleState = state
  translations = state.expanded
  onLocaleStateChange?.(state)
}
/** Read additional content languages without borrowing another language's text.
 * @param tag Content language. @param field Address field. @returns Exact localized text.
 */
function additionalLocaleValue(tag: string, field: EditableAddressField): string {
  const key = tag.toLowerCase()
  if (field === 'formattedAddress' && primaryDisplay) return primaryDisplay(tag)
  if (field === 'accessHint') return address.accessHints?.[key] ?? ''
  const content =
    address.association?.content ??
    address.canonical?.content ??
    address.source.canonical?.content ??
    address.source.authored
  const raw = address.source.rawSource.data as
    | { attributes?: { i18n?: Record<string, Record<string, unknown>> } }
    | undefined
  const row = Object.entries(content?.i18n ?? raw?.attributes?.i18n ?? {}).find(
    ([locale]) => locale.toLowerCase() === key,
  )?.[1]
  const corrections = address.overrides[key] ?? {}
  const value = Object.hasOwn(corrections, field)
    ? corrections[field]
    : Object.entries(row ?? {}).find(([name]) => name === field)?.[1]
  return typeof value === 'string' ? value : ''
}
/** Store additional content languages as explicit draft corrections.
 * @param tag Content language. @param field Edited field. @param value Authored text.
 * @returns Nothing; source identity stays intact.
 */
function editAdditionalLocale(
  tag: string,
  field: EditableAddressField,
  value: string,
): void {
  const key = tag.toLowerCase()
  onChange(
    field === 'accessHint'
      ? {
          ...address,
          accessHints: { ...address.accessHints, [key]: value.trim() || null },
        }
      : setAddressOverride(address, key, field, value.trim() || null),
  )
}

/** Reserve reference-entry space beside intrinsic type selectors before the owning layout fits side panels.
 * @param node Editor root. @param signature Visible fields and selected labels. @returns Observer lifecycle.
 */
function measureEditorMinimum(
  node: HTMLElement,
  signature: string,
): { update: (signature: string) => void; destroy: () => void } {
  let frame = 0
  let disposed = false
  const measure = (): void => {
    const widths = [
      ...node.querySelectorAll<HTMLElement>(
        '#address-floorExpression-type, #address-unitExpression-type, #address-en-floorExpression, #address-en-unitExpression',
      ),
    ].map(element => element.getBoundingClientRect().width)
    // A 48px numeric reference plus its 8px gap stays usable without reserving a wide prose input.
    const required = Math.ceil(
      Math.max(560, widths.reduce((sum, width) => sum + width, 0) + 256),
    )
    if (minimumEditorWidth !== required) minimumEditorWidth = required
  }
  const schedule = (): void => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(measure)
  }
  const observer =
    typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(schedule)
  const update = (_signature: string): void => {
    void tick().then(() => {
      if (disposed) return
      observer?.disconnect()
      node
        .querySelectorAll<HTMLElement>(
          '#address-floorExpression-type, #address-unitExpression-type, input[id$="-floorExpression"], input[id$="-unitExpression"]',
        )
        .forEach(element => {
          observer?.observe(element)
        })
      schedule()
    })
  }
  update(signature)
  return {
    update,
    destroy: () => {
      disposed = true
      observer?.disconnect()
      cancelAnimationFrame(frame)
    },
  }
}
// Keep semantic rows separate when optional fields have not been added.
const fieldGroups: { fields: EditableAddressField[]; title?: () => string }[] = [
  { fields: ['formattedAddress'] },
  {
    fields: ['unitPortion', 'unitExpression', 'floorExpression'],
    title: () => m.address_section_unit_details(),
  },
  {
    fields: ['buildingName', 'blockExpression'],
    title: () => m.address_section_building(),
  },
  {
    fields: ['phaseExpression', 'premisesName'],
    title: () => m.address_section_premises(),
  },
  {
    fields: ['buildingNumberExpression', 'streetName'],
    title: () => m.address_section_street(),
  },
  { fields: ['accessHint'] },
]
const visibleGroups = $derived(
  fieldGroups
    .map(group => ({
      ...group,
      streetSection: group.fields.includes('streetName'),
      fields: group.fields.filter(
        field =>
          visibleFields.includes(field) ||
          (field === 'floorExpression' && isEditing && venueLevelFields),
      ),
    }))
    .filter(
      group =>
        group.fields.length ||
        (group.streetSection && (streetAddresses || buildingStreets.length)),
    ),
)
// An override may hide every local value while shared components still have open editors.
// Display text and access hints alone are compatible with address matching.
const showEmptyAddressHelp = $derived(
  !hasStructuredAddress &&
    (isEditing
      ? !visibleGroups.some(group => group.title) &&
        (!linkedFields || linkedFields.visible('location'))
      : Boolean(onMatchLocation || !displayAddressRows.length)),
)
/** Invalidate pending building-detail responses before an authored name edit.
 * @returns Nothing; no Location association is changed.
 */
function cancelBuildingNameResolution(): void {
  buildingRequest++
  buildingLoading = false
  buildingFailed = false
  buildingSelection = null
  selectedBuilding = null
}

/** Translate the Part from one source into its empty languages without replacing edits made in flight.
 * @param source Source language selected beside the Part heading.
 * @returns Resolves after all missing translations have been applied together.
 */
async function translatePart(source: Locale): Promise<void> {
  const originalAddress = address
  const generation = translationGeneration
  const sourceKey = toLocaleKey(source)
  const text = addressComponentValue(address, sourceKey, 'unitPortion')
  const targets = activeLocales.filter(
    locale =>
      locale !== sourceKey &&
      !addressComponentValue(address, locale, 'unitPortion').trim(),
  )
  // Gather translations before updating the draft so a partial response cannot invalidate another target.
  const results = await Promise.all(
    targets.map(async locale => {
      const [translated] = await translateText(source, ADDRESS_LOCALES[locale], [text])
      return { locale, translated }
    }),
  )
  // Preserve any Part edits made while the translation was in flight.
  if (
    !translationActive ||
    !isEditing ||
    generation !== translationGeneration ||
    address !== originalAddress
  )
    return
  let next = address
  for (const { locale, translated } of results) {
    if (translated) next = setAddressExpression(next, locale, 'unitPortion', translated)
  }
  onChange(next)
}
/** Read the authored locale without display fallbacks, so missing translations remain editable targets.
 * @param locale Requested editor locale. @returns Its saved hint, or an empty string.
 */
function accessHintValue(locale: string): string {
  const key =
    addressLocaleKey(locale) ??
    (locales.includes(locale as LocaleKey) ? (locale as LocaleKey) : undefined)
  return address.accessHints?.[key ? ADDRESS_LOCALES[key] : locale.toLowerCase()] ?? ''
}
// Review authored directions without translating structured address identities or numbers.
const accessReview = new MultilingualReview(
  () =>
    selectedLocales.map(locale => ({
      key: `accessHint:${locale}`,
      field: 'accessHint',
      locale,
      value: accessHintValue(locale),
      set: (text: string) => editAdditionalLocale(locale, 'accessHint', text),
    })),
  () => isEditing && visibleFields.includes('accessHint'),
  () =>
    changeLocaleState({
      ...addressLocaleState,
      expanded: true,
      visibleLocales: selectedLocales,
    }),
)
const accessHintSources = $derived(
  selectedLocales.filter(locale => accessHintValue(locale).trim()),
)
let accessHintTranslationSource = $state<string | null>(null)
let accessHintTranslationFailed = $state(false)

/** Translate access hints into every empty supported language from the selected source.
 * @param source Source language chosen in the shared translation bar.
 * @returns Resolves after applying the complete translation batch or exposing a retryable error.
 * @remarks Existing values and any draft changed during the request are preserved.
 */
async function translateAccessHints(source: string): Promise<void> {
  if (accessHintTranslationSource || !isEditing) return
  const text = accessHintValue(source)
  const targets = selectedLocales.filter(
    locale => locale !== source && !accessHintValue(locale).trim(),
  )
  if (!text.trim() || !targets.length) return
  const originalAddress = address
  const generation = translationGeneration
  accessHintTranslationSource = source
  accessHintTranslationFailed = false
  try {
    // Apply the batch together so one completed request cannot invalidate another target.
    const results = await Promise.all(
      targets.map(async locale => {
        const sourceKey = addressLocaleKey(source)
        const targetKey = addressLocaleKey(locale)
        let translated: string | undefined
        if (sourceKey && targetKey) {
          ;[translated] = await translateText(
            ADDRESS_LOCALES[sourceKey],
            ADDRESS_LOCALES[targetKey],
            [text],
          )
        } else {
          const { translateContentField } = await import(
            '#lib/api/translation.remote.js'
          )
          const result = await translateContentField({ source, target: locale, text })
          if (result.status === 'translated') translated = result.text
        }
        if (!translated?.trim()) throw new Error('Empty access hint translation')
        return { locale, translated }
      }),
    )
    if (
      !translationActive ||
      !isEditing ||
      generation !== translationGeneration ||
      address !== originalAddress
    )
      return
    let next = address
    for (const { locale, translated } of results)
      next = {
        ...next,
        accessHints: { ...next.accessHints, [locale.toLowerCase()]: translated },
      }
    onChange(next)
  } catch {
    if (
      translationActive &&
      isEditing &&
      generation === translationGeneration &&
      address === originalAddress
    )
      accessHintTranslationFailed = true
  } finally {
    accessHintTranslationSource = null
  }
}
/** Count intrinsic control columns shared by every language in an address group.
 * @param field Address field. @returns Number of aligned control tracks.
 */
function fieldColumns(field: EditableAddressField): number {
  return field === 'blockExpression' ? 3 : field === 'phaseExpression' ? 2 : 1
}

/** Resolve the localized block order, retaining the existing default for each language.
 * @param locale Address language. @returns Whether the type precedes the reference.
 */
function blockTypeFirst(locale: LocaleKey): boolean {
  const block = getAddressPresentationLocale(address, locale)
  return (
    block.blockTypeBeforeNumber === true ||
    (block.blockTypeBeforeNumber == null && locale === 'en')
  )
}
</script>

{#snippet blockTypeSelect(locale: LocaleKey)}
  {@const block = getAddressPresentationLocale(address, locale)}
  <SelectField
    contentClass={addressSelectContentClass}
    triggerAttrs={{ 'aria-label': m.address_block_type() }}
    triggerClass="h-12 min-h-12 w-full! gap-2 rounded-md bg-panel! text-foreground! [&_*]:text-foreground! px-2"
    class={String.raw`w-full shrink-0 gap-0! [&_.bits-form\_\_label]:hidden`}
    isEditing={true}
    items={ADDRESS_BLOCK_TYPES.map(code => ({
      value: code,
      label: addressBlockTypeLabel(code, locale),
    }))}
    value={String(block.blockType || 'block')}
    onValueChange={type => chooseLocalizedType('blockExpression', locale, String(type))}
  />
{/snippet}

{#snippet fieldAction(field: EditableAddressField, locale: LocaleKey)}
  {#each Object.keys(referenceNotice).filter(
    key => key.endsWith(`-${field}`) && referenceNotice[key],
  ) as key}
    <SimpleTooltip
      bind:open={referenceNoticeOpen[key]}
      contentProps={{ role: 'status' }}
    >
      {#snippet trigger()}
        <button
          type="button"
          aria-label={referenceNotice[key]}
          class="text-primary flex size-7 items-center justify-center"
        >
          <InfoIcon class="size-4" />
        </button>
      {/snippet}
      {referenceNotice[key]}
    </SimpleTooltip>
  {/each}
  {#if field === 'floorExpression' && floorNotice}
    <SimpleTooltip bind:open={floorNoticeOpen} contentProps={{ role: 'status' }}>
      {#snippet trigger()}
        <button
          type="button"
          aria-label={floorNotice}
          class="text-primary flex size-7 items-center justify-center"
        >
          <InfoIcon class="size-4" />
        </button>
      {/snippet}
      {floorNotice}
    </SimpleTooltip>
  {/if}
  {#if field === 'buildingName' ||
    field === 'streetName' ||
    field === 'premisesName' ||
    !replacingNames[`${locale}-${field}`] ||
    !addressComponentValue(address, locale, field)}
    {#if field !== 'formattedAddress'}
      {@const original = resetAddressComponent(address, field)}
      {@const unchanged = locales.every(
        target => !componentDiffers(address, original, target, field),
      )}
      {@const emptySource = locales.every(
        target => !addressComponentValue(original, target, field),
      )}
      {@const populated =
        field === 'accessHint'
          ? Object.values(address.accessHints ?? {}).some(value => value?.trim())
          : locales.some(target =>
              (field === 'blockExpression'
                ? (referenceDrafts[`${target}-${field}`] ??
                  String(getAddressPresentationLocale(address, target).blockRef ?? ''))
                : addressComponentValue(address, target, field)
              ).trim(),
            ) ||
            Object.keys(address.overrides).some(
              tag => !addressLocaleKey(tag) && additionalLocaleValue(tag, field).trim(),
            )}
      <LocationValueAction
        compact
        label={labels[field]}
        {populated}
        changed={!unchanged && !emptySource}
        cleared={clearedFields[field]}
        onAction={action => {
          translationGeneration++
          if (field === 'buildingName') cancelBuildingNameResolution()
          if (field === 'buildingNumberExpression') {
            numberRequest++
            numberCaveat = null
          }
          if (action === 'clear') {
            clearedFields[field] = true
            addedFields = [...new Set([...addedFields, field])]
          } else {
            addedFields = addedFields.filter(item => item !== field)
            if (action === 'remove') dismissedFields[field] = true
            else delete clearedFields[field]
          }
          if (field === 'floorExpression') {
            explicitFloorType = undefined
            floorDraft = undefined
            floorNotice = ''
            clearTimeout(floorInputTimer)
            clearTimeout(floorNoticeTimer)
          }
          for (const target of locales) {
            delete typeOverrides[`${target}-${field}`]
            delete referenceDrafts[`${target}-${field}`]
            clearTimeout(referenceTimers.get(`${target}-${field}`))
            if (field === 'phaseExpression') {
              delete phaseTypes[target]
              delete phaseDrafts[target]
              clearTimeout(phaseTimers.get(target))
            }
          }
          // Dismissing an empty editor must never restore a deliberately omitted source value.
          if (action === 'reset' || emptySource) onChange(original)
          else if (action === 'clear') onChange(clearAddressComponent(address, field))
        }}
      />
    {/if}
  {/if}
{/snippet}

{#snippet featureFloorFields()}
  <FloorStack
    bind:root={floorRoot}
    levels={featureRows}
    onInfer={type => explainFloor(type, getLocaleKey())}
    onChange={rows => onChange(setFeatureLevels(address, rows))}
  >
    {#snippet actions()}
      {@render fieldAction('floorExpression', getLocaleKey())}
      {#if featureRows.length}
        <button
          type="button"
          class="text-primary rounded px-2 text-xs"
          onclick={addFeatureLevel}
        >
          + {m.location_contact_new()}
        </button>
      {/if}
    {/snippet}
  </FloorStack>
{/snippet}

{#snippet addDetails()}
  {#if addableAddressParts.length}
    <fieldset class="min-w-0">
      <legend class="text-muted-foreground mb-4 text-sm">
        {linkedFields || locationParts ? m.address_parts_rail() : m.address_add_parts()}
      </legend>
      <div class="flex flex-wrap gap-2">
        {#each addableAddressParts as field}
          <Button
            text={field === 'floorExpression' && onAddVenueLevel
              ? m.address_add_floor()
              : labels[field]}
            type="button"
            size="sm"
            style="outline"
            onClick={() =>
              field === 'floorExpression' && onAddVenueLevel
                ? onAddVenueLevel()
                : void addField(field)}
          />
        {/each}
      </div>
    </fieldset>
  {/if}
  {#if canAddAccessHint || canAddAccessibility}
    <fieldset class="min-w-0" class:mt-3={addableAddressParts.length > 0}>
      <legend class="text-muted-foreground mb-4 text-sm">
        {m.address_describe_accessibility()}
      </legend>
      <div class="flex flex-wrap gap-2">
        {#if canAddAccessHint}
          <Button
            text={labels.accessHint}
            type="button"
            size="sm"
            style="outline"
            onClick={() => void addField('accessHint')}
          />
        {/if}
        {#if canAddAccessibility}
          <Button
            text={m.accessibility_mobility_heading()}
            type="button"
            size="sm"
            style="outline"
            onClick={addAccessibility}
          />
        {/if}
      </div>
    </fieldset>
  {/if}
  {@render locationParts?.('brand')}
  {#if offerBrand}
    <fieldset class="min-w-0">
      <legend class="text-muted-foreground mb-3 text-sm">
        {m.location_brand_heading()}
      </legend>
      <Button
        type="button"
        size="sm"
        style="outline"
        text={m.location_brand_title()}
        attrs={{ 'data-add-brands': '' }}
        onClick={() => parts?.brand?.()}
      />
    </fieldset>
  {/if}
  {#if contactOptions.length}
    <fieldset class="min-w-0">
      <legend class="text-muted-foreground mb-3 text-sm">
        {m.location_communications()}
      </legend>
      <div class="flex flex-wrap gap-2">
        {#each contactOptions as field}
          <Button
            type="button"
            size="sm"
            style="outline"
            text={field === 'phoneNumber'
              ? m.location_field_phone()
              : field === 'emails'
                ? m.location_emails()
                : field === 'websites'
                  ? m.location_websites()
                  : m.location_socials()}
            onClick={() => parts?.contacts[field]?.()}
          />
        {/each}
      </div>
    </fieldset>
  {/if}
  {@render locationParts?.('lifecycle')}
{/snippet}

{#if splitColumns && isEditing && recordPanel && locationParts}
  <LocationSidePanel
    fields={addDetails}
    record={recordPanel}
    open={partsOpen}
    overlay={partsOverlay}
    toggle={onToggleParts}
  />
{:else if splitColumns && isEditing}
  <div
    data-address-parts-panel
    class="relative flex min-w-0 flex-col transition-opacity duration-250 motion-reduce:transition-none {independentScroll
      ? 'min-h-0'
      : ''}"
    class:opacity-0={!hasAvailableParts}
    class:pointer-events-none={!hasAvailableParts}
    inert={!hasAvailableParts}
    aria-hidden={!hasAvailableParts}
  >
    <button
      inert={partsOpen}
      aria-hidden={partsOpen}
      type="button"
      aria-label={m.address_parts_show()}
      data-tooltip={m.address_parts_show()}
      aria-expanded="false"
      class="border-border bg-panel text-muted-foreground hover:text-primary absolute top-5 left-0 flex w-8 flex-col items-center gap-3 self-start rounded-md border py-3 transition-[opacity,transform,visibility] duration-200 motion-reduce:transition-none {partsOpen
        ? 'invisible -translate-x-2 opacity-0'
        : 'visible translate-x-0 opacity-100'}"
      onclick={onToggleParts}
    >
      <PanelLeftIcon class="size-4" />
      <span class="text-xs font-medium [writing-mode:vertical-rl]"
        >{linkedFields || locationParts
          ? m.admin__forms_common_fields()
          : m.address_parts_rail()}</span
      ><span class="text-xs tabular-nums"
        >{availableFields.length -
          visibleFields.length +
          Number(canAddAccessibility)}</span
      >
    </button>
    <div
      class="flex min-w-0 flex-col {independentScroll
        ? 'min-h-0'
        : ''} transition-[opacity,transform,visibility] duration-250 ease-out motion-reduce:transition-none {partsOpen
        ? 'visible flex-1 translate-x-0 opacity-100'
        : 'invisible absolute inset-x-0 top-0 -translate-x-3 opacity-0'} {partsOverlay
        ? 'z-30 overflow-visible'
        : 'border-border/60 bg-muted/20 -ml-6 overflow-clip border-r pl-6'} {hasAvailableParts
        ? ''
        : 'hidden'}"
      inert={!hasAvailableParts || !partsOpen}
      aria-hidden={!hasAvailableParts || !partsOpen}
    >
      <!-- Keep the sidebar text stable while its track expands; bounded editors scroll each pane independently. -->
      <section
        class="flex min-w-0 flex-col gap-4 {independentScroll
          ? 'min-h-0 overflow-y-auto overscroll-contain'
          : ''} {partsOverlay
          ? 'absolute left-0 top-3 z-30 w-80 rounded-lg border border-border bg-panel p-4 shadow-lg'
          : 'w-80 flex-1 pr-4 pl-2 pt-2'} transition-[transform,opacity] duration-250 motion-reduce:transition-none {hasAvailableParts
          ? 'translate-x-0 opacity-100'
          : '-translate-x-full opacity-0'}"
        aria-label={linkedFields || locationParts
          ? m.admin__forms_common_fields()
          : m.feature_address_title()}
        data-address-additions
      >
        <div class="shrink-0 space-y-1">
          <div class="flex min-h-10 items-center justify-between gap-2">
            <h2 class="text-lg font-semibold">
              {linkedFields || locationParts
                ? m.admin__forms_common_fields()
                : m.feature_address_title()}
            </h2>
            {#if onToggleParts}
              <button
                type="button"
                aria-label={m.address_parts_hide()}
                data-tooltip={m.address_parts_hide()}
                aria-expanded="true"
                class="text-muted-foreground hover:text-primary flex size-7 items-center justify-center rounded"
                onclick={onToggleParts}
              >
                <PanelLeftIcon class="size-4" />
              </button>
            {/if}
          </div>
          {@render addDetails()}
        </div>
        {#if address.association}
          <!-- Keep metadata in flow at the bottom-right of the Address sidebar. -->
          <div class="mt-auto flex justify-end py-5 text-right">
            <LocationAssociationStatus value={address.association} />
          </div>
        {/if}
      </section>
    </div>
  </div>
{/if}

<section
  use:measureEditorMinimum={`${visibleFields.join(',')}:${getStructuredAddressType(address, 'floorExpression')}:${getStructuredAddressType(address, 'unitExpression')}:${getLocaleKey()}`}
  class="min-w-0 {isEditing
    ? 'space-y-4'
    : 'space-y-1'} [overflow-anchor:none] {independentScroll
    ? 'min-h-0 overflow-y-auto overscroll-contain'
    : ''} {splitColumns && isEditing ? 'pt-2 pb-[320px]' : ''}"
  aria-label={splitColumns ? m.feature_location_title() : m.feature_address_title()}
  data-address-details
  bind:this={editorRoot}
>
  <MultilingualReviewPanel review={accessReview} />
  {#snippet areaSection()}
    {#if venueAreas?.length}
      <section
        class="col-span-6 min-w-0 space-y-1"
        aria-label={m.address_division_area()}
        data-venue-areas
      >
        <h2 class="flex min-h-10 items-center text-lg font-semibold">
          {m.address_division_area()}
        </h2>
        <ul class="border-border/70 divide-border/60 divide-y rounded-xl border">
          {#each venueAreas as area (area.id)}
            <li
              class="min-w-0 px-4 py-4 break-words whitespace-normal"
              data-area-id={area.id}
            >
              {area.names[viewerPrimary] ||
                area.names.en ||
                Object.values(area.names).find(Boolean)}
              {#if area.level}
                <span class="text-muted-foreground">
                  · {formatFloor(area.level, getLocaleKey())}</span
                >
              {/if}
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  {/snippet}
  {#if !isEditing}
    {@render areaSection()}
  {/if}
  <div
    class="flex min-h-10 flex-wrap items-center justify-between gap-2 {splitColumns &&
    isEditing
      ? 'mb-2!'
      : ''}"
  >
    <h2
      class={recordPanel
        ? 'flex min-h-10 shrink-0 items-center gap-2 text-lg font-semibold'
        : 'shrink-0 text-lg font-semibold'}
    >
      {#if recordPanel}
        <AddressIcon class="text-primary size-5 shrink-0" aria-hidden="true" />
      {/if}{splitColumns ? m.feature_location_title() : m.feature_address_title()}
    </h2>
    <div class="flex min-w-0 flex-[1_1_30rem] items-center gap-2 overflow-x-auto">
      {@render identityControls?.()}
      {#if showLocaleToolbar}
        <LocaleToolbar
          class="ml-auto min-w-max shrink-0"
          horizontal
          {selectedLocales}
          visibleLocales={addressLocaleState.visibleLocales}
          expanded={translations}
          options={contentLocaleOptions(getLocaleKey())}
          allowAdd={isEditing}
          {contentLocales}
          onExpandedChange={expanded =>
            changeLocaleState({ ...addressLocaleState, expanded })}
          onChange={change => changeLocaleState({ ...change, expanded: translations })}
        />
      {/if}
      <LinkedFieldsToolbar divider={showLocaleToolbar} />
      {@render identityInfo?.()}
    </div>
  </div>
  {#if isEditing && buildingLoading}
    <span
      role="status"
      aria-label="Loading field values"
      aria-busy="true"
      class="sr-only"
    ></span>
  {/if}
  {#if isEditing && buildingFailed}
    <p role="alert" class="text-muted-foreground text-sm">
      {m.building_details_failed()}
    </p>
  {/if}
  {#if isEditing && buildingSelection && buildingSelection.details.addresses.length > 1}
    <fieldset class="border-border space-y-2 rounded-lg border p-3">
      <legend class="px-1 text-sm font-medium">{m.building_choose_address()}</legend>
      <p class="text-muted-foreground text-xs">
        {m.building_address_candidates_help()}
      </p>
      {#each buildingSelection.details
        .addresses as candidate (`${candidate.id}:${candidate.snapshotId}`)}
        <button
          type="button"
          class="hover:bg-muted focus-visible:outline-primary block w-full rounded-md p-2 text-left text-sm focus-visible:outline-2"
          onclick={() => chooseBuildingAddress(candidate)}
        >
          {candidate.display[ADDRESS_LOCALES[getLocaleKey()]] ||
            candidate.display.en ||
            Object.values(candidate.display)[0]}
        </button>
      {/each}
    </fieldset>
  {/if}
  {#snippet emptyAddressHelp()}
    {#if showEmptyAddressHelp}
      <div
        class="flex min-h-64 flex-col items-center justify-center gap-4 px-6 py-10 text-center"
        data-address-onboarding
      >
        <div class="max-w-sm space-y-2">
          <h3 class="text-foreground text-base font-semibold">
            {m.address_no_structured_components()}
          </h3>
          <p class="text-muted-foreground text-sm leading-relaxed">
            {m.address_match_location_help()}
          </p>
        </div>
        {#if emptyAddressActions}
          {@render emptyAddressActions()}
        {:else if onMatchLocation}
          <Button
            text={m.address_match_location()}
            type="button"
            iconComponent={SearchIcon}
            color="primary"
            onClick={onMatchLocation}
          />
        {/if}
      </div>
    {/if}
  {/snippet}
  {#if !isEditing}
    <AddressReadOnly
      {venueLevels}
      multilingual={translations}
      nameRows={viewerNameRows}
      {animateLocales}
      {divisions}
      {locationKind}
      {addressOverrideFields}
      {address}
      locales={viewerLocales.map(tag => ({ tag, key: addressLocaleKey(tag) }))}
      primaryLocale={viewerPrimary}
      additionalValue={additionalLocaleValue}
      groups={fieldGroups}
      {buildingStreets}
      displayRows={viewerDisplayAddressRows}
      {displayStale}
      {labels}
    />
    {@render emptyAddressHelp()}
    {#if showAccessHints && locationKind !== 'address'}
      {#each viewerLocales as tag (tag)}
        {@const hint = accessHintValue(tag)}
        {#if hint}
          <p
            transition:localeSlide={{
              duration: prefersReducedMotion.current ? 0 : 200,
            }}
            lang={tag}
            class="text-muted-foreground flex items-baseline gap-2 text-sm"
          >
            {#if tag !== viewerPrimary}
              <span class="shrink-0 font-mono text-xs">{shortLocaleLabel(tag)}</span>
            {/if}
            <span class="min-w-0 break-words whitespace-normal">{hint}</span>
          </p>
        {/if}
      {/each}
    {/if}
  {:else}
    <div
      data-location-groups
      class="grid grid-cols-6 items-start gap-x-4 [&>*]:mb-6 [&>*:last-child]:mb-0"
    >
      {@render identityFields?.(translations)}
      {#snippet positionHeading(field: 'location' | 'geometry')}
        {@const label =
          field === 'location' ? m.feature_address_title() : m.linked_marker()}
        {@const hint =
          field === 'location' ? m.linked_address_pending() : m.linked_marker_pending()}
        {#if linkedFields?.available() &&
          linkedFields.visible(field) &&
          (field === 'location' ||
            linkedFields.dirty(field) ||
            linkedFields.addressReset?.available(field))}
          <div
            data-position-part={field}
            class="group/transfer border-border col-span-6 flex min-w-0 flex-wrap items-center gap-2 border-t pt-5"
          >
            <h3 class="text-foreground flex items-center gap-2 text-base font-semibold">
              {#if field === 'geometry'}
                <MarkerIcon class="text-primary size-5" aria-hidden="true" />
              {:else}
                <AddressIcon class="text-primary size-5" aria-hidden="true" />
              {/if}{label}
            </h3>
            {#if linkedFields.addressReset?.discard &&
              linkedFields.dirty(field) &&
              !linkedFields.addressReset.available(field)}
              <button
                type="button"
                data-discard={field}
                class="border-border hover:bg-muted rounded-md border px-2 py-1 text-xs font-medium"
                aria-label={m.forms__reset() + ' · ' + label}
                onclick={() => linkedFields?.addressReset?.discard?.(field)}
              >
                {m.forms__reset()}
              </button>
            {/if}
            {#if linkedFields.addressReset?.available(field)}
              {#if linkedFields.transfer}
                <LocationTransfer {field} />
              {:else}
                <button
                  type="button"
                  class="text-primary rounded px-1 py-1 text-xs underline-offset-4 hover:underline"
                  aria-pressed={linkedFields.addressReset.pending(field)}
                  data-tooltip={hint}
                  onclick={() => linkedFields?.addressReset?.toggle(field)}
                >
                  {linkedFields.addressReset.pending(field)
                    ? m.linked_undo_address()
                    : field === 'geometry'
                      ? m.linked_reset_shared_value()
                      : m.linked_reset_shared_values()}
                </button>
              {/if}
            {/if}
            {#if !linkedFields.addressReset?.pending(field) &&
              !linkedFields.transfer?.sharing(field)}
              <LinkedFieldToggle {field} {label} />
            {/if}
          </div>
        {/if}
      {/snippet}
      {@render positionHeading('geometry')}
      {@render areaSection()}
      <!-- A single grid owns the entire Address hit area, including margins and gaps. -->
      <div
        data-address-section
        class="group/transfer col-span-6 grid min-w-0 grid-cols-6 items-start gap-x-4 [&>*]:mb-6 [&>*:last-child]:mb-0"
      >
        {@render positionHeading('location')}
        {#if hideDisplayAddress && translations}
          <fieldset
            transition:localeSlide={{
              duration: prefersReducedMotion.current ? 0 : 200,
            }}
            inert={Boolean(linkedFields?.addressReset?.pending('location'))}
            hidden={linkedFields && !linkedFields.visible('location')}
            class="border-border/40 @container col-span-6 min-w-0 border-b pb-6"
          >
            <legend class="sr-only">
              {m.feature_address_formattedAddress()}
            </legend>
            <div
              class="grid min-w-0 grid-cols-1 items-start gap-x-6 gap-y-1 @min-[40rem]:grid-cols-2"
            >
              {#each shownLocales.filter(
                tag => tag !== selectedLocales[0],
              ) as tag (tag)}
                {@const locale = addressLocaleKey(tag)}
                <div
                  animate:flip={{ duration: prefersReducedMotion.current ? 0 : 200 }}
                  class="flex min-w-0 items-center gap-2"
                >
                  <span class="text-muted-foreground w-[3em] shrink-0 font-mono text-xs"
                    >{shortLocaleLabel(tag)}</span
                  >
                  {#if locale}
                    <AddressDisplayField
                      {venueLevels}
                      {coordinates}
                      stale={displayStale}
                      {locationKind}
                      {divisions}
                      {address}
                      {locale}
                      displayText={primaryDisplay?.(tag)}
                      isEditing={isEditing && !primaryDisplay}
                      showLocale={translations}
                      localeLabelOutside
                      compact={true}
                      scrollWhenConstrained={true}
                      {onChange}
                    />
                  {:else}
                    <input
                      aria-label={labels.formattedAddress}
                      class="border-border bg-panel h-12 min-w-0 rounded-lg border px-3"
                      readonly={Boolean(primaryDisplay)}
                      value={additionalLocaleValue(tag, 'formattedAddress')}
                      oninput={event =>
                        editAdditionalLocale(
                          tag,
                          'formattedAddress',
                          event.currentTarget.value,
                        )}
                    >
                  {/if}
                </div>
              {/each}
            </div>
          </fieldset>
        {/if}
        {#if showEmptyAddressHelp}
          <div class="col-span-6">
            {@render emptyAddressHelp()}
          </div>
        {/if}
        {#each visibleGroups as {
          fields: group,
          title,
          streetSection,
        }, groupIndex (title ?? group[0])}
          {@const streetNames = group.includes('streetName')}
          {@const primaryFirst = streetNames || group[0] === 'formattedAddress'}
          {@const outerLocale = translations && !primaryFirst}
          <div
            inert={Boolean(linkedFields?.addressReset?.pending('location'))}
            hidden={linkedFields && !linkedFields.visible('location')}
            data-address-group={streetSection ? 'buildingNumberExpression' : group[0]}
            class="col-span-6 min-w-0 {groupIndex
              ? 'border-t border-border/40 pt-6'
              : ''}"
          >
            {#if group[0] === 'formattedAddress'}
              <h3
                class="text-muted-foreground flex h-8 items-center text-xs font-medium"
              >
                {labels.formattedAddress}
              </h3>
            {/if}
            {#if title &&
              !(streetSection && buildingStreets.length && !streetAddresses)}
              <h3 class="text-muted-foreground mb-2 text-xs font-medium">{title()}</h3>
            {/if}
            {#if group[0] === 'accessHint'}
              <div class="group/value mb-3 flex items-center gap-2">
                <h3
                  class="text-foreground flex items-center gap-2 text-base font-semibold"
                >
                  <UnitIcon class="text-primary size-5" aria-hidden="true" />
                  {m.accessibility_entrance_heading()}
                </h3>
                {@render fieldAction('accessHint', getLocaleKey())}
              </div>
            {/if}
            <div
              hidden={!group.length}
              class={group.length > 1
                ? 'max-w-full min-w-0 overflow-x-auto [contain:inline-size_paint]'
                : ''}
            >
              <div
                class={group.length > 1 ? 'grid w-max min-w-full gap-x-4' : ''}
                style:grid-template-columns={group.length > 1
                  ? `${outerLocale ? 'max-content ' : ''}repeat(${group.reduce((count, field) => count + fieldColumns(field), 0)}, max-content)`
                  : undefined}
              >
                {#each group[0] === 'accessHint'
                  ? [shownLocales[0]]
                  : primaryFirst
                    ? primaryFirstLocales
                    : shownLocales as rowTag, rowIndex (rowTag)}
                  {@const rowLocale = addressLocaleKey(rowTag)}
                  {@const showDisplayActions =
                    group[0] === 'formattedAddress' &&
                    rowIndex === 0 &&
                    displayAddressActions}
                  <div
                    data-display-locale={group[0] === 'formattedAddress'
                      ? rowTag
                      : undefined}
                    class="min-w-0 items-start pt-2 first:pt-0 {showDisplayActions
                      ? 'grid grid-cols-[minmax(0,1fr)_auto] gap-2'
                      : group.length > 1
                        ? 'col-span-full grid grid-cols-subgrid'
                        : 'flex gap-2'}"
                  >
                    {#if outerLocale && group[0] !== 'accessHint'}
                      <span
                        class="text-muted-foreground flex h-12 w-[3em] shrink-0 items-center font-mono text-xs"
                        class:mt-8={rowIndex === 0}
                        >{shortLocaleLabel(rowTag)}</span
                      >
                    {/if}
                    <div
                      class="min-w-0 items-start {group[0] === 'accessHint'
                        ? '@container w-full'
                        : ''} {group.length > 1
                        ? 'grid grid-cols-subgrid'
                        : 'flex flex-wrap gap-4'}"
                      style:grid-column={group.length > 1
                        ? `${outerLocale ? 2 : 1} / -1`
                        : undefined}
                      data-address-field-row
                    >
                      {#if !rowLocale && group[0] !== 'accessHint'}
                        {#if rowIndex === 0}
                          {#each group.filter(
                            field =>
                              !(field === 'floorExpression' && venueLevelFields) &&
                              [
                                'floorExpression',
                                'unitExpression',
                                'buildingNumberExpression',
                              ].includes(field),
                          ) as field (field)}
                            <label class="flex min-w-0 flex-col gap-2"
                              ><span class="text-sm font-medium">{labels[field]}</span>
                              <input
                                class="border-border bg-panel h-12 w-28 rounded-lg border px-3"
                                value={addressComponentValue(
                                  address,
                                  getLocaleKey(),
                                  field,
                                )}
                                oninput={event =>
                                  onChange(
                                    setAddressExpression(
                                      address,
                                      getLocaleKey(),
                                      field,
                                      event.currentTarget.value,
                                    ),
                                  )}
                              ></label
                            >
                          {/each}
                        {/if}
                        {#each group.filter(
                          field =>
                            ![
                              'floorExpression',
                              'unitExpression',
                              'buildingNumberExpression',
                            ].includes(field),
                        ) as field (field)}
                          <label
                            style:grid-column={group.length > 1
                              ? `${1 + group.slice(0, group.indexOf(field)).reduce((count, item) => count + fieldColumns(item), 0)} / span ${fieldColumns(field)}`
                              : undefined}
                            class="flex min-w-0 flex-col gap-2"
                          >
                            <span
                              class:sr-only={rowIndex > 0 ||
                                field === 'formattedAddress'}
                              class="text-sm font-medium"
                              >{labels[field]}</span
                            >
                            {#if field === 'streetName'}
                              <span
                                class="text-muted-foreground w-7 text-center font-mono text-xs"
                                >{shortLocaleLabel(rowTag)}</span
                              >
                            {/if}
                            <input
                              class="border-border bg-panel h-12 min-w-0 rounded-lg border px-3 text-base font-medium"
                              aria-label={labels[field]}
                              readonly={field === 'formattedAddress' &&
                                Boolean(primaryDisplay)}
                              value={additionalLocaleValue(rowTag, field)}
                              oninput={event =>
                                editAdditionalLocale(
                                  rowTag,
                                  field,
                                  event.currentTarget.value,
                                )}
                            >
                          </label>
                        {/each}
                      {:else}
                        {#each group as field (field)}
                          {@const structured =
                            field === 'floorExpression' || field === 'unitExpression'}
                          {@const shared =
                            structured || field === 'buildingNumberExpression'}
                          {#if field === 'floorExpression' && venueLevelFields}
                            {#if rowIndex === 0}
                              {@render venueLevelFields()}
                            {/if}
                          {:else if field === 'accessHint'}
                            <fieldset
                              class="w-full min-w-0 @min-[500px]:w-[calc(50%-0.5rem)]"
                            >
                              <legend
                                class="mb-1 flex min-h-7 flex-wrap items-center gap-2 text-sm font-medium"
                              >
                                <UnitIcon
                                  class="text-muted-foreground size-4 shrink-0"
                                  aria-hidden="true"
                                />
                                {labels.accessHint}
                                <FormI18nSourceBar
                                  compact
                                  visible={isEditing && accessHintSources.length > 0}
                                  label={m.address_translate_from()}
                                  sources={accessHintSources.map(locale => ({
                                    locale,
                                    label: addressLocaleKey(locale)
                                      ? addressLocaleLabel(addressLocaleKey(locale)!)
                                      : shortLocaleLabel(locale),
                                    accessibleLabel: `${labels.accessHint}: ${m.address_translate_from()} ${addressLocaleKey(locale) ? addressLocaleLabel(addressLocaleKey(locale)!) : shortLocaleLabel(locale)}`,
                                  }))}
                                  hasTargets={accessHintSources.length <
                                    selectedLocales.length}
                                  busy={accessHintTranslationSource !== null}
                                  busySource={accessHintTranslationSource ?? undefined}
                                  onTranslate={source =>
                                    void translateAccessHints(source)}
                                />
                              </legend>
                              {#if accessHintTranslationFailed}
                                <p role="alert" class="text-destructive text-xs">
                                  {m.address_translate_error()}
                                </p>
                              {/if}
                              {#each shownLocales as locale (locale)}
                                {@const reviewKey = `accessHint:${locale}`}
                                <div class="pt-2 first-of-type:pt-0">
                                  <div
                                    data-missing-translation={(accessReview.started &&
                                      !accessHintValue(locale).trim()) ||
                                      undefined}
                                  >
                                    {#if accessReview.current(reviewKey)}
                                      <TranslationSuggestion
                                        copied={Boolean(
                                          accessReview.proposals[reviewKey]?.copied,
                                        )}
                                        value={accessReview.proposals[reviewKey].value}
                                        label={labels.accessHint}
                                        prefix={shortLocaleLabel(locale)}
                                        onChange={text => {
                                          accessReview.proposals[reviewKey].value = text
                                        }}
                                        onAccept={edited =>
                                          accessReview.accept(reviewKey, edited)}
                                        onReject={() => accessReview.reject(reviewKey)}
                                      />
                                    {:else}
                                      <FormI18nInlineRow
                                        value={accessHintValue(locale)}
                                        label={translations
                                          ? `${labels.accessHint} · ${addressLocaleKey(locale) ? addressLocaleLabel(addressLocaleKey(locale)!) : shortLocaleLabel(locale)}`
                                          : labels.accessHint}
                                        prefix={translations
                                          ? shortLocaleLabel(locale)
                                          : ''}
                                        editable={isEditing}
                                        showVerification={false}
                                        required={false}
                                        issues={undefined}
                                        attrs={{
                                          id: `${uid}-${locale}-access-hint`,
                                          placeholder: examples.accessHint(
                                            {},
                                            {
                                              locale:
                                                ADDRESS_LOCALES[
                                                  addressLocaleKey(locale) ??
                                                    getLocaleKey()
                                                ],
                                            },
                                          ),
                                          oninput: (event: Event) =>
                                            editAdditionalLocale(
                                              locale,
                                              'accessHint',
                                              (event.currentTarget as HTMLInputElement)
                                                .value,
                                            ),
                                        }}
                                        onStart={() => {
                                          accessHintBeforeEdit[locale] =
                                            accessHintValue(locale)
                                        }}
                                        onCancel={() =>
                                          editAdditionalLocale(
                                            locale,
                                            'accessHint',
                                            accessHintBeforeEdit[locale] ?? '',
                                          )}
                                        onClear={() =>
                                          editAdditionalLocale(
                                            locale,
                                            'accessHint',
                                            '',
                                          )}
                                      />
                                    {/if}
                                  </div>
                                </div>
                              {/each}
                            </fieldset>
                          {:else}
                            <fieldset
                              data-address-editor={field}
                              style:grid-column={group.length > 1
                                ? `${1 + group.slice(0, group.indexOf(field)).reduce((count, item) => count + fieldColumns(item), 0)} / span ${fieldColumns(field)}`
                                : undefined}
                              class:hidden={shared && rowIndex > 0}
                              class="group/value min-w-0 max-w-full w-max flex-initial space-y-0 {structured ||
                              field === 'blockExpression' ||
                              field === 'buildingNumberExpression'
                                ? 'shrink-0!'
                                : ''}"
                            >
                              {#if rowIndex === 0}
                                <legend
                                  class={field === 'formattedAddress'
                                    ? 'sr-only'
                                    : 'mb-0 flex h-8 items-center gap-2 px-3 text-sm font-medium'}
                                >
                                  <span
                                    class="flex min-h-7 items-center gap-2 whitespace-nowrap"
                                  >
                                    {field === 'buildingName' ||
                                    field === 'streetName' ||
                                    field === 'premisesName'
                                      ? m.field_name()
                                      : field === 'buildingNumberExpression'
                                        ? m.address_field_number()
                                        : labels[field]}
                                    {@render fieldAction(field, getLocaleKey())}</span
                                  >
                                  {#if field === 'unitPortion' && translations}
                                    {@const sources = activeLocales.filter(locale =>
                                      addressComponentValue(
                                        address,
                                        locale,
                                        field,
                                      ).trim(),
                                    )}
                                    {@const target = activeLocales.find(
                                      locale =>
                                        !addressComponentValue(
                                          address,
                                          locale,
                                          field,
                                        ).trim(),
                                    )}
                                    {#if sources.length && target}
                                      <span
                                        class="inline-flex align-middle [&>div]:min-h-7"
                                      >
                                        <FormI18nTranslationBar
                                          compact
                                          targetLocale={ADDRESS_LOCALES[target]}
                                          availableLocales={sources.map(
                                            locale => ADDRESS_LOCALES[locale],
                                          )}
                                          isEditing={true}
                                          isVisible={true}
                                          onTranslate={source => translatePart(source)}
                                        />
                                      </span>
                                    {/if}
                                  {/if}
                                </legend>
                              {/if}
                              <!-- The legend owns the label. An explicit inner grid avoids Chromium fieldset subgrid clipping. -->
                              <div
                                use:animateAddressColumns={field ===
                                  'blockExpression' || field === 'phaseExpression'}
                                class="grid min-w-0 {field === 'blockExpression'
                                  ? 'grid-cols-[max-content_max-content_max-content]'
                                  : field === 'phaseExpression'
                                    ? 'grid-cols-[max-content_max-content]'
                                    : showDisplayActions
                                      ? 'grid-cols-[minmax(0,1fr)]'
                                      : 'grid-cols-[max-content]'}"
                              >
                                {#each shared
                                  ? rowIndex === 0
                                    ? [getLocaleKey()]
                                    : []
                                  : [rowLocale ?? getLocaleKey()] as locale (locale)}
                                  {@const value =
                                    field === 'formattedAddress'
                                      ? getAddressDisplay(
                                          address,
                                          locale,
                                          divisions,
                                          locationKind,
                                          coordinates,
                                        )
                                      : addressComponentValue(address, locale, field)}
                                  {@const namedPhase =
                                    field === 'phaseExpression' &&
                                    (phaseTypes[locale] ??
                                      phaseEditorValue(address, locale).type) ===
                                      'named'}
                                  {@const inputMinimum =
                                    field === 'unitPortion'
                                      ? '11rem'
                                      : field === 'premisesName'
                                        ? '13rem'
                                        : namedPhase
                                          ? '12rem'
                                          : field === 'buildingNumberExpression'
                                            ? '5rem'
                                            : '4rem'}
                                  {@const suggestions = getExpressionSuggestions(
                                    field,
                                    locale,
                                  )}
                                  <div
                                    data-address-locale={locale}
                                    use:adaptivePlaceholder={field === 'phaseExpression'
                                      ? (namedPhase
                                          ? m.address_phase_named_example
                                          : m.address_phase_reference_example)(
                                          {},
                                          { locale: ADDRESS_LOCALES[locale] },
                                        )
                                      : field === 'unitExpression'
                                        ? m.address_unit_reference_placeholder(
                                            {},
                                            { locale: ADDRESS_LOCALES[locale] },
                                          )
                                        : examples[field](
                                            {},
                                            { locale: ADDRESS_LOCALES[locale] },
                                          )}
                                    class="min-h-12 min-w-0 items-center gap-2 pt-2 first:pt-0 {field ===
                                      'blockExpression' || field === 'phaseExpression'
                                      ? 'col-span-full grid grid-cols-subgrid'
                                      : 'flex flex-wrap'}"
                                  >
                                    {#if field === 'formattedAddress'}
                                      <AddressDisplayField
                                        {venueLevels}
                                        scrollWhenConstrained={Boolean(
                                          showDisplayActions,
                                        )}
                                        {coordinates}
                                        stale={displayStale}
                                        {locationKind}
                                        {divisions}
                                        {address}
                                        {locale}
                                        displayText={primaryDisplay?.(rowTag)}
                                        isEditing={isEditing && !primaryDisplay}
                                        showLocale={translations}
                                        prefix={rowTag === currentNameLocale
                                          ? undefined
                                          : shortLocaleLabel(rowTag)}
                                        localeLabelOutside
                                        {onChange}
                                      />
                                    {:else if field === 'streetName' ||
                                      field === 'buildingName' ||
                                      field === 'premisesName'}
                                      {@const sourceLocales = locales.filter(
                                        source =>
                                          source !== locale &&
                                          addressComponentValue(
                                            address,
                                            source,
                                            field,
                                          ).trim(),
                                      )}
                                      {#if field === 'buildingName' &&
                                        translations &&
                                        !value &&
                                        sourceLocales.length}
                                        <div class="flex min-h-12 items-center gap-2">
                                          <FormI18nTranslationBar
                                            compact
                                            targetLocale={ADDRESS_LOCALES[locale]}
                                            availableLocales={sourceLocales.map(
                                              source => ADDRESS_LOCALES[source],
                                            )}
                                            isEditing={true}
                                            isVisible={true}
                                            onTranslate={async (source, target) => {
                                              const originalAddress = address
                                              const generation = translationGeneration
                                              const sourceValue = addressComponentValue(
                                                address,
                                                toLocaleKey(source),
                                                field,
                                              )
                                              const [translated] = await translateText(
                                                source,
                                                target,
                                                [sourceValue],
                                              )
                                              // Do not replace edits made while the translation was in flight.
                                              if (
                                                translationActive &&
                                                isEditing &&
                                                generation === translationGeneration &&
                                                address === originalAddress &&
                                                translated &&
                                                !addressComponentValue(
                                                  address,
                                                  locale,
                                                  field,
                                                ) &&
                                                addressComponentValue(
                                                  address,
                                                  toLocaleKey(source),
                                                  field,
                                                ) === sourceValue
                                              )
                                                onChange(
                                                  setAddressExpression(
                                                    address,
                                                    locale,
                                                    field,
                                                    translated,
                                                  ),
                                                )
                                            }}
                                          />
                                        </div>
                                      {/if}
                                      <div
                                        class="w-max min-w-0 max-w-full {value &&
                                        !replacingNames[`${locale}-${field}`]
                                          ? ''
                                          : 'min-w-56'}"
                                      >
                                        <AddressNamePicker
                                          prominent={true}
                                          streetPrefix={field === 'streetName'
                                            ? rowTag === currentNameLocale
                                              ? ''
                                              : shortLocaleLabel(rowTag)
                                            : undefined}
                                          onBlur={field === 'buildingName'
                                            ? onBuildingNameBlur
                                            : undefined}
                                          {locale}
                                          detached={field !== 'premisesName' &&
                                            address.detachedNames?.[field]?.[
                                              ADDRESS_LOCALES[locale]
                                            ] === value}
                                          showLocale={false}
                                          family={field === 'streetName'
                                            ? 'streets'
                                            : field === 'premisesName'
                                              ? 'complexes'
                                              : 'buildings'}
                                          {value}
                                          label={labels[field]}
                                          onCustom={text => {
                                            translationGeneration++
                                            if (field === 'buildingName')
                                              cancelBuildingNameResolution()
                                            onChange(
                                              setAddressOverride(
                                                address,
                                                locale,
                                                field,
                                                text,
                                              ),
                                            )
                                          }}
                                          onReplacingChange={replacing =>
                                            (replacingNames[`${locale}-${field}`] =
                                              replacing)}
                                          onSelect={record =>
                                            field === 'buildingName'
                                              ? void selectBuilding(record, locale)
                                              : onChange(
                                                  setAddressName(
                                                    address,
                                                    field,
                                                    record,
                                                  ),
                                                )}
                                        />
                                      </div>
                                    {:else}
                                      {#if field === 'blockExpression' &&
                                        blockTypeFirst(locale)}
                                        {@render blockTypeSelect(locale)}
                                      {/if}
                                      {#if field === 'phaseExpression'}
                                        <SelectField
                                          contentClass={addressSelectContentClass}
                                          triggerAttrs={{
                                            'aria-label':
                                              m.feature_address_phaseExpression(),
                                          }}
                                          triggerClass="h-12 min-h-12 w-full! gap-2 rounded-md bg-panel! text-foreground! [&_*]:text-foreground! px-2"
                                          class={String.raw`w-full shrink-0 gap-0! [&_.bits-form\_\_label]:hidden`}
                                          isEditing={true}
                                          items={[
                                            {
                                              value: 'phase',
                                              label: m.address_phase_type_phase(
                                                {},
                                                { locale: ADDRESS_LOCALES[locale] },
                                              ),
                                            },
                                            {
                                              value: 'stage',
                                              label: m.address_phase_type_stage(
                                                {},
                                                { locale: ADDRESS_LOCALES[locale] },
                                              ),
                                            },
                                            {
                                              value: 'named',
                                              label: `{${m.address_phase_type_named({}, { locale: ADDRESS_LOCALES[locale] })}}`,
                                            },
                                          ]}
                                          value={phaseTypes[locale] ??
                                            phaseEditorValue(address, locale).type}
                                          onValueChange={type =>
                                            chooseLocalizedType(
                                              'phaseExpression',
                                              locale,
                                              String(type),
                                            )}
                                        />
                                      {/if}
                                      {#if field === 'floorExpression'}
                                        <FloorTypeSelect
                                          id="address-floorExpression-type"
                                          {locale}
                                          value={getStructuredAddressType(
                                            address,
                                            field,
                                          )}
                                          onChange={code => {
                                            clearTimeout(floorInputTimer)
                                            explicitFloorType = code
                                            const reference =
                                              floorDraft ??
                                              addressFloorReference(address, locale)
                                            floorDraft = reference
                                            onChange(
                                              setAddressFloorReference(
                                                address,
                                                reference,
                                                explicitFloorType,
                                              ),
                                            )
                                          }}
                                        />
                                      {:else if field === 'unitExpression'}
                                        <SelectField
                                          contentClass={addressSelectContentClass}
                                          id="address-unitExpression-type"
                                          triggerAttrs={{
                                            id: 'address-unitExpression-type',
                                            'aria-label': m.feature_address_unit_type(),
                                          }}
                                          triggerClass="h-12 min-h-12 w-auto! gap-2 rounded-md bg-panel! text-foreground! [&_*]:text-foreground! px-2"
                                          placeholder={m.feature_address_unit_type()}
                                          class={String.raw`w-max shrink-0 gap-0! [&_.bits-form\_\_label]:hidden`}
                                          isEditing={true}
                                          items={UNIT_TYPES.map(code => ({
                                            value: code,
                                            label: addressTerm(unitTerms[code], locale),
                                          }))}
                                          value={getStructuredAddressType(
                                            address,
                                            field,
                                          )}
                                          onValueChange={code => {
                                            const unitType = UnitTypeSchema.parse(code)
                                            onChange(
                                              setStructuredAddressExpression(
                                                address,
                                                locale,
                                                field,
                                                addressUnitReference(address, locale),
                                                unitType,
                                              ),
                                            )
                                          }}
                                        />
                                      {/if}
                                      {#if field === 'unitExpression' &&
                                        getStructuredAddressType(address, field) ===
                                          'X'}
                                        <TextInput
                                          name=""
                                          class="order-last col-span-full w-full"
                                          inputClass="h-10 px-3! text-base! font-medium! bg-transparent text-foreground! placeholder:text-muted-foreground/65!"
                                          controlClass="bg-panel! text-foreground"
                                          isEditing={true}
                                          value={customAddressType(
                                            address,
                                            locale,
                                            field,
                                          )}
                                          placeholder={m.address_custom_type_placeholder(
                                            {},
                                            { locale: ADDRESS_LOCALES[locale] },
                                          )}
                                          inputAttrs={{
                                            'aria-label': m.address_custom_unit_type(),
                                          }}
                                          onValueChange={term =>
                                            onChange(
                                              setCustomAddressUnit(
                                                address,
                                                locale,
                                                addressUnitReference(address, locale),
                                                term ?? '',
                                              ),
                                            )}
                                        />
                                      {:else if field === 'blockExpression' &&
                                        getAddressLocale(address, locale).blockType ===
                                          'other'}
                                        <TextInput
                                          name=""
                                          class="order-last col-span-full w-full"
                                          inputClass="h-10 px-3! text-base! font-medium! bg-transparent text-foreground! placeholder:text-muted-foreground/65!"
                                          controlClass="bg-panel! text-foreground"
                                          isEditing={true}
                                          value={customAddressType(
                                            address,
                                            locale,
                                            field,
                                          )}
                                          placeholder={m.address_custom_type_placeholder(
                                            {},
                                            { locale: ADDRESS_LOCALES[locale] },
                                          )}
                                          inputAttrs={{
                                            'aria-label': m.address_custom_block_type(),
                                          }}
                                          onValueChange={term => {
                                            const block = getAddressPresentationLocale(
                                              address,
                                              locale,
                                            )
                                            onChange(
                                              setAddressBlock(
                                                address,
                                                locale,
                                                'other',
                                                String(block.blockRef ?? ''),
                                                block.blockTypeBeforeNumber === true,
                                                term ?? '',
                                              ),
                                            )
                                          }}
                                        />
                                      {/if}
                                      <TextInput
                                        name=""
                                        id={`address-${locale}-${field}`}
                                        fitValue={true}
                                        fitMinWidth={inputMinimum}
                                        inputClass="h-10 px-3! text-base! font-medium! bg-transparent text-foreground! placeholder:text-muted-foreground/65!"
                                        controlClass="h-12 gap-2 bg-panel! text-foreground [&_span]:text-muted-foreground {field ===
                                          'buildingNumberExpression' && numberError
                                          ? 'border-destructive!'
                                          : ''}"
                                        class={String.raw`gap-0! w-max min-w-0 max-w-full flex-initial [&_.bits-form\_\_label]:hidden`}
                                        value={field === 'blockExpression'
                                          ? (referenceDrafts[`${locale}-${field}`] ??
                                            String(
                                              getAddressPresentationLocale(
                                                address,
                                                locale,
                                              ).blockRef || '',
                                            ))
                                          : field === 'unitExpression'
                                            ? (referenceDrafts[`${locale}-${field}`] ??
                                              addressUnitReference(address, locale))
                                            : field === 'floorExpression'
                                              ? (floorDraft ??
                                                addressFloorReference(address, locale))
                                              : field === 'phaseExpression'
                                                ? (phaseDrafts[locale] ??
                                                  phaseEditorValue(address, locale)
                                                    .value)
                                                : value}
                                        isEditing={true}
                                        placeholder={field === 'phaseExpression'
                                          ? (namedPhase
                                              ? m.address_phase_named_example
                                              : m.address_phase_reference_example)(
                                              {},
                                              { locale: ADDRESS_LOCALES[locale] },
                                            )
                                          : field === 'unitExpression'
                                            ? m.address_unit_reference_placeholder(
                                                {},
                                                { locale: ADDRESS_LOCALES[locale] },
                                              )
                                            : examples[field](
                                                {},
                                                { locale: ADDRESS_LOCALES[locale] },
                                              )}
                                        inputAttrs={{
                                          'aria-label':
                                            translations && !shared
                                              ? `${labels[field]} · ${ADDRESS_LOCALES[locale]}`
                                              : labels[field],
                                          oninput:
                                            field === 'buildingNumberExpression'
                                              ? (event: Event) => {
                                                  numberInput =
                                                    event.currentTarget as HTMLInputElement
                                                }
                                              : undefined,
                                          'aria-invalid':
                                            field === 'buildingNumberExpression' &&
                                            numberError
                                              ? true
                                              : undefined,
                                          'aria-describedby':
                                            field === 'buildingNumberExpression' &&
                                            numberError
                                              ? `${uid}-number-error`
                                              : undefined,
                                          onblur:
                                            field === 'buildingNumberExpression'
                                              ? (event: FocusEvent) =>
                                                  normalizeNumber(
                                                    event.currentTarget as HTMLInputElement,
                                                    locale,
                                                  )
                                              : field === 'blockExpression' ||
                                                  field === 'unitExpression'
                                                ? () => {
                                                    normalizeReference(field, locale)
                                                  }
                                                : field === 'floorExpression'
                                                  ? () => normalizeFloorInput(locale)
                                                  : undefined,
                                          list:
                                            ![
                                              'floorExpression',
                                              'unitExpression',
                                              'blockExpression',
                                              'phaseExpression',
                                            ].includes(field) && suggestions.length
                                              ? `${uid}-${locale}-${field}`
                                              : undefined,
                                        }}
                                        onValueChange={next => {
                                          if (field === 'buildingNumberExpression') {
                                            numberRequest++
                                            numberCaveat = null
                                          }
                                          if (field === 'phaseExpression') {
                                            editPhase(next ?? '', locale)
                                            return
                                          }
                                          if (field === 'floorExpression') {
                                            floorDraft = next ?? ''
                                            clearTimeout(floorInputTimer)
                                            onChange(
                                              setStructuredAddressExpression(
                                                address,
                                                locale,
                                                field,
                                                floorDraft,
                                                FloorTypeSchema.parse(
                                                  getStructuredAddressType(
                                                    address,
                                                    field,
                                                  ),
                                                ),
                                              ),
                                            )
                                            floorInputTimer = setTimeout(
                                              () => normalizeFloorInput(locale),
                                              650,
                                            )
                                            return
                                          }
                                          if (
                                            field === 'unitExpression' ||
                                            field === 'blockExpression'
                                          ) {
                                            const key = `${locale}-${field}`
                                            referenceDrafts[key] = next ?? ''
                                            clearTimeout(referenceTimers.get(key))
                                            referenceTimers.set(
                                              key,
                                              setTimeout(
                                                () => normalizeReference(field, locale),
                                                650,
                                              ),
                                            )
                                            return
                                          }
                                          onChange(
                                            structured
                                              ? setStructuredAddressExpression(
                                                  address,
                                                  locale,
                                                  field as
                                                    | 'floorExpression'
                                                    | 'unitExpression'
                                                    | 'unitPortion',
                                                  next,
                                                  field === 'floorExpression'
                                                    ? explicitFloorType
                                                    : undefined,
                                                )
                                              : setAddressExpression(
                                                  address,
                                                  locale,
                                                  field,
                                                  next,
                                                ),
                                          )
                                        }}
                                      />
                                      {#if field === 'buildingNumberExpression' &&
                                        numberError}
                                        <div class="basis-full">
                                          <p
                                            id={`${uid}-number-error`}
                                            role="alert"
                                            class="text-destructive max-w-72 text-xs"
                                          >
                                            {numberError}
                                          </p>
                                        </div>
                                      {/if}
                                      {#if field === 'buildingNumberExpression' &&
                                        numberCaveat?.key === suggestionKey &&
                                        numberCaveat?.value === value}
                                        <aside
                                          role="status"
                                          class="border-border text-muted-foreground flex max-w-64 items-start gap-2 rounded-md border px-3 py-2 text-xs"
                                        >
                                          <InfoIcon class="mt-0.5 size-4 shrink-0" />
                                          <span>{m.address_map_number_caveat()}</span>
                                          <button
                                            type="button"
                                            aria-label={m.address_map_number_dismiss()}
                                            class="hover:text-foreground focus-visible:outline-primary shrink-0 rounded p-1 focus-visible:outline-2"
                                            onclick={() => (numberCaveat = null)}
                                          >
                                            <XIcon class="size-3" />
                                          </button>
                                        </aside>
                                      {/if}
                                      {#if field === 'blockExpression'}
                                        {@const block = getAddressPresentationLocale(
                                          address,
                                          locale,
                                        )}
                                        {#if !blockTypeFirst(locale)}
                                          {@render blockTypeSelect(locale)}
                                        {/if}
                                        <SimpleTooltip>
                                          {#snippet trigger()}
                                            <button
                                              type="button"
                                              aria-label={m.address_block_type_first()}
                                              aria-pressed={blockTypeFirst(locale)}
                                              class="text-muted-foreground hover:bg-primary/10 hover:text-primary focus-visible:outline-primary flex size-8 shrink-0 items-center justify-center rounded-md focus-visible:outline-2"
                                              onclick={() =>
                                                onChange(
                                                  setAddressBlock(
                                                    address,
                                                    locale,
                                                    String(block.blockType || 'block'),
                                                    String(block.blockRef || ''),
                                                    !blockTypeFirst(locale),
                                                  ),
                                                )}
                                            >
                                              <SwapIcon
                                                class="size-4"
                                                aria-hidden="true"
                                              />
                                            </button>
                                          {/snippet}
                                          {m.address_block_type_first_help(
                                            {},
                                            { locale: ADDRESS_LOCALES[locale] },
                                          )}
                                        </SimpleTooltip>
                                      {/if}
                                    {/if}
                                    {#if field !== 'formattedAddress'}
                                      <ProviderOriginalDot
                                        {field}
                                        compareAddress={ownsAddressComponent(
                                          originalSource?.(),
                                          address,
                                          locale,
                                          field,
                                        )}
                                        shared={originalSource?.()?.shared}
                                        original={addressOriginal(
                                          originalSource?.(),
                                          address,
                                          locale,
                                          field,
                                        )}
                                        {value}
                                      />
                                    {/if}
                                    {#if suggestions.length}
                                      <datalist id={`${uid}-${locale}-${field}`}>
                                        {#each suggestions as suggestion}
                                          <option value={suggestion}></option>
                                        {/each}
                                      </datalist>
                                    {/if}
                                  </div>
                                {/each}
                              </div>
                            </fieldset>
                          {/if}
                        {/each}
                      {/if}
                      {#if !rowLocale &&
                        rowIndex === 0 &&
                        group.includes('floorExpression')}
                        {@render venueLevelFields?.()}
                      {/if}
                    </div>
                    {#if showDisplayActions}
                      {@render displayAddressActions?.()}
                    {/if}
                  </div>
                {/each}
              </div>
            </div>
            {#if streetSection}
              {#if streetAddresses}
                {@render streetAddresses(shownLocales)}
              {:else if buildingStreets.length}
                <AddressReadOnly
                  {address}
                  {buildingStreets}
                  {labels}
                  locales={shownLocales.map(tag => ({
                    tag,
                    key: addressLocaleKey(tag),
                  }))}
                  primaryLocale={selectedLocales[0]}
                  additionalValue={additionalLocaleValue}
                  groups={fieldGroups.filter(item =>
                    item.fields.includes('streetName'),
                  )}
                />
              {/if}
            {/if}
            {#if group.includes('buildingName') &&
              selectedBuilding?.mismatch &&
              (locationKind ?? address.association?.kind) !== 'establishment'}
              <div
                role="status"
                aria-live="polite"
                class="border-warning/40 bg-warning/5 text-foreground mt-3 flex max-w-2xl items-start gap-3 rounded-lg border px-3 py-3 text-sm"
              >
                <WarningIcon
                  class="text-warning mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <div class="min-w-0 space-y-2">
                  <p class="font-medium">
                    {m.address_building_location_mismatch({
                      selected: selectedBuilding.selectedName,
                      current:
                        selectedBuilding.currentName || m.feature_location_title(),
                    })}
                  </p>
                  <p class="text-muted-foreground">
                    {m.address_building_mismatch_help()}
                  </p>
                  {#if selectedBuilding.needsAddress}
                    <p class="text-muted-foreground">
                      {m.address_building_choose_address_before_location()}
                    </p>
                  {:else if onMakeBuildingActive}
                    <Button
                      text={m.address_building_make_location()}
                      labelClasses="max-w-none whitespace-normal break-words text-left"
                      class="h-auto min-h-8 py-1.5"
                      type="button"
                      size="sm"
                      style="outline"
                      onClick={makeSelectedBuildingActive}
                    />
                  {/if}
                </div>
              </div>
            {/if}
          </div>
        {/each}
      </div>
    </div>
    {#if !splitColumns}
      {@render addDetails()}
    {/if}
  {/if}
  {@render operatingPeriod?.()}
  <div class="group/transfer contents">
    {#if isEditing && showAccessibility && ownsAccessibility}
      <LocationTransfer field="accessibility" label={m.accessibility_title()} />
    {/if}
    {#if isEditing && accessibilityVisible && onAccessibilityDraftChange}
      <div
        id={`${uid}-accessibility`}
        inert={Boolean(linkedFields?.transfer?.pending('accessibility'))}
      >
        {#key accessibilityDraftKey}
          <DraftLocationAccessibility
            onRemove={() => {
              accessibilityDismissed = true
              accessibilityAdded = false
              onAccessibilityDraftChange?.(undefined)
            }}
            hideHeading={isEditing && visibleFields.includes('accessHint')}
            value={accessibilityDraft ?? {}}
            onChange={onAccessibilityDraftChange}
          />
        {/key}
      </div>
    {:else if accessibilityVisible && accessibilityLocationId}
      <div
        id={`${uid}-accessibility`}
        class={recordPanel && !isEditing ? 'has-[section]:pt-5' : ''}
      >
        {#key accessibilityLocationId}
          <LocationAccessibility
            standalone={Boolean(recordPanel)}
            readOnly={true}
            onRemove={isEditing
              ? () => {
                  accessibilityDismissed = true
                  accessibilityAdded = false
                }
              : undefined}
            hideHeading={isEditing && visibleFields.includes('accessHint')}
            locationId={accessibilityLocationId}
            startEditing={accessibilityAdded}
          />
        {/key}
      </div>
    {/if}
  </div>
  {#if afterAccessibility}
    <div
      class="grid grid-cols-6 items-start gap-x-4 gap-y-6 {recordPanel && !isEditing
        ? 'has-[section]:pt-5'
        : ''}"
    >
      {@render afterAccessibility(translations)}
    </div>
  {/if}
  {#if isEditing && !splitColumns && address.association}
    <!-- Keep metadata in flow and away from the left-side profile navigation. -->
    <div class="mt-auto flex justify-end py-5 text-right">
      <LocationAssociationStatus value={address.association} />
    </div>
  {/if}
</section>
