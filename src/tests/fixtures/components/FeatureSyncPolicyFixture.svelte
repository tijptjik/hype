<script lang="ts">
// CONTEXT
import { setResponsiveCtx } from '#lib/context/responsive.svelte.js'
// COMPONENTS
import FeatureSyncPolicy from '#lib/bits/patterns/forms/featureLocation/FeatureSyncPolicy.svelte'
setResponsiveCtx().setWindowDimensions(window.innerWidth, window.innerHeight)
let refreshing = $state(location.search === '?refresh')
</script>
<main class="bits-theme p-6">
  {#if refreshing}
    <button type="button" onclick={() => (refreshing = false)}>Finish refresh</button>
  {/if}
  <FeatureSyncPolicy
    featureId="fixture"
    {refreshing}
    expectedVersion={location.search === '?refresh' ? 'previous' : undefined}
  />
</main>
