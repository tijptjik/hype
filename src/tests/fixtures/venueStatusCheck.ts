// SVELTE
import { mount } from 'svelte'
// CONTEXT
import { ResponsiveCtx } from '#lib/context/responsive.svelte.js'
// COMPONENTS
import FormFeatureAddress from '#lib/bits/patterns/forms/formFeatureAddress/FormFeatureAddress.svelte'
import LocationAssociationStatus from '#lib/bits/patterns/forms/featureLocation/LocationAssociationStatus.svelte'
// ADDRESS
import { emptyFeatureAddress } from '#lib/addresses/featureAddress.js'
for (const mode of ['linked', 'manual', 'unlinked'] as const) {
  const address = emptyFeatureAddress()
  address.matchStatus = 'stale'
  address.association = {
    mode,
    lookup: 'matched',
    originKind: 'establishment',
    kind: 'establishment',
    names: {},
  }
  const target = document.body.appendChild(document.createElement('div'))
  target.id = mode
  mount(LocationAssociationStatus, { target, props: { value: address.association } })
  for (const scenario of ['same', 'replacement', 'conflict', 'failure']) {
    const node = target.appendChild(document.createElement('div'))
    node.dataset.scenario = scenario
    mount(FormFeatureAddress, {
      target: node,
      context: new Map([[Symbol.for('hype.context.responsive'), new ResponsiveCtx()]]),
      props: {
        address,
        coordinates: [114, 22],
        isEditing: true,
        isLoading: false,
        retainedSharedVenue: scenario !== 'conflict',
        isLocationReplacementDraft: scenario === 'replacement',
        message: scenario === 'failure' ? 'Lookup failed' : '',
        showMap: false,
        showAddressDetails: false,
        showDivisions: false,
        onChange: () => {},
        onLookup: () => {},
        onCoordinateChange: () => {},
        onSelectCandidate: () => {},
      },
    })
  }
}
