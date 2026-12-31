// MAP
import { getFeaturePointCoordinates } from './featureSpatial'
import { DEFAULT_MARKER_SPACING } from '#lib/projects/mapSettings.js'
// TYPES
import type { FeatureFromCollection } from '#lib/db/zod/schema/feature.types.js'

type Member = { rows: FeatureFromCollection[]; x: number; y: number }

/** Lay out a stable pair or bounded ring in marker-relative percentages.
 * @param features Current scoped map rows.
 * @param spacing Per-project displacement, with zero opting out.
 * @returns Only members of exact coordinate groups. No geographic values change.
 */
export function markerStacks(
  features: readonly FeatureFromCollection[],
  spacing: ReadonlyMap<string, number>,
): Map<string, Member> {
  const buckets = new Map<string, FeatureFromCollection[]>()
  for (const row of features) {
    const point = getFeaturePointCoordinates(row.geometry)
    if (!point || spacing.get(row.projectId) === 0) continue
    const key = point.join(',')
    const bucket = buckets.get(key)
    if (bucket) bucket.push(row)
    else buckets.set(key, [row])
  }
  const result = new Map<string, Member>()
  for (const rows of buckets.values()) {
    if (rows.length < 2) continue
    rows.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    rows.forEach((row, i) => {
      const r = spacing.get(row.projectId) ?? DEFAULT_MARKER_SPACING
      const angle = (2 * Math.PI * i) / rows.length
      result.set(row.id, {
        rows,
        x: -r * Math.cos(angle),
        y: rows.length === 2 ? 0 : r * Math.sin(angle),
      })
    })
  }
  return result
}

/** Manage native overlays, including asynchronous attachment and retained DOM reuse.
 * @param label Localized group size.
 * @param open Keyboard activation handler.
 * @returns Stack state shared by native and GPU hit testing.
 */
export function createMarkerStacks(
  label: (n: number) => string,
  open: (rows: FeatureFromCollection[]) => void,
) {
  let members = new Map<string, Member>()
  let radius = 0
  let selected: string | null | undefined
  const restore = new Map<string, () => void>()
  function attach(id: string, node: HTMLElement | null): void {
    restore.get(id)?.()
    restore.delete(id)
    const member = members.get(id)
    if (!node || !member) return
    const attrs = ['role', 'aria-label', 'aria-haspopup', 'tabindex'].map(
      key => [key, node.getAttribute(key)] as const,
    )
    const { translate, zIndex } = node.style
    node.style.translate = id === selected ? 'none' : `${member.x}% ${member.y}%`
    if (id === selected) node.style.zIndex = '12'
    node.setAttribute('role', 'button')
    node.setAttribute('aria-label', label(member.rows.length))
    node.setAttribute('aria-haspopup', 'dialog')
    node.tabIndex = 0
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        event.stopPropagation()
        open(member.rows)
      }
    }
    node.addEventListener('keydown', keydown)
    restore.set(id, () => {
      node.removeEventListener('keydown', keydown)
      node.style.translate = translate
      node.style.zIndex = zIndex
      for (const [key, value] of attrs) {
        if (value === null) node.removeAttribute(key)
        else node.setAttribute(key, value)
      }
    })
  }
  return {
    attach,
    get radius() {
      return radius
    },
    get: (id: string) => members.get(id)?.rows,
    sync(
      rows: FeatureFromCollection[],
      spacing: ReadonlyMap<string, number>,
      selectedId: string | null | undefined,
      getElement: (id: string) => HTMLElement | null,
    ) {
      for (const undo of restore.values()) undo()
      restore.clear()
      selected = selectedId
      members = markerStacks(rows, spacing)
      radius = 0
      // Reserve the largest public marker (80px flag) plus its displacement.
      for (const [id, member] of members) {
        radius = Math.max(radius, Math.ceil(40 + 0.8 * Math.abs(member.x)))
        attach(id, getElement(id))
      }
    },
  }
}
