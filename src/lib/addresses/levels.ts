// VALIDATION
import { z } from 'zod'
// ADDRESS
import {
  formatFloor,
  parseFloorReference,
  FloorTypeSchema,
} from '#lib/addresses/address3d.js'
import type { LocaleKey } from '#lib/types.js'

export const VenueLevel = z
  .strictObject({
    floorType: FloorTypeSchema,
    floorRef: z.string().trim().max(100),
  })
  .refine(v => !!formatFloor(v, 'en'))
export type Level = z.infer<typeof VenueLevel>
/** Parse a single reference field, expanding only explicit integer ranges.
 * @param row Selected type and uncommitted reference.
 * @returns Ordered floor pairs, or null to keep an invalid draft editable.
 */
export function expandVenueLevel(row: Level): Level[] | null {
  if (row.floorRef.length > 100) return null
  if (row.floorType === 'X') return row.floorRef.trim() ? [row] : null
  if (!row.floorRef.trim()) return row.floorType === 'F' ? null : [row]
  const result: Level[] = []
  for (const item of row.floorRef.normalize('NFKC').split(/[,、]/)) {
    const term = item.trim().replace(/[–—−]|至/g, '-')
    if (!term) return null
    const range = /^(\d+)\s*-\s*(\d+)$/.exec(term)
    if (range) {
      const first = Number(range[1])
      const last = Number(range[2])
      // Bound both endpoints and the allocation before walking the inclusive range.
      if (
        !Number.isSafeInteger(first) ||
        !Number.isSafeInteger(last) ||
        first > last ||
        last - first + result.length >= 100
      )
        return null
      for (let n = first; n <= last; n++)
        result.push({ floorType: 'F', floorRef: String(n) })
      continue
    }
    const { floorType, floorRef } = parseFloorReference(
      term,
      result.length ? 'F' : row.floorType,
    )
    if (
      floorType === 'X' ||
      (floorRef ? !/^\d+[A-Z]?$/i.test(floorRef) : floorType === 'F')
    )
      return null
    result.push({ floorType, floorRef: floorRef.toUpperCase() })
  }
  return result
}

const floorOrder = ['B', 'C', 'G', 'LG', 'UG', 'M', 'P', 'F', 'R', 'X']
const referenceOrder = new Intl.Collator('en', { numeric: true })

/** Compare venue floors in the editor's named order with numeric reference sorting.
 * @param left First floor. @param right Second floor.
 * @returns Sort order without changing the saved evidence.
 */
export function compareVenueLevels(left: Level, right: Level): number {
  return (
    floorOrder.indexOf(left.floorType) - floorOrder.indexOf(right.floorType) ||
    referenceOrder.compare(left.floorRef, right.floorRef)
  )
}

/** Expand a draft before saving, including a reference that still has focus.
 * @param rows Ordered editor values.
 * @returns Validated discrete levels or null on duplicates, invalid input or overflow.
 */
export function expandVenueLevels(rows: Level[]): Level[] | null {
  const levels: Level[] = []
  for (const row of rows) {
    const expanded = expandVenueLevel(row)
    if (!expanded || levels.length + expanded.length > 100) return null
    levels.push(...expanded)
  }
  return new Set(levels.map(level => formatFloor(level, 'en'))).size === levels.length
    ? levels.sort(compareVenueLevels)
    : null
}

export const VenueLevelEdits = z
  .array(VenueLevel)
  .max(100)
  .transform((rows, ctx) => {
    const expanded = expandVenueLevels(rows)
    if (expanded) return expanded
    ctx.addIssue({ code: 'custom', message: 'Invalid or duplicate venue floors' })
    return z.NEVER
  })

/** Format generated addresses without collapsing the editor's discrete floor records.
 * @param levels Operational floors and/or Feature-local pairs.
 * @param locale Display language.
 * @param inherited Additional floor label from an older address.
 * @returns Ordered, localized floor list with ranges for runs of at least three integers.
 */
export function displayFloors(
  levels: readonly Level[],
  locale: LocaleKey,
  inherited = '',
): string {
  const labels: string[] = []
  const ordered = levels.toSorted(compareVenueLevels)
  const seen = new Set<string>()
  let first = 0
  let count = 0
  // Flush at gaps and named levels so G/F can never become the start of a numbered run.
  function flush(): void {
    if (!count) return
    const suffix = locale === 'en' ? '/F' : locale === 'zhHant' ? '樓' : '楼'
    if (count >= 3)
      labels.push(first + (locale === 'en' ? '-' : '至') + (first + count - 1) + suffix)
    else
      for (let offset = 0; offset < count; offset++)
        labels.push(first + offset + suffix)
    count = 0
  }
  for (const level of ordered) {
    const label = formatFloor(level, locale)
    if (!label || seen.has(label)) continue
    seen.add(label)
    const n = Number(level.floorRef)
    if (
      level.floorType === 'F' &&
      /^\d+$/.test(level.floorRef) &&
      Number.isSafeInteger(n) &&
      String(n) === level.floorRef
    ) {
      if (count && n !== first + count) flush()
      if (!count) first = n
      count++
    } else {
      flush()
      labels.push(label)
    }
  }
  flush()
  if (inherited && !seen.has(inherited)) labels.unshift(inherited)
  const last = labels.pop() ?? ''
  return labels.length
    ? labels.join(locale === 'en' ? ', ' : '、') +
        (locale === 'en' ? ' & ' : '及') +
        last
    : last
}
