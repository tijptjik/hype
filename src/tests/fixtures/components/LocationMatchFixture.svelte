<script lang="ts">
// CONTEXT
import { setResponsiveCtx } from '#lib/context/responsive.svelte.js'
// COMPONENTS
import Section from '#lib/bits/patterns/forms/featureLocation/FeatureLocationSection.svelte'
import FormFeatureAddress from '#lib/bits/patterns/forms/formFeatureAddress/FormFeatureAddress.svelte'
// ADDRESS
import { emptyFeatureAddress } from '#lib/addresses/featureAddress.js'
import { structurePlaceAddress } from '#lib/addresses/nameCatalogue.js'
// TYPES
import type { DraftLocationSearchResult } from '#lib/bits/patterns/forms/featureLocation/draftLocationSearch.types.js'
setResponsiveCtx().setWindowDimensions(window.innerWidth, window.innerHeight)
let draft = $state.raw<DraftLocationSearchResult>()
let isEditing = $state(true)
const address = structurePlaceAddress(
  emptyFeatureAddress({ en: 'G/F, 29 Des Voeux Road Central' }),
  [{ id: 'street', names: { en: 'Des Voeux Road Central' }, divisionCodes: ['CW'] }],
)
</script>
<div class="bg-background text-foreground mx-auto max-w-4xl p-6">
  <Section
    address={draft?.address ?? address}
    pendingLocation={draft}
    onAssociationSelected={result => (draft = result)}
    featureName="Add Cyanide to Taste"
    featureId="5jvsbc3U9K5L"
    projectId="fixture"
    coordinates={[114.152, 22.34]}
    modifiedAt=""
    {isEditing}
    onStartEditing={() => (isEditing = true)}
    onCancelEditing={() => (isEditing = false)}
    isDirty={false}
    onMapCandidates={() => {}}
    onAddressSelected={() => {}}
    onPolicyEdit={() => {}}
    onSourceUpdate={async () => {}}
  >
    {#snippet children(
      control,
      results,
      hideDetails,
      accepted,
      lookup,
      actions,
      mapControls,
      _allow3d,
      _accessibilityLocationId,
      _locationKind,
      _syncControl,
      onMatchLocation,
    )}
      <button type="button" onclick={onMatchLocation}>Find fixture Location</button>
      <output data-draft>{JSON.stringify(draft)}</output>
      <FormFeatureAddress
        {onMatchLocation}
        address={draft?.address ?? address}
        coordinates={[114.152, 22.34]}
        {isEditing}
        isLoading={false}
        locationControl={control}
        locationContent={results}
        locationActions={actions}
        locationMapControls={mapControls}
        {hideDetails}
        displayAddressInToolbar={!hideDetails && Boolean(control)}
        showMap={false}
        showDivisions={false}
        showLookup={false}
        onChange={() => {}}
        onSelectCandidate={() => {}}
        onCoordinateChange={() => {}}
        onLookup={() => {}}
      />
    {/snippet}
  </Section>
</div>
