// TYPES

const fieldComponentTypes = [
  'InputField',
  'PhoneField',
  'SelectField',
  'RangeField',
  'TextareaField',
  'UsersField',
  'CustomField',
  'ListField',
  'ToggleField',
  'DisplayField',
] as const

export const classifierComponentTypes = ['SelectField', 'RangeField'] as const

export const specifierComponentTypes = [
  'InputField',
  'PhoneField',
  'TextareaField',
  'ListField',
] as const

export type FieldComponentType = (typeof fieldComponentTypes)[number]
