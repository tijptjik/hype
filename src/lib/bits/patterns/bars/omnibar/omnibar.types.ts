// SVELTE
import type { Snippet } from 'svelte'
// TYPES
import type { OmniMode } from '#lib/enums.js'
import type { SearchResult, OmniSearchCollection } from '#lib/context/omni.types.js'

export type OmnibarResultSection = {
  collectionType: OmniSearchCollection
  results: SearchResult[]
  limit: number
  totalCount?: number | null
  hasMore?: boolean
  loading?: boolean
  onLoadMore?: () => void
  onPreview?: (ref: string, active: boolean) => void
  onSelection: (ref: string) => void
}

export type OmnibarCollectionItem = {
  id: string
  label: string
  lineBadges?: SearchResult['lineBadges']
}

export type OmnibarSearchProps = {
  updating?: boolean
  viewport?: { height: number; offsetTop: number }
  expanded?: boolean
  term: string
  isTrayOpen: boolean
  sections: OmnibarResultSection[]
  onSearchTermChange: (value: string) => void
  onOpenTray: () => void
  onCloseTray: () => void
  onSelectFirstResult: () => void
  onClearSearchOrCloseTray: () => void
  canStartPlaceSearch?: () => boolean
  onPreviewPlace?: (coordinates: [number, number]) => (() => void) | undefined
  onCreateFeature: (
    event: Event,
    place?: import('#lib/context/featureDraft.svelte.js').PlaceSelection,
  ) => void
}

export type OmnibarNavigationProps = {
  isTrayOpen: boolean
  isCardOpen: boolean
  isCardOpeningPending: boolean
  showArrows: boolean
  showCollectionSwitcher: boolean
  leftDisabled: boolean
  rightDisabled: boolean
  collectionMetaText: string
  featureTitle: string
  navTitle: string
  items: OmnibarCollectionItem[]
  currentIndex: number
  onPrevious: () => void
  onNext: () => void
  onToggleTray: () => void
  onToggleCard: () => void
  onClose: () => void
  onSelectIndex: (index: number) => void
  onCloseTray: () => void
  hasMore?: boolean
  loading?: boolean
  onLoadMore?: () => void
}

export type OmnibarProps = {
  below?: Snippet
  mode: OmniMode
  hasElevatedChrome: boolean
  horizontalOffset: number
  effectiveAppMainWidth: number
  availableViewportHeight: number
  search: OmnibarSearchProps
  navigation: OmnibarNavigationProps
  onDismiss: () => void
}
