// SVELTE
import { getContext, setContext } from 'svelte'

export type LinkedField =
  | 'names'
  | 'phoneNumber'
  | 'emails'
  | 'websites'
  | 'socials'
  | 'brands'
  | 'location'
  | 'geometry'
export type TransferField = LinkedField | 'accessibility'
export type LinkedFieldMode = 'community' | 'internal'
const key = Symbol('linked-fields')
const partsKey = Symbol('location-parts')
export type ContactField = 'phoneNumber' | 'emails' | 'websites' | 'socials'

/** Only unoccupied parts are registered by the mounted editor sections. */
class LocationParts {
  brand = $state<(() => void) | undefined>()
  contacts = $state<Partial<Record<ContactField, () => void>>>({})
}

/** Provide one set of sidebar actions for this editor. @returns The form-local actions. */
export function provideLocationParts(): LocationParts {
  return setContext(partsKey, new LocationParts())
}

/** Read sidebar actions without requiring a linked Feature. @returns Actions when the editor has a sidebar. */
export function getLocationParts(): LocationParts | undefined {
  return getContext<LocationParts | undefined>(partsKey)
}

/** Form-local presentation; assignments remain owned by the existing form save path. */
export class LinkedFields {
  filter = $state<'all' | 'none' | LinkedFieldMode>('all')

  constructor(
    readonly available: () => boolean,
    readonly canShare: () => boolean,
    readonly mode: (field: LinkedField) => LinkedFieldMode,
    readonly change: (fields: LinkedField[], mode: LinkedFieldMode) => void,
    readonly addressReset?: {
      available: (field: 'location' | 'geometry') => boolean
      pending: (field: 'location' | 'geometry') => boolean
      toggle: (field: 'location' | 'geometry') => void
      any: () => boolean
      discard?: (field: 'location' | 'geometry') => void
    },
    readonly dirty: (field: LinkedField | 'accessibility') => boolean = () => false,
    readonly profile?: {
      owned: (field: LinkedField, locale?: string) => boolean
      pending: (field: LinkedField, locale?: string) => boolean
      toggle: (field: 'names' | ContactField, locale?: string) => void
      locales: () => string[]
      savedName?: (locale: string) => string
    },
    readonly transfer?: {
      canRelease: () => boolean
      canContribute: () => boolean
      owned: (field: TransferField, locale?: string) => boolean
      pending: (field: TransferField, locale?: string) => boolean
      sharing: (field: TransferField, locale?: string) => boolean
      toggle: (field: TransferField, locale?: string, outward?: boolean) => void
    },
  ) {}

  /** Filter presentation without unmounting inputs or changing their values.
   * @param field Assignment being displayed. @returns Whether the field is visible.
   */
  visible(field: LinkedField, locale?: string): boolean {
    // Filter by the draft. Keep saved ownership available to the Undo controls.
    const ownership = this.transfer ?? this.profile
    const origin = ownership
      ? ownership.owned(field, locale) &&
        !ownership.pending(field, locale) &&
        !this.transfer?.sharing(field, locale)
        ? 'internal'
        : 'community'
      : this.mode(field)
    return !this.available() || this.filter === 'all' || this.filter === origin
  }
}

/** Provide one editor's controls to its field sections.
 * @param editor Form-owned state. @returns The same editor.
 */
export function provideLinkedFields(editor: LinkedFields): LinkedFields {
  provideLocationParts()
  return setContext(key, editor)
}

/** Read optional controls; standalone editors keep their existing behaviour.
 * @returns The enclosing editor, when provided.
 */
export function getLinkedFields(): LinkedFields | undefined {
  return getContext<LinkedFields | undefined>(key)
}
