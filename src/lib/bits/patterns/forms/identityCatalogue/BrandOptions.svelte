<script lang="ts">
// I18N
import { m } from '#lib/i18n.js'
import { shortLocaleLabel } from '#lib/bits/custom/localeControls/localeControls.js'
// BITS
import { Button } from '#lib/bits/core/index.js'
import SearchSelect from '#lib/bits/core/searchSelect/SearchSelect.svelte'
// DOMAIN
import { placeTaxonomy, type PlaceTaxonomyNode } from '#lib/locations/placeTaxonomy.js'
import { placeCategoryLabel } from '#lib/locations/placeSearchFilters.js'
import type { IdentityCatalogueContent } from '#lib/locations/identityCatalogue.js'
let {
  content = $bindable(),
  locales,
  isEditing,
  busy,
  inlinePopup = false,
}: {
  content: IdentityCatalogueContent
  locales: string[]
  isEditing: boolean
  busy: boolean
  inlinePopup?: boolean
} = $props()
/** Flatten the existing classification tree for the shared category picker.
 * @param nodes Taxonomy subtree. @returns Exact taxonomy keys.
 */
function categoryKeys(nodes: PlaceTaxonomyNode[]): string[] {
  return nodes.flatMap(node => [node.name, ...categoryKeys(node.children ?? [])])
}
const categoryOptions = categoryKeys(placeTaxonomy)
</script>
{#if isEditing || content.formats?.length}
  <section class="grid min-w-0 gap-3">
    <h4 class="text-muted-foreground text-xs font-medium">
      {m.location_field_format()}
    </h4>
    {#each content.formats ?? [] as format, index}
      <div class="grid gap-2">
        {#each locales as locale}
          {#if isEditing}
            <label class="grid gap-1 text-sm"
              >{m.location_field_format()} {index + 1} ·
              {shortLocaleLabel(locale)}
              <input
                class="border-border bg-panel h-10 rounded-md border px-3"
                disabled={busy}
                maxlength="300"
                value={format[locale] ?? ''}
                oninput={event => (format[locale] = event.currentTarget.value)}
              >
            </label>
          {:else if format[locale]}
            <div lang={locale}>
              {shortLocaleLabel(locale)} {format[locale]}
            </div>
          {/if}
        {/each}
        {#if isEditing}
          <button
            type="button"
            class="text-primary justify-self-start text-sm"
            disabled={busy}
            onclick={() => {
              if (content)
                content.formats = content.formats?.filter((_, i) => i !== index)
            }}
          >
            {m.admin__forms_common_remove()}
          </button>
        {/if}
      </div>
    {/each}
    {#if isEditing}
      <button
        type="button"
        class="text-primary justify-self-start text-sm"
        disabled={busy || (content.formats?.length ?? 0) >= 50}
        onclick={() => {
          if (content) content.formats = [...(content.formats ?? []), {}]
        }}
      >
        {m.location_brand_add_format()}
      </button>
    {/if}
  </section>
{/if}
<div class="grid gap-2">
  <h4 class="text-muted-foreground text-xs font-medium">Categories</h4>
  {#if isEditing}
    <SearchSelect
      label="Add category"
      {inlinePopup}
      plain
      resetOnSelect
      items={categoryOptions
        .filter(key => !content?.categories?.includes(key))
        .map(key => ({
          value: key,
          label: placeCategoryLabel(key),
        }))}
      disabled={busy}
      onSelect={value => {
        if (value && content)
          content.categories = [...new Set([...(content.categories ?? []), value])]
      }}
    />
  {/if}
  <fieldset class="flex flex-wrap gap-2" aria-label="Categories">
    {#each content.categories ?? [] as key (key)}
      {#if isEditing}
        <Button
          text={`${placeCategoryLabel(key)} ×`}
          style="soft"
          size="sm"
          disabled={busy}
          onClick={() => {
            if (content)
              content.categories = content.categories?.filter(value => value !== key)
          }}
        />
      {:else}
        <span class="border-border bg-muted/30 rounded-full border px-3 py-1 text-sm"
          >{placeCategoryLabel(key)}</span
        >
      {/if}
    {:else}
      {#if !isEditing}
        <span class="text-muted-foreground text-sm">None</span>
      {/if}
    {/each}
  </fieldset>
</div>
