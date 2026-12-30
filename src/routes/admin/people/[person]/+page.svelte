<script lang="ts">
// SVELTE
import { page } from '$app/state'
// CONTEXT
import { getAdminCtx } from '#lib/context/admin.svelte.js'
// COMPONENTS
import PersonPage from '#lib/bits/patterns/people/PersonPage.svelte'
getAdminCtx().setResourceType(false)
</script>
{#key page.params.person}
  <PersonPage id={page.params.person ?? ''} />
{/key}
