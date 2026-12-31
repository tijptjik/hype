<script lang="ts">
// Keep the review geometry and drawing out of the production route bundle.
const review = import.meta.env.DEV ? import('./WyndhamReview.svelte') : null
</script>
{#if review}
  {#await review then module}
    <module.default />
  {/await}
{/if}
