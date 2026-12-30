<script lang="ts">
// BITS
import Row from '#lib/bits/custom/rows/Row.svelte'
import * as VirtualListPrimitive from '#lib/bits/custom/index/src/index.js'
import StatsPips from '#lib/bits/custom/featureStats/components/StatsPips.svelte'
import * as FeatureRowPrimitive from './components'
// NAVIGATION
import { navigateOnAdmin } from '#lib/navigation/index.js'
// ENUMS
import { FirstClassResource } from '#lib/enums.js'
// ICONS
import DatabaseIcon from 'virtual:icons/proicons/database'
import BookOpenIcon from 'virtual:icons/proicons/book-open'
import LanguagesIcon from 'virtual:icons/tabler/language'
import ImageIcon from 'virtual:icons/proicons/photo'
import TagsIcon from 'virtual:icons/proicons/tag-multiple'
import PenIcon from 'virtual:icons/proicons/pencil'
// I18N
import { getLocale, m } from '#lib/i18n.js'
// SERVICES
import { getFeatureIdenticonUrl } from '#lib/client/services/image.js'
// PRESENTATION
import { breadlineBrand } from '#lib/features/breadlinePresentation.js'
// TYPES
import type { ImageCtxEnvelope } from '#lib/db/zod/schema/image.types.js'
import type { FeatureRowStatMap } from '#lib/client/services/featureRows.types.js'
import type { FeatureRowProps } from './featureRow.types'

let {
  adminCtx,
  entity,
  model,
  index,
  onImageClick,
  isSelected = false,
  selectionState = null,
  isFocusable = true,
}: FeatureRowProps = $props()

const statSections = $derived([
  {
    key: 'status',
    title: m.filters__status(),
    icon: DatabaseIcon,
    statuses: model.stats.status,
    className: 'bits-resource-row-stats__status',
  },
  {
    key: 'content',
    title: m.filters__content(),
    icon: BookOpenIcon,
    statuses: model.stats.content,
    className: 'bits-resource-row-stats__content',
  },
  {
    key: 'translation',
    title: m.filters__translation(),
    icon: LanguagesIcon,
    statuses: model.stats.translation,
    className: 'bits-resource-row-stats__translation',
  },
  {
    key: 'image',
    title: m.organisation__images(),
    icon: ImageIcon,
    statuses: model.stats.image,
    className: 'bits-resource-row-stats__image',
  },
  {
    key: 'category',
    title: m.sunny_day_lemur_conquer_short(),
    icon: TagsIcon,
    statuses: model.stats.category,
    className: 'bits-resource-row-stats__category',
  },
  {
    key: 'specifier',
    title: m.admin__forms_common_specifiers_short(),
    icon: PenIcon,
    statuses: model.stats.freeform,
    className: 'bits-resource-row-stats__specifier',
  },
])

function toPlaceholderStatuses(statuses: FeatureRowStatMap): string[] {
  return Object.keys(statuses)
}

// Read accepted Location brands (or the legacy property) for the shared thumbnail.
const brandLogoSrc = $derived(breadlineBrand(entity, getLocale()).logoSrc)
const fallbackImageSrc = $derived(
  brandLogoSrc ??
    (entity.image
      ? undefined
      : getFeatureIdenticonUrl(`${entity.id}:${model.title || 'feature'}`)),
)

function handleRowKeyDown(event: KeyboardEvent): void {
  if (isSelected) return

  if (event.key === 'Enter') {
    event.preventDefault()
    event.stopPropagation()
    navigateOnAdmin(adminCtx, FirstClassResource.feature, entity.id)
    return
  }

  if (event.key === ' ' || event.key === 'Space') {
    event.preventDefault()
    event.stopPropagation()
    if (!brandLogoSrc && entity.image && onImageClick) {
      onImageClick(entity.image as ImageCtxEnvelope, entity)
    }
  }
}

function handleImageClick(image: ImageCtxEnvelope): void {
  onImageClick?.(image, entity)
}

function handleTitleClick(): void {
  navigateOnAdmin(adminCtx, FirstClassResource.feature, entity.id)
}

function handleDescriptionClick(): void {
  navigateOnAdmin(adminCtx, FirstClassResource.feature, entity.id, 'location')
}
</script>

<Row
  {index}
  {isSelected}
  {selectionState}
  {isFocusable}
  variant="feature"
  onclick={handleTitleClick}
  onkeydown={handleRowKeyDown}
  image={brandLogoSrc ? null : entity.image}
  imageSrc={fallbackImageSrc}
  alt={model.imageAlt}
  onImageClick={!brandLogoSrc && entity.image
    ? (handleImageClick as (image: unknown) => void)
    : undefined}
  title={model.title || m.deft_dry_chipmunk_blink()}
  onTitleClick={handleTitleClick}
  description={model.description}
  onDescriptionClick={handleDescriptionClick}
>
  <div class="flex min-w-0 items-center justify-center">
    <VirtualListPrimitive.Secondary>
      {#snippet children()}
        <div class="bits-resource-row-stats">
          {#each statSections as section (section.key)}
            <div class={section.className}>
              <StatsPips
                title={section.title}
                icon={section.icon}
                statuses={section.statuses}
                showTitle={false}
                tooltipMode="native"
              />
            </div>
          {/each}
        </div>
      {/snippet}
      {#snippet fallback()}
        <div
          class="bits-resource-row-stats bits-resource-row-stats--placeholder"
          aria-hidden="true"
        >
          {#each statSections as section (section.key)}
            {@const PlaceholderIcon = section.icon}
            <div
              class={`${section.className} bits-resource-row-stats__placeholder-column`}
            >
              <div class="bits-theme bits-feature-stat bits-feature-stat--placeholder">
                <span class="text-base-content/60 text-xs leading-4">
                  <PlaceholderIcon class="h-4 w-4" />
                </span>
                <div class="flex gap-1.5">
                  {#each toPlaceholderStatuses(section.statuses) as pipKey (pipKey)}
                    <span
                      class="bits-feature-stat__pip bits-feature-stat__pip--pending"
                    ></span>
                  {/each}
                </div>
              </div>
            </div>
          {/each}
        </div>
      {/snippet}
    </VirtualListPrimitive.Secondary>
  </div>
  <FeatureRowPrimitive.StatusSection
    isPublished={model.isPublished}
    isPendingReview={model.isPendingReview}
  />
</Row>
