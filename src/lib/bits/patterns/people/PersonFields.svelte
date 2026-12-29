<script lang="ts">
// COMPONENTS
import FieldLocales from '../forms/contentLocaleDefaults/FieldLocales.svelte'
// DOMAIN
import { socialKeys, type Profile, type Appearance } from '#lib/people/model.js'
import { contentStorageTag } from '#lib/i18n/contentRecords.js'

let { value, override = false }: { value: Profile | Appearance; override?: boolean } =
  $props()
const input = 'w-full min-w-0 rounded-md border p-2'
const stored = $derived([
  ...new Set([...Object.keys(value.name ?? {}), ...Object.keys(value.bio ?? {})]),
])
</script>

{#snippet mode(map: Record<string, unknown>, key: string, empty: unknown)}
  <select
    aria-label={key + ' source'}
    class="rounded-md border p-2"
    value={map[key] === null
      ? 'hide'
      : Object.hasOwn(map, key)
        ? 'override'
        : 'inherit'}
    onchange={event => {
      const choice = event.currentTarget.value
      if (choice === 'inherit') delete map[key]
      else map[key] = choice === 'hide' ? null : empty
    }}
  >
    <option value="inherit">Inherit</option>
    <option value="override">Override</option>
    <option value="hide">Hide</option>
  </select>
{/snippet}

<div class="grid min-w-0 gap-4">
  {#if override}
    <div class="flex flex-wrap items-center gap-2">
      Name {@render mode(value, 'name', {})} Biography {@render mode(value, 'bio', {})}
    </div>
  {/if}
  {#if value.name || value.bio}
    <FieldLocales locales={['en', 'zh-Hant', 'zh-Hans']} {stored} editing>
      {#snippet children(shown)}
        {#each shown as locale (locale)}
          {@const tag = contentStorageTag(locale)}
          <fieldset class="grid gap-3">
            <legend class="mb-2 font-semibold">{locale}</legend>
            {#if value.name}
              <label
                >Name ({locale})<input
                  class={input}
                  bind:value={value.name[tag]}
                ></label
              >
            {/if}
            {#if value.bio}
              <label
                >Biography ({locale})<textarea
                  rows="5"
                  class={input}
                  bind:value={value.bio[tag]}
                ></textarea></label
              >
            {/if}
          </fieldset>
        {/each}
      {/snippet}
    </FieldLocales>
  {/if}
  <div class="flex flex-wrap items-center gap-2">
    Portrait
    {#if override}
      {@render mode(value, 'portrait', '')}
    {/if}
  </div>
  {#if value.portrait != null}
    <label
      >Approved portrait revision ID<input
        class={input}
        bind:value={value.portrait}
      ></label
    >
    <small>Only a public image in the linked listing’s gallery can appear.</small>
  {/if}
  <details>
    <summary>Social links</summary>
    {#each socialKeys as key (key)}
      <div class="my-2 flex flex-wrap items-center gap-2">
        <span class="capitalize">{key}</span>
        {#if override}
          {@render mode(value.socials, key, '')}
        {/if}
        {#if !override || value.socials[key] != null}
          <input
            type="url"
            aria-label={key}
            placeholder="https://"
            class={input}
            value={value.socials[key] ?? ''}
            oninput={event => {
              if (event.currentTarget.value || override)
                value.socials[key] = event.currentTarget.value
              else delete value.socials[key]
            }}
          >
        {/if}
      </div>
    {/each}
  </details>
  <label
    ><input type="checkbox" bind:checked={value.published}>
    {override
      ? 'Show on this public listing'
      : 'Allow publication on approved appearances'}</label
  >
</div>
