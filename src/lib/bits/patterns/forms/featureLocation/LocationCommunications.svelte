<script lang="ts">
// SVELTE
import { tick } from 'svelte'
// ICONS
import CommunicationsIcon from 'virtual:icons/lucide/messages-square'
import PhoneIcon from 'virtual:icons/lucide/phone'
import LinkIcon from 'virtual:icons/lucide/link'
import AtIcon from 'virtual:icons/lucide/at-sign'
import PlusIcon from 'virtual:icons/lucide/plus'
import RemoveIcon from 'virtual:icons/lucide/x'
// SOCIAL LINKS
import LocationContactLink from './LocationContactLink.svelte'
import { updateSocialLink } from '#lib/locations/socialLinks.js'
// I18N
import { m } from '#lib/i18n.js'
// COMPONENTS
import LinkedFieldToggle from '../linkedFields/LinkedFieldToggle.svelte'
import FeatureFieldPhone from '../formFeatureField/components/FeatureFieldPhone.svelte'
// CONTEXT
import {
  getLinkedFields,
  getLocationParts,
  type ContactField,
} from '../linkedFields/linkedFields.svelte.js'
// TYPES
import type { LocationProfileEdit } from '#lib/locations/profileEdit.js'
let {
  value,
  isEditing,
  onChange = () => {},
}: {
  value: Pick<LocationProfileEdit['values'], 'websites' | 'socials'> & {
    phoneNumber?: string[] | null
  }
  isEditing: boolean
  onChange?: (value: LocationProfileEdit['values']) => void
} = $props()
const editor = getLinkedFields()
const uid = $props.id()
const contactFields = ['phoneNumber', 'websites', 'socials'] as const
// Legacy mixed assignments remain intact until the whole section is explicitly changed.
const visible = $derived(
  !editor?.available() || contactFields.some(field => editor.visible(field)),
)
const changed = $derived(
  contactFields.filter(key => editor?.dirty(key) && !editor.profile?.pending(key)),
)
/** Empty overrides still need an accessible reset action. */
function show(field: ContactField): boolean {
  if (!isEditing) return present[field]
  return (
    (!editor || editor.visible(field)) &&
    (!parts ||
      present[field] ||
      Boolean(
        editor?.available() && (editor.profile?.owned(field) || editor.dirty(field)),
      ))
  )
}
const websites = $derived(value.websites ?? [])
const socials = $derived(Object.entries(value.socials ?? {}))
const parts = getLocationParts()
let phoneControl = $state<ReturnType<typeof FeatureFieldPhone>>()
let phoneRevealed = $state(false)

const present = $derived({
  phoneNumber: Boolean(value.phoneNumber?.length || phoneRevealed),
  websites: Boolean(websites.length),
  socials: Boolean(socials.length),
})
let section = $state<HTMLElement>()

/** Reuse incomplete rows and focus the existing section instead of duplicating controls. */
async function addContact(field: (typeof contactFields)[number]): Promise<void> {
  if (field === 'phoneNumber') phoneRevealed = true
  else if (field === 'websites') {
    if (!websites.includes('')) onChange({ websites: [...websites, ''] })
  } else if (!socials.some(([service, url]) => !service || !url))
    onChange({ socials: { ...value.socials, '': '' } })
  await tick()
  const inputs = section?.querySelectorAll<HTMLInputElement>(
    `[data-contact="${field}"] input:not([type=hidden])`,
  )
  if (inputs?.length)
    (
      Array.from(inputs).find(input => !input.value) ?? inputs[inputs.length - 1]
    ).focus()
}
$effect(() => {
  if (!parts || !isEditing || !visible) return
  const available: Partial<Record<ContactField, () => void>> = {}
  for (const field of contactFields)
    if (
      !present[field] &&
      (!editor || editor.visible(field)) &&
      !editor?.profile?.pending(field)
    )
      available[field] = () => addContact(field)
  parts.contacts = available
  return () => {
    parts.contacts = {}
  }
})
</script>

{#snippet actions(field: ContactField, label: string, disabled: boolean)}
  {#if isEditing && !editor?.profile?.pending(field)}
    <button
      type="button"
      aria-label={label}
      data-tooltip={label}
      {disabled}
      class="text-primary hover:bg-muted inline-flex min-h-8 items-center gap-1 rounded px-1.5 text-xs font-medium disabled:opacity-40"
      onclick={() =>
        field === 'phoneNumber' ? phoneControl?.add() : addContact(field)}
    >
      <PlusIcon class="size-3.5" aria-hidden="true" />{m.location_contact_new()}
    </button>
  {/if}
  {#if isEditing && editor?.available() && editor.profile?.owned(field)}
    <button
      type="button"
      data-contact-reset={field}
      class="text-primary ml-auto text-xs font-normal"
      onclick={() => editor?.profile?.toggle(field)}
    >
      {editor.profile.pending(field)
        ? m.linked_undo_address()
        : m.linked_reset_shared_values()}
    </button>
  {/if}
{/snippet}
<section
  bind:this={section}
  hidden={!visible || !contactFields.some(show)}
  class="col-span-6 min-w-0 {isEditing
    ? 'border-border space-y-5 border-t pt-5'
    : 'space-y-2'}"
  aria-label={m.location_communications()}
>
  {#if isEditing}
    <div class="flex min-w-0 flex-wrap items-center gap-x-2">
      <h3 class="flex items-center gap-2 text-base font-semibold">
        <CommunicationsIcon
          class="text-primary size-5"
          aria-hidden="true"
        />{m.location_communications()}
      </h3>
      <LinkedFieldToggle
        field="phoneNumber"
        fields={changed}
        label={m.location_communications()}
      />
    </div>
  {:else}
    <h2 class="flex min-h-10 items-center text-lg font-semibold">
      {m.location_communications()}
    </h2>
  {/if}
  <div
    class={isEditing
      ? 'space-y-5'
      : 'border-border/70 divide-border/60 min-w-0 divide-y overflow-hidden rounded-xl border [&>div]:p-4'}
  >
    {@render groups()}
  </div>
</section>

{#snippet groups()}
  <div
    hidden={!show('phoneNumber')}
    data-contact="phoneNumber"
    class="min-w-0 space-y-1"
  >
    <h4 class="flex flex-wrap items-center gap-2 text-sm font-semibold">
      <PhoneIcon class="size-4" aria-hidden="true" />
      {m.location_field_phone()}
      {@render actions(
        'phoneNumber',
        m.location_contact_add_phone(),
        !phoneControl?.canAdd(),
      )}
    </h4>
    {#if !editor?.profile?.pending('phoneNumber')}
      <div class="min-w-0 pl-6">
        <FeatureFieldPhone
          bind:this={phoneControl}
          headerAction
          compact
          allowRemoveLast={Boolean(parts)}
          id={`${uid}-phone`}
          value={JSON.stringify(value.phoneNumber ?? [])}
          {isEditing}
          onChange={text => {
            const phoneNumber = text ? JSON.parse(text) : []
            phoneRevealed = phoneNumber.length > 0
            onChange({ phoneNumber })
          }}
        />
      </div>
    {/if}
  </div>
  <div hidden={!show('websites')} data-contact="websites" class="min-w-0 space-y-1">
    <h4 class="flex flex-wrap items-center gap-2 text-sm font-semibold">
      <LinkIcon class="size-4" aria-hidden="true" />
      {m.location_websites()}
      {@render actions('websites', m.location_add_website(), websites.includes(''))}
    </h4>
    {#if !editor?.profile?.pending('websites')}
      {#each websites as url, index}
        <div class="flex min-w-0 items-center gap-2 pl-6">
          <LocationContactLink
            value={url}
            label={`${m.location_websites()} ${index + 1}`}
            {isEditing}
            onChange={next =>
              onChange({
                websites: websites.map((value, i) => (i === index ? next : value)),
              })}
          />
          {#if isEditing}
            <button
              type="button"
              class="text-muted-foreground hover:bg-destructive/10 hover:text-destructive flex size-9 shrink-0 items-center justify-center rounded"
              aria-label={m.location_remove_contact()}
              onclick={() =>
                onChange({ websites: websites.filter((_, i) => i !== index) })}
            >
              <RemoveIcon class="size-4" />
            </button>
          {/if}
        </div>
      {/each}
    {/if}
  </div>
  <div hidden={!show('socials')} data-contact="socials" class="min-w-0 space-y-1">
    <h4 class="flex flex-wrap items-center gap-2 text-sm font-semibold">
      <AtIcon class="size-4" aria-hidden="true" />
      {m.location_socials()}
      {@render actions(
        'socials',
        m.location_add_social(),
        socials.some(([service, url]) => !service || !url),
      )}
    </h4>
    {#if !editor?.profile?.pending('socials')}
      {#each socials as [, url], index}
        <div class="flex min-w-0 items-center gap-2 pl-6">
          <LocationContactLink
            value={url}
            label={`${m.location_socials()} ${index + 1}`}
            {isEditing}
            onChange={next =>
              onChange({ socials: updateSocialLink(socials, index, next) })}
          />
          {#if isEditing}
            <button
              type="button"
              class="text-muted-foreground hover:bg-destructive/10 hover:text-destructive flex size-9 shrink-0 items-center justify-center rounded"
              aria-label={m.location_remove_contact()}
              onclick={() =>
                onChange({
                  socials: Object.fromEntries(socials.filter((_, i) => i !== index)),
                })}
            >
              <RemoveIcon class="size-4" />
            </button>
          {/if}
        </div>
      {/each}
    {/if}
  </div>
{/snippet}
