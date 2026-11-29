// TYPES
import type {
  RecorderEditor,
  RecorderFilterRow,
  RecorderFieldValue,
  RecorderStatus,
} from '../../../../src/lib/fieldResearch/recorderEditor'
import type { RecorderRecord } from '../../../../src/lib/fieldResearch/recorder'
export type RecordFilterDetails = {
  source: string | RecorderRecord[]
  fields: RecorderEditor['fields']
  types: RecorderEditor['types']
  records: Map<string, RecorderFilterRow>
}

export type RecordFilters = {
  archived: boolean
  images: boolean | null
  title: boolean | null
  description: boolean | null
  types: string[]
  status: Partial<Record<Exclude<keyof RecorderStatus, 'featureType'>, boolean>>
  fields: Record<string, RecorderFieldValue>
}
/** @returns Default visible captures with no content constraints. */
export function emptyFilters(): RecordFilters {
  return {
    archived: false,
    images: null,
    title: null,
    description: null,
    types: [],
    status: {},
    fields: {},
  }
}
/** Count populated filter groups, including explicitly selected false and zero values. */
function detailFilterCount(filters: RecordFilters): number {
  return (
    Number(filters.description !== null) +
    Number(filters.title !== null) +
    Number(filters.types.length > 0) +
    Object.keys(filters.status).length +
    Object.values(filters.fields).filter(
      v => v !== null && v !== '' && (!Array.isArray(v) || v.length > 0),
    ).length
  )
}

/** @param filters Current selection. @returns Number of active filter groups in the sheet. */
export function activeFilterCount(filters: RecordFilters): number {
  return (
    Number(filters.archived) +
    Number(filters.images !== null) +
    detailFilterCount(filters)
  )
}

/** @param filters Current selection. @returns Whether field details must be loaded before filtering. */
export function needsDetails(filters: RecordFilters): boolean {
  return detailFilterCount(filters) > 0
}
/** Match persisted content, treating unselected options as unconstrained.
 * @param record Card identity. @param detail Saved fields. @param filters Selection.
 * @returns Whether the capture meets every selected section.
 */
export function matchesRecord(
  record: RecorderRecord,
  detail: RecorderFilterRow | undefined,
  filters: RecordFilters,
): boolean {
  if (Boolean(record.archived) !== filters.archived) return false
  if (filters.images !== null && Boolean(record.thumbnailRevision) !== filters.images)
    return false
  if (!needsDetails(filters)) return true
  if (!detail) return false
  if (filters.title !== null && Boolean(detail.title.trim()) !== filters.title)
    return false
  if (
    filters.description !== null &&
    Boolean(detail.description.trim()) !== filters.description
  )
    return false
  if (filters.types.length && !filters.types.includes(detail.status.featureType))
    return false
  if (
    Object.entries(filters.status).some(
      ([key, value]) => detail.status[key as keyof RecorderStatus] !== value,
    )
  )
    return false
  return Object.entries(filters.fields).every(([id, selected]) => {
    if (
      selected === null ||
      selected === '' ||
      (Array.isArray(selected) && !selected.length)
    )
      return true
    const value = detail.values[id]
    if (Array.isArray(selected))
      return selected.some(item =>
        Array.isArray(value) ? value.includes(item) : value === item,
      )
    if (typeof selected === 'string')
      return String(value ?? '')
        .toLocaleLowerCase()
        .includes(selected.toLocaleLowerCase())
    return value === selected
  })
}
