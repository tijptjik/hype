import type { Component, Snippet } from 'svelte'
import type { HTMLAttributes } from 'svelte/elements'
import type { ButtonColor, ButtonStyle } from '#lib/bits/core/index.js'

export type HeaderLayoutMode = 'card' | 'table' | 'list'

export interface HeaderCrumb {
  name: string
  href?: string
}

export interface HeaderButtonActionConfig {
  /** Stable identity when a control's label changes with its state. */
  id?: string
  text: string
  onClick?: () => void
  icon?: Component | null
  iconClass?: string
  class?: string
  attrs?: Record<string, unknown>
  disabled?: boolean
  color?: ButtonColor
  style?: ButtonStyle
  alwaysHideLabel?: boolean
  hideLabelInstantly?: boolean
  hideLabelBelow?: number
}

export interface HeaderStatusActionConfig {
  text: string
  icon?: Component | null
  iconClass?: string
  class?: string
  ariaLive?: 'off' | 'polite' | 'assertive'
}

export type HeaderActionConfig =
  | ({ kind: 'button' } & HeaderButtonActionConfig)
  | ({ kind: 'status' } & HeaderStatusActionConfig)

export interface HeaderPublishPromptConfig {
  text: string
  actionText: string
  onClick: () => void
}

export interface HeaderTitleMenuItemConfig {
  label: string
  onSelect?: () => void
  icon?: Component | null
  class?: string
  iconClass?: string
  disabled?: boolean
}

export interface HeaderTitleMenuActionConfig {
  isVisible?: boolean
  ariaLabel?: string
  items?: HeaderTitleMenuItemConfig[]
}

export interface HeaderTitleConfig {
  text?: string
  description?: string
  icon?: Component
  iconHoverColor?: string
  href?: string
  crumbs?: HeaderCrumb[]
  menuAction?: HeaderTitleMenuActionConfig
}

export interface HeaderNewConfig {
  disabled?: boolean
  isCreatable?: boolean
  onCreate?: () => void
  label?: string
}

export interface HeaderFilterConfig {
  leading?: HeaderLayoutRegionConfig | null
  isFilterable?: boolean
  placeholder?: string
  debounceMs?: number
  onFilter?: (query: string) => void
  onFocusChange?: (isFocused: boolean) => void
  onAdvanceFromSearch?: () => void
}

export interface HeaderFacetItem {
  hideLabel?: boolean
  ref: string
  label: string
  icon?: Component | null
  class?: string
  hasIssues?: boolean
  disabled?: boolean
}

export interface HeaderFacetsConfig {
  items?: HeaderFacetItem[]
  active?: string | false
  onFacetChange?: (ref: string) => void
}

export interface HeaderViewActionsConfig {
  isVisible?: boolean
  controlsAction?: HeaderButtonActionConfig
  layoutAction?: HeaderButtonActionConfig
  trailingContent?: HeaderLayoutRegionConfig | null
  extraActions?: HeaderButtonActionConfig[]
  content?: HeaderLayoutRegionConfig | null
}

export interface HeaderTaskActionsConfig {
  isVisible?: boolean
  actions?: HeaderButtonActionConfig[]
  content?: HeaderLayoutRegionConfig | null
}

export interface HeaderFormActionsConfig {
  content?: Snippet | null
  isVisible?: boolean
  primaryAction?: HeaderButtonActionConfig | null
  relatedActions?: HeaderButtonActionConfig[]
  locationsAction?: HeaderButtonActionConfig | null
  featuresAction?: HeaderButtonActionConfig | null
  changelogAction?: HeaderButtonActionConfig | null
  historyAction?: HeaderButtonActionConfig | null
  usersAction?: HeaderButtonActionConfig | null
  shareAction?: HeaderButtonActionConfig | null
  saveAction?: HeaderButtonActionConfig | null
  deleteAction?: HeaderButtonActionConfig | null
  publishAction?: HeaderActionConfig | null
  publishPrompt?: HeaderPublishPromptConfig | null
  previewAction?: HeaderButtonActionConfig | null
}

export interface HeaderAvatarConfig {
  isVisible?: boolean
  name?: string | null
  src?: string | null
  alt?: string
  fallback?: string
  onClick?: () => void
  transitionDirection?: 'left' | 'right'
}

export interface HeaderLayoutRegionConfig {
  component?: Component<Record<string, unknown>> | null
  props?: Record<string, unknown>
  isVisible?: boolean
  height?: string
}

export interface HeaderProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  /** Main-panel left edge, used to align desktop navigation with its content. */
  contentStart?: number
  shareAction?: HeaderButtonActionConfig | null
  brand?: {
    src: string
    alt: string
    monochrome?: boolean
    reload?: boolean
    href?: string
    label?: string
  }
  query?: string
  title?: HeaderTitleConfig
  newAction?: HeaderNewConfig
  filter?: HeaderFilterConfig
  facets?: HeaderFacetsConfig
  viewActions?: HeaderViewActionsConfig
  taskActions?: HeaderTaskActionsConfig
  formActions?: HeaderFormActionsConfig
  avatar?: HeaderAvatarConfig
  controlBar?: HeaderLayoutRegionConfig | null
  footer?: HeaderLayoutRegionConfig | null
}
