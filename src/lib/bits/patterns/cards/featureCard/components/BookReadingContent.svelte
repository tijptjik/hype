<script lang="ts">
// COMPONENTS
import FeatureCardContentPortal from './content/FeatureCardContentPortal.svelte'
// ICONS
import Book from 'virtual:icons/proicons/book-open'
import Trophy from 'virtual:icons/proicons/trophy'
import Clock from 'virtual:icons/lucide/clock'
import Microphone from 'virtual:icons/lucide/mic'
// CONTEXT
import { getSurfaceCtx } from '#lib/context/resourceView.svelte.js'
// API
import { getBookReading } from '#lib/api/bookReadings.remote.js'
import { runRemoteQuery } from '#lib/remote/index.js'
// PRESENTATION
import { getFeatureCardDisplayProperties } from '#lib/client/services/property.js'
import { countryFlagCodes } from '#lib/features/countryFlags.js'
import {
  readingLink,
  readingDays,
  type ReadingCredit,
  type ReadingSlot,
} from '#lib/features/bookReadings.js'
import { stripRichTextToPlainText } from '../featureCard.layout'
// I18N
import {
  m,
  getLocale,
  getFeaturePropertyDisplay,
  getFPI18n,
  getI18n,
} from '#lib/i18n.js'
// TYPES
import type { Feature } from '#lib/db/zod/schema/feature.types.js'

let {
  feature,
  portrait,
  onSelect,
}: {
  feature: Feature
  portrait: ReadingCredit | null
  onSelect: (credit: ReadingCredit | null) => void
} = $props()
const view = getSurfaceCtx()
const preferences = $derived(view.getUserPreferences())
const fields = $derived(
  new Map(
    getFeatureCardDisplayProperties(view, feature.layerId, feature).map(row => [
      row.property?.key,
      row,
    ]),
  ),
)
function value(key: string): string {
  const field = fields.get(key)
  const text = field ? getFPI18n(field, preferences).trim() : ''
  return text === '-' || text === m.great_crazy_squid_promise() ? '' : text
}
function link(key: 'bookazine' | 'hardcover'): string | undefined {
  const field = fields.get(key)
  if (!field) return
  const display = getFeaturePropertyDisplay(field, preferences)
  return display.kind === 'links'
    ? readingLink(
        display.links[0]?.url,
        key === 'bookazine' ? 'bookazine.com.hk' : 'hardcover.app',
      )
    : undefined
}
const flags = $derived(
  countryFlagCodes(fields.get('country')?.propertyValue?.value || value('country')),
)
const awards = $derived(
  value('awards')
    .split(/\r?\n/)
    .map(item => item.trim())
    .filter(Boolean),
)
const synopsis = $derived(
  stripRichTextToPlainText(
    value('synopsis') || getI18n(feature, 'description', preferences, ''),
  ),
)
let details = $state.raw<{
  credits: ReadingCredit[]
  year?: string
  slots: ReadingSlot[]
}>()
let failed = $state(false)
let attempt = $state(0)
let expanded = $state(false)
let width = $state(0)
const size = $derived(width >= 500 ? 174 : width < 365 ? 126 : 150)
const days = $derived(readingDays(details?.slots ?? [], getLocale()))
$effect(() => {
  void attempt
  failed = false
  details = undefined
  let current = true
  const query = getBookReading({
    id: feature.id,
    scope: view.getRoleScopeQueryKey(),
    locale: preferences.contentLocale ?? getLocale(),
  })
  void runRemoteQuery(query)
    .then(data => {
      if (current) details = data
    })
    .catch(() => {
      if (current) failed = true
    })
  return () => {
    current = false
  }
})
</script>
{#snippet programme()}
  <div class="flex flex-col gap-2">
    <!-- ELN confirms the spoken language independently of the printed edition. -->
    {#if feature.projectId === 'vGBvWfSZNELM'}
      <div
        class="bg-primary/10 text-primary flex min-h-9 items-center justify-center gap-2 rounded-xl font-semibold"
      >
        <Microphone aria-hidden="true" />{m.reading_english()}
      </div>
    {/if}
    {#if days.size}
      <section class="space-y-2">
        <h3 class="flex items-center gap-2 text-xs font-medium opacity-75">
          <Clock aria-hidden="true" />{m.reading_times()}
        </h3>
        {#each [...days] as [day, slots] (day)}
          <p class="font-semibold">{day}</p>
          <div
            class={width >= 825
              ? 'grid grid-cols-3 gap-1.5'
              : 'grid grid-cols-[repeat(auto-fit,minmax(6.1rem,1fr))] gap-1.5'}
          >
            {#each [...slots] as slot (slot)}
              <span
                data-reading-time
                class="rounded-lg bg-white/8 px-1 py-1.5 text-center text-xs tabular-nums"
                >{slot}</span
              >
            {/each}
          </div>
        {/each}
      </section>
    {/if}
  </div>
{/snippet}
<div
  data-card-content="book-readings"
  bind:clientWidth={width}
  class="text-base-content pointer-events-auto text-sm"
>
  <div
    class="relative isolate flex flex-col justify-center gap-2 py-3 pl-4"
    style:padding-right={size + 24 + 'px'}
    style:min-height={size + 16 + 'px'}
  >
    <div
      aria-hidden="true"
      class="absolute inset-0 -z-10 bg-(--theme-panel)"
      style:mask-image={`radial-gradient(circle at calc(100% - ${size / 2 + 14}px) 50%,transparent ${size * 0.48}px, black ${size * 0.48 + 0.5}px)`}
    ></div>
    <div class="absolute top-1/2 right-3.5 -translate-y-1/2">
      <FeatureCardContentPortal
        {feature}
        {size}
        {flags}
        showLabels={false}
        roundedSurface
      />
    </div>
    <div
      class={width >= 825
        ? 'grid grid-cols-[minmax(0,1fr)_minmax(21rem,1.35fr)] items-center gap-6 pr-4'
        : ''}
    >
      <div class="flex flex-col gap-2">
        {#if details}
          {#each details.credits as person}
            <button
              type="button"
              class="flex min-h-12 min-w-0 items-center gap-2 rounded-xl text-left enabled:cursor-pointer enabled:hover:bg-white/10"
              disabled={!person.portrait && !person.bio}
              aria-pressed={person === portrait}
              onclick={() => onSelect(person === portrait ? null : person)}
            >
              {#if person.portrait}
                <img
                  class="size-11 shrink-0 rounded-full object-cover"
                  src={`/api/images/revisions/${encodeURIComponent(person.portrait)}?t=c_fill,h_256,w_256`}
                  alt=""
                >
              {/if}
              <span class="min-w-0 wrap-anywhere"
                ><span class="block text-xs font-medium opacity-65"
                  >{person.role === 'author'
                    ? m.reading_author()
                    : person.role === 'translator'
                      ? m.reading_translator()
                      : m.reading_performer()}</span
                ><span class={['font-semibold', portrait === person && 'text-primary']}
                  >{person.name}</span
                ></span
              >
            </button>
          {/each}
          {#if value('publisher')}
            <p class="text-xs leading-relaxed opacity-75">
              {[value('publisher'), details.year].filter(Boolean).join(' · ')}
            </p>
          {/if}
        {:else if failed}
          <p>{m.reading_unavailable()}</p>
          <button
            class="text-primary min-h-11 cursor-pointer text-left"
            type="button"
            onclick={() => attempt++}
          >
            {m.reading_retry()}
          </button>
        {:else}
          <div class="skeleton h-12 rounded-xl"></div>
          <div class="skeleton h-12 rounded-xl"></div>
        {/if}
      </div>
      {#if width >= 825}
        {@render programme()}
      {/if}
    </div>
  </div>
  <div class="flex flex-col gap-4 bg-(--theme-panel) px-4 pb-5">
    {#if width < 825 && !portrait}
      {@render programme()}
    {/if}
    {#if portrait}
      <div class="flex flex-wrap items-center justify-between gap-x-3">
        <h3 class="font-bold">{portrait.name}</h3>
        <button
          type="button"
          class="text-primary min-h-11 cursor-pointer font-medium"
          onclick={() => onSelect(null)}
        >
          ← {m.reading_back()}
        </button>
      </div>
    {/if}
    <p
      data-reading-text
      class="max-w-prose self-center text-base leading-relaxed whitespace-pre-line opacity-90"
    >
      {portrait?.bio || synopsis}
    </p>
    {#if width < 825 && portrait}
      {@render programme()}
    {/if}
    {#if value('genre')}
      <div class="flex items-center gap-2">
        <Book class="text-primary size-5" aria-hidden="true" /><span class="sr-only"
          >{m.reading_genre()}</span
        >{value('genre')}
      </div>
    {/if}
    {#if awards.length}
      <section>
        <h3 class="flex items-center gap-2 font-semibold">
          <Trophy
            class="size-5 text-amber-300"
            aria-hidden="true"
          />{m.reading_awards()}
        </h3>
        <ul class="mt-2 space-y-2 pl-7 text-sm leading-relaxed opacity-85">
          {#each awards.slice(0, expanded ? undefined : 3) as award}
            <li>{award}</li>
          {/each}
        </ul>
        {#if awards.length > 3}
          <button
            type="button"
            class="text-primary ml-7 min-h-11 cursor-pointer"
            aria-expanded={expanded}
            onclick={() => (expanded = !expanded)}
          >
            {expanded ? m.reading_less() : m.reading_more({ n: awards.length })}
          </button>
        {/if}
      </section>
    {/if}
    <div class="flex flex-wrap gap-2 font-semibold">
      {#if link('bookazine')}
        <a
          class="flex min-h-11 grow items-center justify-center rounded-full bg-white px-4 text-black"
          href={link('bookazine')}
          target="_blank"
          rel="noopener noreferrer"
          >{m.reading_buy()} ↗</a
        >
      {/if}
      {#if link('hardcover')}
        <a
          class="flex min-h-11 grow items-center justify-center rounded-full border border-white/25 px-4"
          href={link('hardcover')}
          target="_blank"
          rel="noopener noreferrer"
          >Hardcover ↗</a
        >
      {/if}
    </div>
  </div>
</div>
