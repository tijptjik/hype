<script lang="ts">
// COMPONENTS
import FieldLocales from '../forms/contentLocaleDefaults/FieldLocales.svelte'
// DOMAIN
import { socialKeys, type Profile, type Appearance } from '#lib/people/model.js'
import { contentStorageTag } from '#lib/i18n/contentRecords.js'

let {
  value = $bindable(),
  images,
  override = false,
}: {
  images: { id: string; title: string }[]
  value: Profile | Appearance
  override?: boolean
} = $props()
const input = 'w-full min-w-0 rounded-md border p-2'
const stored = $derived([
  ...new Set([
    ...Object.keys(value.name ?? {}),
    ...Object.keys(value.bio ?? {}),
    ...Object.keys(value.title ?? {}),
  ]),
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
      Name {@render mode(value, 'name', {})} Title
      {@render mode(value, 'title', {})} Biography {@render mode(value, 'bio', {})}
    </div>
  {/if}
  {#if value.name || value.bio || value.title}
    <FieldLocales locales={['en', 'zh-Hant', 'zh-Hans']} {stored} editing>
      {#snippet children(shown)}
        {#each shown as locale (locale)}
          {@const tag = contentStorageTag(locale)}
          <fieldset class="grid min-w-0 gap-3">
            <legend class="mb-2 font-semibold">{locale}</legend>
            {#if value.name}
              <label
                >Name ({locale})<input
                  class={input}
                  bind:value={value.name[tag]}
                ></label
              >
            {/if}
            {#if value.title}
              <label
                >Title ({locale})<input
                  class={input}
                  bind:value={value.title[tag]}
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
  {#if 'email' in value}
    <label
      >Private email · administrators only<input
        type="email"
        class={input}
        bind:value={value.email}
      ></label
    >
  {/if}
  <div class="flex flex-wrap items-center gap-2">
    Portrait
    {#if override}
      {@render mode(value, 'portrait', '')}
    {/if}
  </div>
  {#if value.portrait != null}
    <label
      >Featured image
      <select class={input} bind:value={value.portrait}>
        <option value="">No image</option>
        {#each images as image (image.id)}
          <option value={image.id}>{image.title} · {image.id.slice(0, 8)}</option>
        {/each}
      </select>
    </label>
    {#if value.portrait && images.some(image => image.id === value.portrait)}
      {#key value.portrait}
        <img
          src={'/api/images/revisions/' + value.portrait + '?t=c_fill,h_256,w_256'}
          alt="Featured portrait"
          class="size-32 rounded-md object-cover"
          onerror={event => event.currentTarget.setAttribute('hidden', '')}
        >
      {/key}
    {/if}
    {#if 'images' in value}
      <details>
        <summary>Additional images ({value.images.length})</summary>
        <div class="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto">
          {#each images as image (image.id)}
            <label class="min-w-0 rounded-md border p-2 break-words"
              ><img
                loading="lazy"
                onerror={event => event.currentTarget.setAttribute('hidden', '')}
                src={'/api/images/revisions/' + image.id + '?t=c_fill,h_128,w_128'}
                alt={image.title}
                width="80"
                height="80"
              >
              <input type="checkbox" value={image.id} bind:group={value.images}>
              {image.title}
            </label>
          {/each}
        </div>
      </details>
    {/if}
    <small>Only a public image in the linked listing’s gallery can appear.</small>
  {/if}
  <details>
    <summary>Social links</summary>
    {#each socialKeys as key (key)}
      <div class="my-2 flex flex-wrap items-center gap-2">
        <span class="capitalize"
          >{key === 'professionalProfile' ? 'Professional profile' : key}</span
        >
        {#if override}
          {@render mode(value.socials, key, '')}
        {/if}
        {#if !override || value.socials[key] != null}
          <input
            type="url"
            aria-label={key === 'professionalProfile' ? 'Professional profile' : key}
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
