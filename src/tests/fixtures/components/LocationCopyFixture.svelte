<script lang="ts">
// COMPONENTS
import DraftLocationNameFields from '#lib/bits/patterns/forms/featureLocation/DraftLocationNameFields.svelte'

let { initial }: { initial: Record<string, string> } = $props()
let names = $state<Record<string, string>>({})
let saved = $state('')
const values = $derived({ ...initial, ...names })
</script>
<form
  onsubmit={event => {
    event.preventDefault()
    saved = JSON.stringify(values)
  }}
>
  <button type="submit" data-header-save>Save record</button>
  <DraftLocationNameFields
    names={values}
    kind="establishment"
    translations
    isEditing
    onChange={next => (names = next)}
  />
  <output data-saved>{saved}</output>
</form>
