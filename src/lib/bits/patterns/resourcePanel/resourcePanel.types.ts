import type { Snippet } from 'svelte'
import type { PanelProps } from '#lib/bits/patterns/panels/panel.types.js'

export type ResourcePanelRow = {
  id: string
  name: string
  /** Compact localized label for selected tags; rows keep their full name. */
  shortName?: string
  breadcrumbs: string[]
  published?: boolean
  selected: boolean
  active: boolean
  enabled: boolean
  primaryLabel: string
  toggleLabel: string
  onPrimary: () => void | Promise<void>
  onToggle: () => void | Promise<void>
  onIsolate?: () => void | Promise<void>
  /** Organisation prism chooses exactly one inbox scope instead of toggling a filter. */
  exclusive?: boolean
  /** A place opens details; it has no resource-filter toggle. */
  actionOnly?: boolean
  /** Allow essential labels to wrap in compact embedded layouts. */
  multiline?: boolean
}
export type ResourcePanelSection = {
  id: 'organisation' | 'project' | 'layer' | 'feature'
  title: string
  search: string
  rows: ResourcePanelRow[]
  loading: boolean
  error: boolean
  viewKey: string
  defaultOpen: boolean
  /** Keep search available even for small embedded collections. */
  searchable?: boolean
  onSearch: (value: string) => void
  onReset: () => void
  onNext: () => void | Promise<void>
  onRetry: () => void
  onVisible: (rows: ResourcePanelRow[]) => void
  /** Complete active-layer order, including selected rows hidden by search. */
  reorderIds?: string[]
  onMove?: (id: string, destination: number) => void
  /** Whether the current route is this section's resource index. */
  isIndexActive?: boolean
  onNavigate?: () => void | Promise<void>
}
export type ResourcePanelModel = {
  panel: PanelProps
  open: boolean
  title: string
  showInfo?: boolean
  sections: ResourcePanelSection[]
  onClose: () => void
  loadingMessage?: string
  loadError?: boolean
  onRetryFeatures?: () => void
}
export type ResourcePanelProps = { model: ResourcePanelModel; footer?: Snippet }
