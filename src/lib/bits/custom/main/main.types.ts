import type { Snippet } from 'svelte'
import type { FormFacetNavAction } from '#lib/bits/patterns/forms/formFacetNav/index.js'

export interface MainRootProps {
  onDimensionsChange?: (width: number, height: number) => void
  children?: Snippet
  class?: string
}

export interface MainFacetProps {
  children?: Snippet
  class?: string
  isVisible?: boolean
  transition?: 'none' | 'fade'
  attrs?: Record<string, unknown>
  previousAction?: FormFacetNavAction | null
  nextAction?: FormFacetNavAction | null
  centerAction?: FormFacetNavAction | null
  fillHeight?: boolean
  navMode?: 'centered' | 'footer' | 'overlay'
  contentClass?: string
  /** Minimum trailing scroll space beneath content in scrolling facets; defaults to 320px. */
  bottomClearance?: number
  /** Minimum extra scroll travel beyond the taller of the viewport and content. */
  extraScroll?: number
  edgeToEdge?: boolean
}

export interface MainFormProps {
  children?: Snippet
  fallback?: Snippet
  class?: string
  attrs?: Record<string, unknown>
  formEl?: HTMLFormElement
  isReady?: boolean
}

export interface MainFixedSectionProps {
  children?: Snippet
  class?: string
  mode?: 'default' | 'collapsed' | 'fullscreen'
}

export interface MainDualSectionProps {
  class?: string
  isContentVisible?: boolean
  isContentFull?: boolean
  fixed?: Snippet
  content?: Snippet
}

export interface MainVisualSectionProps {
  showControls?: boolean
  splitResizeLabel?: string
  showImage?: boolean
  onHeightChange?: (height: number) => void
  resizeLabel?: string
  class?: string
  isCollapsed?: boolean
  expandedHeight?: number
  heightLimit?: number
  minimumHeight?: number
  collapsedHeight?: number
  imageAspectRatio?: number | null
  leftControls?: Snippet
  centerControls?: Snippet
  rightControls?: Snippet
  map?: Snippet
  image?: Snippet
  onToggleCollapsed?: (next: boolean) => void
}

export interface MainVisualSectionPaneProps {
  children?: Snippet
  class?: string
  isCollapsed?: boolean
}

export interface MainVisualSectionImageProps {
  class?: string
  href?: string
  src?: string | null
  alt: string
  isPending?: boolean
  isCollapsed?: boolean
  emptyText?: string
  onImageLoad?: (size: { width: number; height: number }) => void
}
