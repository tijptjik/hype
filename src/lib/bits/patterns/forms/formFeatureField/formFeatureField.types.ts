import type { Property } from '#lib/db/zod/schema/property.types.js'

export type FormFeatureFieldProps = {
  /** Distinguish the same property rendered in separate editor facets. */
  idPrefix?: string
  property: Property
  separateLinkLabels?: boolean
  localeKey: 'en' | 'zhHans' | 'zhHant'
  value?: string | null
  checked?: boolean
  options?: Array<{ value: string; label: string }>
  isEditing?: boolean
  onChange: (value: string | boolean) => void
}
