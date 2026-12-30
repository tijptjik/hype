<script lang="ts">
// I18N
import { m } from '#lib/i18n.js'
// BITS COMPONENTS
import { SelectField } from '#lib/bits/custom/form/index.js'
// ADDRESS
import {
  FLOOR_TYPES,
  FloorTypeSchema,
  addressTerm,
  floorTerms,
  type FloorType,
} from '#lib/addresses/address3d.js'
// TYPES
import type { LocaleKey } from '#lib/types.js'

let {
  id,
  locale,
  value,
  onChange,
}: {
  id: string
  locale: LocaleKey
  value: string
  onChange: (code: FloorType) => void
} = $props()
const addressSelectContentClass =
  'bg-panel! [&>div]:bg-transparent! [&_[role=option]]:bg-transparent! [&_[role=option][data-highlighted]]:bg-foreground/5! [&_[role=option][data-state=checked]]:bg-foreground/5!'
</script>

<SelectField
  contentClass={addressSelectContentClass}
  {id}
  triggerAttrs={{
    id,
    'aria-label': m.feature_address_floor_type(),
  }}
  triggerClass="h-12 min-h-12 w-full! gap-2 rounded-md bg-panel! text-foreground! [&_*]:text-foreground! px-2"
  class={String.raw`w-full min-w-max gap-0! [&_.bits-form\_\_label]:hidden`}
  isEditing={true}
  items={FLOOR_TYPES.map(code => ({
    value: code,
    label: addressTerm(floorTerms[code], locale),
  }))}
  {value}
  onValueChange={code => onChange(FloorTypeSchema.parse(code))}
/>
