// BITS
import { cx } from '#lib/bits/utils.js'

// Fields share the resource workspace: three columns with regular form labels and the shared resource control appearance.
export const FORM_FEATURE_FIELDS_ROOT_CLASS = cx(
  'flex flex-col items-stretch [&>*]:w-full',
  String.raw`[&_.bits-feature-fields\_\_grid]:grid-cols-1 @min-[640px]:[&_.bits-feature-fields\_\_grid]:grid-cols-2 @min-[1050px]:[&_.bits-feature-fields\_\_grid]:grid-cols-3 [&_.bits-feature-fields\_\_grid]:gap-0`,
  '[&_.bits-feature-field]:rounded-none [&_.bits-feature-field]:border-0 [&_.bits-feature-field]:border-b [&_.bits-feature-field]:border-border/50 [&_.bits-feature-field]:bg-transparent [&_.bits-feature-field]:shadow-none [&_.bits-feature-field]:before:hidden',
  // Carry column dividers through the full field.
  '@min-[640px]:@max-[1050px]:[&_.bits-feature-field:nth-child(odd)]:border-r @min-[1050px]:[&_.bits-feature-field:not(:nth-child(3n))]:border-r',
  String.raw`[&_.bits-feature-field\_\_subtitle]:hidden`,
  // Match inline resource fields in both modes; the parent owns the label spacing.
  String.raw`[&_.bits-feature-field_.bits-form\_\_control-wrap]:bg-transparent! [&_.bits-feature-field_.bits-form\_\_control-wrap]:min-h-10 [&_.bits-feature-field_.bits-form\_\_control-wrap]:rounded-md! [&_.bits-feature-field_.bits-form\_\_control-wrap]:shadow-none! [&_.bits-feature-field_.bits-form\_\_control-wrap--editing]:border-border/30 [&_.bits-feature-field_.bits-form\_\_control-wrap--editing:hover]:border-border/60 [&_.bits-feature-field_.bits-form\_\_control-wrap--editing:focus-within]:border-primary/70`,
  String.raw`[&_.bits-feature-field_.bits-form\_\_control-wrap:not(.bits-form\_\_control-wrap--editing)]:border-transparent! [&_.bits-feature-field_.bits-form\_\_control-wrap:not(.bits-form\_\_control-wrap--editing)]:ring-0!`,
  String.raw`[&_.bits-feature-field_.bits-form\_\_control--input]:h-10 [&_.bits-feature-field_.bits-form\_\_field]:gap-0 [&_.bits-feature-field_.bits-form\_\_select-display]:min-h-10 [&_.bits-feature-field_.bits-form\_\_select-display]:py-2`,
)

export const FORM_FEATURE_FIELDS_SECTION_CLASS = 'pb-12'

export const FORM_FEATURE_FIELDS_TRANSLATABLE_SECTION_CLASS = cx(
  'bits-form__i18n-section',
  'pb-6 [&_[data-locale-toolbar]]:mx-6 [&_[data-locale-toolbar]]:my-3 [&>small]:mx-6 [&>small]:mb-2 [&>small]:text-muted-foreground',
  'block w-full min-w-full self-stretch',
  '[&_.bits-form__i18n-section]:flex',
  '[&_.bits-form__i18n-section]:w-full',
  '[&_.bits-form__i18n-section]:min-w-full',
  '[&_.bits-form__i18n-section]:self-stretch',
  '[&_.bits-form__i18n-section]:flex-col',
)

export const FORM_FEATURE_FIELDS_TRANSLATABLE_GRID_CLASS = cx(
  'grid w-full grid-cols-1 @min-[640px]:grid-cols-2 @min-[1050px]:grid-cols-3',
  // Add eight pixels inside first-row cells without interrupting their borders.
  '[&>article:first-child]:pt-[calc(1rem+8px)] @min-[640px]:[&>article:nth-child(2)]:pt-[calc(1rem+8px)] @min-[1050px]:[&>article:nth-child(3)]:pt-[calc(1rem+8px)]',
  // Property cards keep separators when their grid wraps to two or one columns.
  '[&>article]:border-0 [&>article]:border-b [&>article]:border-border/50',
  '@min-[640px]:@max-[1050px]:[&>article:nth-child(odd)]:border-r @min-[1050px]:[&>article:not(:nth-child(3n))]:border-r',
)

// The same content box in both modes keeps translated values on their reading baselines.
export const FORM_FEATURE_FIELDS_TRANSLATABLE_CARD_CLASS = cx(
  'min-w-0 space-y-2 px-6 py-4',
  String.raw`[&_.bits-form\_\_control-wrap]:bg-transparent! [&_.bits-form\_\_control-wrap]:border-border/30! [&_.bits-form\_\_control-wrap]:rounded-md! [&_.bits-form\_\_control-wrap]:shadow-none! [&_.bits-form\_\_control-wrap]:p-0! [&_.bits-form\_\_control-wrap:hover]:border-border/60! [&_.bits-form\_\_control-wrap:focus-within]:border-primary/70! [&_.bits-form\_\_control-wrap]:min-h-0!`,
  String.raw`[&_.bits-form\_\_control]:bg-transparent! [&_.bits-form\_\_control]:px-2! [&_.bits-form\_\_control]:py-1! [&_.bits-form\_\_control]:text-sm! [&_.bits-form\_\_control]:leading-6! [&_.bits-form\_\_control]:min-h-0! [&_.bits-form\_\_control]:h-auto! [&_.bits-form\_\_gen-ai-wrap]:absolute! [&_.bits-form\_\_gen-ai-wrap]:right-0!`,
  '[&_textarea]:max-h-none! [&_textarea]:field-sizing-content [&_textarea]:resize-none [&_textarea]:min-h-0! [&_textarea]:h-auto!',
)
