<script lang="ts">
// COMPONENTS
import FeatureCardViewerContent from './FeatureCardViewerContent.svelte'
import FeatureCardViewerMetadata from './images/FeatureCardViewerMetadata.svelte'
import LocationLifecycleBadge from '#lib/bits/patterns/forms/localLocationAddress/LocationLifecycleBadge.svelte'
import FeatureCardContentPortal from './content/FeatureCardContentPortal.svelte'
// ICONS
import Cart from 'virtual:icons/lucide/shopping-bag'
import Book from 'virtual:icons/proicons/book-open'
import Trophy from 'virtual:icons/proicons/trophy'
import Clock from 'virtual:icons/lucide/clock'
import Microphone from 'virtual:icons/lucide/mic'
// CONTEXT
import { getImageCtx } from '#lib/context/image.svelte.js'
import { getSurfaceCtx } from '#lib/context/resourceView.svelte.js'
// API
import { getBookReading } from '#lib/api/bookReadings.remote.js'
import { runRemoteQuery } from '#lib/remote/index.js'
// PRESENTATION
import { getFeatureCardDisplayProperties } from '#lib/client/services/property.js'
import { countryFlagCodes } from '#lib/features/countryFlags.js'
import {
  retryReadingPortrait,
  readingLink,
  readingDays,
  readingMinutes,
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
const images = getImageCtx()
let art = $state('')
const title = $derived(getI18n(feature, 'title', preferences))
const wide = $derived(width >= 640)
const size = $derived(wide ? 144 : width < 360 ? 108 : 124)
const cover = $derived(wide ? 194 : Math.round(width * 0.395))
// The portal moves when credits or the synopsis reflow without resizing the opening.
let header = $state<HTMLDivElement>()
$effect(() => {
  const node = header
  if (!node) return
  const observer = new ResizeObserver(() =>
    window.dispatchEvent(
      new CustomEvent('FeatureCard.descriptionExpandedChange', {
        detail: { expanded: fullText },
      }),
    ),
  )
  observer.observe(node)
  return () => observer.disconnect()
})
let fullText = $state(false)
let textElement = $state<HTMLParagraphElement>()
let clipped = $state(false)
$effect(() => {
  const node = textElement
  if (!node) return
  const observer = new ResizeObserver(() => {
    clipped = node.scrollHeight > node.clientHeight + 1
  })
  observer.observe(node)
  return () => observer.disconnect()
})
$effect(() => {
  void portrait
  fullText = false
})
const minutes = $derived(readingMinutes(details?.slots ?? []))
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
{#snippet description()}
  {#if portrait?.bio || synopsis}
    <div class="pointer-events-auto text-[0.9375rem] leading-[1.45]">
      <p
        bind:this={textElement}
        data-reading-text
        class={[
          'whitespace-pre-line opacity-90',
          !fullText && (wide ? 'line-clamp-4' : 'line-clamp-3'),
        ]}
      >
        {portrait?.bio || synopsis}
      </p>
      {#if clipped || fullText}
        <button
          type="button"
          class="text-primary min-h-9 cursor-pointer text-sm font-medium"
          aria-expanded={fullText}
          onclick={() => (fullText = !fullText)}
        >
          {fullText ? m.common__read_less() : m.common__read_more()}
        </button>
      {/if}
    </div>
  {/if}
{/snippet}
<div
  data-card-content="book-readings"
  bind:clientWidth={width}
  class="text-base-content pointer-events-none text-sm"
>
  <div
    bind:this={header}
    class="pointer-events-auto relative isolate overflow-hidden bg-black px-4 pt-3 text-white"
  >
    {#if art}
      <!-- Diffuse the existing gallery image into the paper behind the book. -->
      <div
        aria-hidden="true"
        class="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
        style="mask-image: linear-gradient(transparent, black 14%, black 45%, transparent 98%);"
      >
        <img
          class="absolute inset-0 size-full scale-125 object-cover opacity-50 blur-3xl saturate-150"
          src={art}
          alt=""
        >
        <div
          class="absolute inset-0 bg-linear-to-r from-black/5 via-black/35 to-black/75"
        ></div>
      </div>
    {/if}
    <div
      class={wide ? 'grid items-center gap-7 pb-4' : 'grid items-center gap-4 pb-3'}
      style:grid-template-columns={`${cover}px minmax(0,1fr)`}
    >
      <div
        class="relative overflow-hidden rounded-xs shadow-[0_12px_22px_-4px_#000b,0_2px_5px_#0008]"
      >
        <FeatureCardViewerContent
          reading
          onCover={url => (art = url)}
          {portrait}
          onReturn={() => onSelect(null)}
          scrollable
          minHeightPx={cover * 1.5}
          targetHeightPx={cover * 1.5}
          paddingPx={0}
          topPaddingPx={0}
        />
        {#if !portrait}
          <div
            aria-hidden="true"
            class="pointer-events-none absolute inset-y-0 left-0 z-10 w-2 bg-linear-to-r from-black/25 via-white/15 to-transparent"
          ></div>
        {/if}
      </div>
      <div class="flex min-w-0 flex-col gap-2.5 text-white">
        <h2
          class="font-serif leading-[1.18] tracking-tight text-balance wrap-anywhere"
          style:font-size={wide ? '2.6rem' : title.length > 22 ? '1.35rem' : '1.72rem'}
        >
          {title}
        </h2>
        <LocationLifecycleBadge value={feature.locationLifecycle} />
        <div class="h-px w-9 bg-white/50"></div>
        <div class={wide ? 'flex flex-wrap gap-x-6 gap-y-1' : 'flex flex-col gap-1'}>
          {#if details}
            {#each details.credits as person}
              <button
                type="button"
                class="flex min-h-11 min-w-0 items-center gap-2 rounded-xl text-left enabled:cursor-pointer enabled:hover:bg-white/10"
                disabled={!person.portrait && !person.bio}
                aria-pressed={person === portrait}
                onclick={() => onSelect(person === portrait ? null : person)}
              >
                {#if person.portrait}
                  <img
                    class="size-10 shrink-0 rounded-full object-cover ring-1 ring-white/30"
                    onerror={event => retryReadingPortrait(event.currentTarget)}
                    src={`/api/images/revisions/${encodeURIComponent(person.portrait)}?t=c_fill,h_256,w_256`}
                    alt=""
                  >
                {/if}
                <span class="min-w-0 leading-tight wrap-anywhere"
                  ><span
                    class="block text-[0.625rem] font-semibold tracking-[0.13em] uppercase opacity-75"
                    >{person.role === 'author'
                      ? m.reading_author()
                      : person.role === 'translator'
                        ? m.reading_translator()
                        : m.reading_performer()}</span
                  ><span
                    class={['font-semibold', portrait === person && 'text-primary']}
                    >{person.name}</span
                  ></span
                >
              </button>
            {/each}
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
        {#if wide}
          {@render description()}
        {/if}
      </div>
    </div>
    {#if !wide}
      <div class="pt-1">{@render description()}</div>
    {/if}
  </div>
  <!-- Only the text column consumes pointer events. The clear circle passes through to the map. -->
  <div
    class="relative isolate flex flex-col justify-center pl-4"
    style:padding-right={`${size + 24}px`}
    style:min-height={`${size + 16}px`}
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
      class="pointer-events-auto flex flex-col gap-1.5 border-y border-dashed border-white/20 py-3"
    >
      <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
        <!-- ELN confirms the spoken language independently of the printed edition. -->
        {#if feature.projectId === 'vGBvWfSZNELM'}
          <span class="text-primary flex items-center gap-1.5 font-semibold"
            ><Microphone aria-hidden="true" />{m.reading_english()}</span
          >
        {/if}
        {#if days.size}
          <h3 class="flex items-center gap-1.5 text-xs font-medium opacity-80">
            <Clock class="shrink-0" aria-hidden="true" /><span class="text-balance"
              >{[m.reading_times(), minutes ? m.reading_duration({ minutes }) : null]
                .filter(Boolean)
                .join(' · ')}</span
            >
          </h3>
        {/if}
      </div>
      {#each [...days] as [day, slots] (day)}
        <p class="font-serif text-xl leading-tight">{day}</p>
        <div class="grid grid-cols-[repeat(auto-fit,minmax(3.25rem,1fr))] gap-1">
          {#each [...slots] as slot (slot)}
            <span
              data-reading-time
              class="border-l border-white/20 py-0.5 text-center text-sm font-semibold tabular-nums"
              >{slot}</span
            >
          {/each}
        </div>
      {/each}
    </div>
  </div>
  <div class="pointer-events-auto flex flex-col gap-1 bg-(--theme-panel) px-4 pb-2">
    <div class="flex items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs opacity-80">
        {#if value('publisher')}
          <span>{[value('publisher'), details?.year].filter(Boolean).join(' · ')}</span>
        {/if}
        {#if value('genre')}
          <span class="flex items-center gap-1"
            ><Book class="size-4" aria-hidden="true" /><span class="sr-only"
              >{m.reading_genre()}</span
            >{value('genre')}</span
          >
        {/if}
      </div>
      {#if images.activeImage}
        <div class="shrink-0 [&_svg]:size-4">
          <FeatureCardViewerMetadata currentImage={images.activeImage} />
        </div>
      {/if}
    </div>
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

    <div class="flex flex-wrap items-center gap-x-3 text-xs font-semibold">
      {#if link('bookazine')}
        <a
          class="flex min-h-11 items-center gap-1.5 hover:underline"
          href={link('bookazine')}
          target="_blank"
          rel="noopener noreferrer"
          ><Cart class="size-4" aria-hidden="true" />{m.reading_buy()} ↗</a
        >
      {/if}
      {#if link('hardcover')}
        <!-- Official Hardcover organisation icon, https://github.com/hardcoverapp -->
        <a
          class="flex min-h-11 items-center gap-1.5 hover:underline"
          href={link('hardcover')}
          target="_blank"
          rel="noopener noreferrer"
          ><img class="size-5 rounded" src="/brands/hardcover.png" alt="">Hardcover ↗</a
        >
      {/if}
    </div>
  </div>
</div>
