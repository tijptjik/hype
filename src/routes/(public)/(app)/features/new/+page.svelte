<script lang="ts">
// SVELTE
import { onMount } from 'svelte'
// COMPONENTS
import {
  GeoLocationModal,
  LayerSelectionModal,
  NewFeatureCard,
} from '#lib/bits/index.js'
// SERVICES
import { initAddNewFeature } from '#lib/client/services/feature.js'
// STATE
import { NewFeatureMode } from '#lib/enums.js'
import { getAppCtx } from '#lib/context/app.svelte.js'
import { getOmniCtx } from '#lib/context/omni.svelte.js'

const appCtx = getAppCtx()
const omniCtx = getOmniCtx()

onMount(() => {
  void initAddNewFeature(appCtx.view, omniCtx, null, {
    navigateToRoute: false,
    getMapCenter: appCtx.getMapCenter,
  })
})
// Keep the exact draft pin visible while selecting a map or inspecting the card.
$effect(() => {
  const draft = appCtx.view.draft
  const geometry = draft.current?.feature?.geometry
  if (draft.mode === NewFeatureMode.location || geometry?.type !== 'Point') return
  const [lng, lat] = geometry.coordinates ?? []
  if (typeof lng !== 'number' || typeof lat !== 'number') return
  const marker = document.createElement('div')
  marker.setAttribute('aria-hidden', 'true')
  marker.dataset.draftMarker = ''
  marker.className =
    'bg-primary pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-lg'
  return appCtx.mapController?.showReferencePoint?.([lng, lat], marker)
})
</script>

<LayerSelectionModal />
<GeoLocationModal
  getMapCenter={appCtx.getMapCenter}
  getBuildingAt={appCtx.getBuildingAt}
/>
<NewFeatureCard />
