<script lang="ts">
// CONTEXT
import { setResponsiveCtx } from '#lib/context/responsive.svelte.js'
// COMPONENTS
import FeatureSyncPolicy from '#lib/bits/patterns/forms/featureLocation/FeatureSyncPolicy.svelte'
setResponsiveCtx().setWindowDimensions(window.innerWidth, window.innerHeight)
</script>
<main class="bits-theme p-6"><FeatureSyncPolicy featureId="fixture" /></main>
