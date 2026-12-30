<script lang="ts">
// CONTEXT
import {
  LinkedFields,
  provideLinkedFields,
} from '#lib/bits/patterns/forms/linkedFields/linkedFields.svelte.js'
// COMPONENTS
import DraftLocationNameFields from '#lib/bits/patterns/forms/featureLocation/DraftLocationNameFields.svelte'

const title = 'Add Cyanide to Taste'
const names = { en: title, 'zh-Hant': title, 'zh-Hans': title }
const overrides = {
  owned: () => true,
  pending: () => false,
  toggle: () => {},
}
provideLinkedFields(
  new LinkedFields(
    () => true,
    () => false,
    () => 'internal',
    () => {},
    undefined,
    () => false,
    { ...overrides, locales: () => Object.keys(names) },
    {
      ...overrides,
      canRelease: () => true,
      canContribute: () => false,
      sharing: () => false,
    },
  ),
)
</script>
<main class="mx-auto max-w-3xl">
  <DraftLocationNameFields
    {names}
    kind="establishment"
    translations
    sharedOriginals
    isEditing
    onChange={() => {}}
  />
</main>
