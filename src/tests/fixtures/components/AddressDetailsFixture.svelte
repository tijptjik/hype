<script lang="ts">
// CONTEXT
import { setResponsiveCtx } from '#lib/context/responsive.svelte.js'
// COMPONENTS
import AddressDetails from '#lib/bits/patterns/forms/formFeatureAddress/AddressDetails.svelte'
// TYPES
import type { BuildingStreet } from '#lib/locations/buildingStreetAddresses.js'
import type { FeatureAddress } from '#lib/addresses/featureAddress.js'
let {
  initialAddress,
  venueAreas,
  venueLevels,
  buildingStreets = [],
  onSuggestStreetNumber,
  suggestionKey = '',
  establishmentIdentity = false,
  isEditing = true,
  activeLocationNames = {},
}: {
  initialAddress: FeatureAddress
  venueLevels?: import('#lib/addresses/levels.js').Level[]
  venueAreas?: import('#lib/locations/venueLevel.js').AreaTarget[]
  buildingStreets?: BuildingStreet[]
  onSuggestStreetNumber?: () => Promise<string | null>
  suggestionKey?: string
  establishmentIdentity?: boolean
  isEditing?: boolean
  activeLocationNames?: Record<string, string>
} = $props()
setResponsiveCtx()
// The fixture owns one draft, just like either address form.
// svelte-ignore state_referenced_locally
let address = $state(initialAddress)
</script>
{#snippet identityFields()}
  <p>Arome - MTR Olympic</p>
{/snippet}
<AddressDetails
  identityFields={establishmentIdentity ? identityFields : undefined}
  locationKind={establishmentIdentity ? 'establishment' : undefined}
  {onSuggestStreetNumber}
  {suggestionKey}
  {address}
  {venueAreas}
  {venueLevels}
  {buildingStreets}
  {isEditing}
  {activeLocationNames}
  onChange={next => (address = next)}
/>
