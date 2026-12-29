import type { Property } from '#lib/db/zod/schema/property.types.js'

export type FeatureFieldSectionItem = {
  property: Property
  value?: string | null
  checked?: boolean
  options?: Array<{ value: string; label: string }>
  isEditing?: boolean
  onChange: (value: string | boolean) => void
}

export type FormFeatureFieldsSectionProps = {
  title?: string
  subtitle?: string
  separateLinkLabels?: boolean
  localeKey: 'en' | 'zhHans' | 'zhHant'
  items: FeatureFieldSectionItem[]
  columns?: 1 | 2 | 3
  isEditing?: boolean
  class?: string
}
