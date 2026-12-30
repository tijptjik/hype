<script lang="ts">
// CONTEXT
import { setResponsiveCtx } from '#lib/context/responsive.svelte.js'
import {
  LinkedFields,
  provideLinkedFields,
} from '#lib/bits/patterns/forms/linkedFields/linkedFields.svelte.js'
import { setOriginals } from '#lib/bits/patterns/forms/localLocationAddress/originals.js'
// COMPONENTS
import AddressDetails from '#lib/bits/patterns/forms/formFeatureAddress/AddressDetails.svelte'
import LocationBrands from '#lib/bits/patterns/forms/featureLocation/LocationBrands.svelte'
import LocationBrandEditor from '#lib/bits/patterns/forms/featureLocation/LocationBrandEditor.svelte'
import LocationCommunications from '#lib/bits/patterns/forms/featureLocation/LocationCommunications.svelte'
// DOMAIN
import { emptyFeatureAddress } from '#lib/addresses/featureAddress.js'
import { materializeLocationReset } from '#lib/locations/reset.js'
import { resolveFeatureLocation } from '#lib/locations/resolve.js'
// TYPES
import type { FeatureLocationOverrides, LocationFacts } from '#lib/locations/model.js'
import type { FeatureAddress } from '#lib/addresses/featureAddress.js'

setResponsiveCtx()
const source = emptyFeatureAddress().source
source.authored = {
  scope: 'unknown',
  i18n: {
    en: {
      formattedAddress: '',
      buildingName: 'Library',
      streetName: 'Example Street',
      buildingNumberExpression: '35',
    },
    'zh-hant': { formattedAddress: '', streetName: '示範街' },
    'zh-hans': { formattedAddress: '', streetName: '示范街' },
  },
  unit: null,
  unitI18n: {},
}
let selection = $state<LocationFacts['brands']>([])
const localized = location.hash === '#localized'
const facts: LocationFacts = {
  names: { en: 'Library' },
  phoneNumber: ['+85223456789'],
  websites: ['https://example.org'],
  brands: [
    {
      identifiers: {},
      names: { en: 'Shared gallery', ...(localized ? { 'zh-hant': '共享畫廊' } : {}) },
    },
  ],
  location: { geometry: { type: 'Point', coordinates: [114, 22] }, address: source },
}
const initial = emptyFeatureAddress()
initial.overrides.en = { buildingName: 'Library', streetName: 'Old Street' }
const key = 'fixture-restore'
const restored = sessionStorage.getItem(key)
const overrides: FeatureLocationOverrides = restored
  ? JSON.parse(restored)
  : {
      location: {
        mode: 'override',
        scope: 'address',
        value: { ...facts.location, address: initial.source },
      },
      brands: {
        mode: 'override',
        value: localized
          ? [{ identifiers: {}, names: { en: 'My gallery', 'zh-hant': '我的畫廊' } }]
          : [],
      },
      phoneNumber: { mode: 'override', value: [] },
      websites: { mode: 'override', value: ['https://example.org'] },
    }
const effective = resolveFeatureLocation(facts, facts.location, overrides)
let address = $state<FeatureAddress>(
  overrides.location?.mode === 'inherit'
    ? { ...emptyFeatureAddress(), source }
    : initial,
)
const pending = $state({
  brands: false,
  location: false,
  phoneNumber: false,
  websites: false,
})
const outward = $state<Record<string, boolean>>({})
const owned = (field: string): boolean =>
  field === 'brands' ||
  field === 'location' ||
  field === 'phoneNumber' ||
  field === 'websites'
    ? overrides[field]?.mode === 'override'
    : false
setOriginals(() => ({
  position: facts.location,
  shared: true,
  addressOwned: owned('location'),
}))
provideLinkedFields(
  new LinkedFields(
    () => true,
    () => true,
    () => 'internal',
    () => {},
    {
      available: field => owned(field),
      pending: field => field === 'location' && pending.location,
      toggle: () => (pending.location = !pending.location),
      any: () => owned('location'),
    },
    () => false,
    {
      owned,
      pending: field =>
        field === 'phoneNumber'
          ? pending.phoneNumber
          : field === 'websites' && pending.websites,
      toggle: field => {
        if (field === 'phoneNumber' || field === 'websites')
          pending[field] = !pending[field]
      },
      locales: () => [],
    },
    {
      owned,
      canRelease: () => true,
      canContribute: () => true,
      pending: field => Boolean(pending[field as keyof typeof pending]),
      sharing: field => Boolean(outward[field]),
      toggle: (field, _locale, share) => {
        if (share) outward[field] = !outward[field]
        else if (
          field === 'brands' ||
          field === 'phoneNumber' ||
          field === 'websites' ||
          field === 'location'
        )
          pending[field] = !pending[field]
      },
    },
  ),
)
function save(): void {
  const result = materializeLocationReset({
    reset: {
      expectedRevision: 'fixture',
      names: [],
      location: false,
      brands: pending.brands,
      address: pending.location,
      phoneNumber: pending.phoneNumber,
      websites: pending.websites,
    },
    facts,
    locationFacts: facts,
    overrides,
    data: {},
    i18n: { en: {} },
  })
  sessionStorage.setItem(key, JSON.stringify(result.overrides))
}
</script>
<main class="bits-theme mx-auto max-w-5xl p-4">
  <button type="button" onclick={save}>Save fixture</button>
  {#snippet afterAccessibility()}
    <LocationBrandEditor
      inline
      association={{
        version: 'fixture',
        brandMode: 'override',
        effective,
        sharedBrands: facts.brands,
      }}
      isEditing
      onChange={edit => {
        selection = edit.choice.mode === 'override' ? edit.choice.value : []
      }}
    />
    {#if selection?.length}
      <LocationBrands brands={selection} />
    {/if}
    <LocationCommunications
      shared
      originals={{ phoneNumber: facts.phoneNumber, websites: facts.websites }}
      value={effective}
      isEditing={true}
    />
  {/snippet}
  <AddressDetails
    address={pending.location ? { ...emptyFeatureAddress(), source } : address}
    {afterAccessibility}
    locationKind="establishment"
    isEditing={true}
    onChange={next => (address = next)}
  />
</main>
