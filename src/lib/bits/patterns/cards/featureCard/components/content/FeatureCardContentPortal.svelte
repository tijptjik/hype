<script lang="ts">
// I18N
import { getI18n } from '#lib/i18n.js'
// CONTEXT
import { getSurfaceCtx } from '#lib/context/resourceView.svelte.js'
// CARD IDENTITY
import { usesStandaloneCardIdentity } from '#lib/features/cardIdentity.js'
// CONSTANTS
import { NEW_REF } from '#lib/constants.js'
// TYPES
import type {
  Feature,
  NewFeatureWithLocationAndParents,
} from '#lib/db/zod/schema/feature.types.js'
// LOCAL
import FeatureCardContentAddress from './FeatureCardContentAddress.svelte'

let {
  feature,
  size = 200,
  flags = [],
  showLabels = true,
  roundedSurface = false,
}: {
  feature: Feature | NewFeatureWithLocationAndParents
  size?: number
  flags?: string[]
  showLabels?: boolean
  roundedSurface?: boolean
} = $props()

const appCtx = getSurfaceCtx()
const userPreferences = $derived(appCtx.getUserPreferences())
// Structured postal labels use displayAddressGen even when machine translation is off.
const displayAddress = $derived(
  getI18n(feature as Feature, 'displayAddress', userPreferences, '', true).trim(),
)
// Venue identity stays separate from the Feature title and the postal address.
const venueName = $derived(
  getI18n(
    {
      i18n: Object.fromEntries(
        Object.entries(
          'locationNames' in feature ? (feature.locationNames ?? {}) : {},
        ).map(([locale, name]) => [locale, { name }]),
      ),
    },
    'name',
    userPreferences,
    '',
  ).trim(),
)
// An associated venue may have inherited exactly the same localized Feature title.
const featureTitle = $derived(
  getI18n(feature as Feature, 'title', userPreferences, '').trim(),
)
const featureKey = $derived('id' in feature ? feature.id : NEW_REF)
const portalMaskId = $derived(`feature-card-portal-mask-${featureKey}`)
</script>

<div
  id="feature-card-portal"
  class="pointer-events-none relative overflow-visible"
  style={`width: ${size}px; height: ${size}px;`}
>
  <svg
    aria-hidden="true"
    class="pointer-events-none absolute inset-0 h-full w-full"
    viewBox="0 0 100 100"
    preserveAspectRatio="xMidYMid meet"
  >
    <defs>
      <mask id={portalMaskId}>
        <rect width="100" height="100" fill="white"></rect>
        <circle cx="50" cy="50" r="48" fill="black"></circle>
      </mask>
    </defs>

    <rect
      width="100"
      height="100"
      rx={roundedSurface ? 50 : 0}
      fill="var(--theme-panel)"
      mask={`url(#${portalMaskId})`}
    ></rect>
    {#if flags.length}
      <defs>
        <mask id={portalMaskId + '-rim'}>
          <circle
            cx="50"
            cy="50"
            r="47.5"
            stroke="white"
            stroke-width="4.5"
            fill="none"
          />
        </mask>
      </defs>
      <g mask={'url(#' + portalMaskId + '-rim)'}>
        {#each flags as code, i (code)}
          <svg
            aria-hidden="true"
            x={(100 * i) / flags.length}
            width={100 / flags.length}
            height="100"
            overflow="hidden"
          >
            <image
              href={'/flags/' + code + '.svg'}
              x={(-100 * i) / flags.length}
              width="100"
              height="100"
            />
          </svg>
        {/each}
      </g>
    {:else}
      <circle
        cx="50"
        cy="50"
        r="48"
        fill="none"
        stroke="var(--theme-primary)"
        stroke-width="2"
      ></circle>
    {/if}
  </svg>
  {#if showLabels && displayAddress}
    <FeatureCardContentAddress addressText={displayAddress} {featureKey} />
  {/if}

  {#if showLabels &&
    venueName &&
    !('id' in feature && usesStandaloneCardIdentity(feature as Feature, appCtx)) &&
    venueName.localeCompare(featureTitle, undefined, { sensitivity: 'accent' }) !== 0}
    <div
      class="text-foreground pointer-events-none absolute bottom-3 left-1/2 w-max max-w-[calc(100%-24px)] -translate-x-1/2 rounded-md bg-(--theme-panel) px-2 py-1 text-center text-xs leading-4 font-medium shadow-sm"
      data-feature-venue
    >
      <span class="line-clamp-2 [overflow-wrap:anywhere]">{venueName}</span>
    </div>
  {/if}

  <div
    class="pointer-events-none absolute top-1/2 left-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white"
  ></div>
</div>
