import type { RecorderPlacement } from './recorder'

/** Small wire contract keeps database and web-editor dependencies out of the device bundle. */
export type RecorderField = {
  id: string
  key: string
  type: string
  component: string
  dataType:
    | 'text'
    | 'list'
    | 'number'
    | 'date'
    | 'boolean'
    | 'link'
    | 'dateRange'
    | 'timeRange'
  cardinality: 'one' | 'many'
  dateResolution: 'decade' | 'year' | 'month' | 'day'
  timeMaxHour: 24 | 36
  min: number | null
  max: number | null
  i18n?: Record<string, { label?: string | null }>
  values?: {
    id: string
    value: string
    icon?: string | null
    i18n?: Record<string, { value?: string | null }>
  }[]
}

export type RecorderFieldValue = string | number | boolean | string[] | null
export type RecorderStatus = {
  featureType: string
  isVisitable: boolean
  isIntangible: boolean
  isDraft: boolean
  isPendingReview: boolean
}
export type RecorderEditor = {
  id: string
  annotation: string
  description: string
  title: string
  revisionId: string
  version: number
  modifiedAt: string
  photoRevisions: string[]
  manageable?: boolean
  editable: boolean
  status: RecorderStatus
  types: { id: string; label: string; kind?: string }[]
  fields: RecorderField[]
  values: Record<string, RecorderFieldValue>
}
export type RecorderEdit = Pick<
  RecorderEditor,
  'id' | 'revisionId' | 'version' | 'modifiedAt' | 'status' | 'values'
> &
  Partial<Pick<RecorderEditor, 'title' | 'description'>> & {
    annotationEdit?: { previous: string; value: string }
    placement?: RecorderPlacement
  }

/** Saved values and shared field definitions used by the session index. */
export type RecorderFilterRow = Pick<
  RecorderEditor,
  'id' | 'title' | 'description' | 'status' | 'values'
>
export type RecorderFilterCatalogue = {
  layers: Record<string, Pick<RecorderEditor, 'fields' | 'types'>>
  records: (Omit<RecorderEditor, 'fields' | 'types'> & { layerId: string })[]
}
