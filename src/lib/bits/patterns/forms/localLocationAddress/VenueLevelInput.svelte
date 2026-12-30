<script lang="ts">
// I18N
import { m } from '#lib/i18n.js'
// BITS COMPONENTS
import { TextInput } from '#lib/bits/custom/form/index.js'
import FloorTypeSelect from '../formFeatureAddress/FloorTypeSelect.svelte'
// TYPES
import type { Level } from '#lib/locations/venueLevel.js'
import type { LocaleKey } from '#lib/types.js'

let {
  level,
  index,
  locale,
  onChange,
  onBlur,
  onType,
}: {
  level: Level
  index: number
  locale: LocaleKey
  onBlur: () => void
  onType: (next: Level) => void
  onChange: (next: Level) => void
} = $props()
const uid = $props.id()
</script>

<div class="contents">
  <FloorTypeSelect
    id={uid + '-type'}
    {locale}
    value={level.floorType}
    onChange={floorType => {
      onType({ ...level, floorType })
    }}
  />
  <TextInput
    name=""
    id={uid}
    inputClass="w-full! min-w-0! h-10 px-3! text-base! font-medium! bg-transparent text-foreground! placeholder:text-muted-foreground/65!"
    controlClass="h-12 gap-2 bg-panel! text-foreground [&_span]:text-muted-foreground"
    class={String.raw`gap-0! w-full min-w-0 [&_.bits-form\_\_label]:hidden`}
    value={level.floorRef}
    isEditing={true}
    placeholder={level.floorType === 'F' ? m.address_example_floor() : ''}
    inputAttrs={{ size: 1, 'aria-label': `Venue level ${index + 1}`, onblur: onBlur }}
    onValueChange={next => {
      onChange({ ...level, floorRef: next ?? '' })
    }}
  />
</div>
