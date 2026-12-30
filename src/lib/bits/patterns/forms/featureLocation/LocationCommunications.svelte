<script lang="ts">
// SVELTE
import { tick } from 'svelte'
// ICONS
import CommunicationsIcon from 'virtual:icons/lucide/messages-square'
import MailIcon from 'virtual:icons/lucide/mail'
import PhoneIcon from 'virtual:icons/lucide/phone'
import LinkIcon from 'virtual:icons/lucide/link'
import AtIcon from 'virtual:icons/lucide/at-sign'
import PlusIcon from 'virtual:icons/lucide/plus'
import LocationValueAction from './LocationValueAction.svelte'
// VALIDATION
import { LocationFactsSchema } from '#lib/locations/validation.js'
// SOCIAL LINKS
import LocationContactLink from './LocationContactLink.svelte'
import { updateSocialLink } from '#lib/locations/socialLinks.js'
// I18N
import { m } from '#lib/i18n.js'
// COMPONENTS
import ProviderOriginalDot from '../localLocationAddress/ProviderOriginalDot.svelte'
import { contactSources, contactKey } from '#lib/locations/contactSources.js'
import LocationTransfer from '../linkedFields/LocationTransfer.svelte'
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
  standalone = false,
  value,
  originals,
  shared = false,
  isEditing,
  onChange = () => {},
}: {
  standalone?: boolean
  value: Pick<LocationProfileEdit['values'], 'emails' | 'websites' | 'socials'> & {
    phoneNumber?: string[] | null
  }
  shared?: boolean
  originals?: LocationProfileEdit['values']
  isEditing: boolean
  onChange?: (value: LocationProfileEdit['values']) => void
} = $props()
const editor = getLinkedFields()
const uid = $props.id()
const contactFields = ['phoneNumber', 'emails', 'websites', 'socials'] as const
// Keep independent destinations for each edited contact list.
const visible = $derived(
  !editor?.available() || contactFields.some(field => editor.visible(field)),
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
type Row = {
  key: string
  text: string
  source?: string
  sourceKey?: string
  cleared?: boolean
}
type Rows = Record<ContactField, Row[]>
/** Keep the source on the row when an earlier sibling is removed. */
function initialRows(): Rows {
  const rows = (field: 'websites' | 'phoneNumber') => {
    const current = value[field] ?? []
    const supplied = contactSources(
      current,
      originals?.[field] ?? (shared ? [] : current),
      field === 'phoneNumber',
    )
    return current.map((text, index) => ({ key: '', text, source: supplied[index] }))
  }
  const emails = value.emails ?? []
  const supplied = originals?.emails ?? (shared ? [] : emails)
  const sources = contactSources(
    emails.map(item => item.address),
    supplied.map(item => item.address),
  )
  return {
    emails: emails.map(({ address, label }, index) => ({
      key: label ?? '',
      text: address,
      source: sources[index],
      sourceKey: supplied.find(item => item.address === sources[index])?.label ?? '',
    })),
    phoneNumber: rows('phoneNumber'),
    websites: rows('websites'),
    socials: Object.entries(value.socials ?? {}).map(([key, text]) => {
      const source = originals?.socials ?? (shared ? {} : (value.socials ?? {}))
      const sourceKey = Object.hasOwn(source, key) ? key : undefined
      return { key, text, sourceKey, source: sourceKey ? source[sourceKey] : undefined }
    }),
  }
}
let drafts = $state<Partial<Rows>>({})
const rows = $derived({ ...initialRows(), ...drafts })
// Compare whole lists as well as visible rows so a deliberate empty list remains discoverable.
function contactValues(field: ContactField, source: boolean): string[] {
  if (!source)
    return rows[field]
      .map(row =>
        field === 'emails' && row.key ? [row.key, row.text].join(' · ') : row.text,
      )
      .filter(Boolean)
  if (field === 'emails')
    return (originals?.emails ?? []).map(item =>
      [item.label, item.address].filter(Boolean).join(' · '),
    )
  if (field === 'socials') return Object.values(originals?.socials ?? {})
  return originals?.[field] ?? []
}
const validEmails = $derived(
  LocationFactsSchema.shape.emails.safeParse(emailValues(rows.emails)).success,
)
const websites = $derived(rows.websites.map(row => row.text))
const socials = $derived(
  rows.socials.map(({ key, text }): [string, string] => [key, text]),
)
$effect(() => {
  if (!isEditing) drafts = {}
})
/** Ignore untouched placeholders while keeping incomplete labelled rows subject to validation. */
function emailValues(
  items: Row[],
): NonNullable<LocationProfileEdit['values']['emails']> {
  return items
    .filter(row => row.text.trim() || row.key.trim())
    .map(({ text, key }) => ({
      address: text.trim(),
      ...(key.trim() ? { label: key.trim() } : {}),
    }))
}
/** Empty rows are transient UI, never invalid phone numbers or URLs in a saved patch. */
function stage(field: ContactField, next: Row[]): void {
  drafts[field] = next
  const filled = next.filter(row => row.text.trim())
  if (field === 'emails') onChange({ emails: emailValues(next) })
  else if (field === 'socials')
    onChange({ socials: Object.fromEntries(filled.map(row => [row.key, row.text])) })
  else onChange({ [field]: filled.map(row => row.text) })
}
function editLink(field: 'websites' | 'socials', index: number, text: string): void {
  const current = rows[field][index]
  let key = current.key
  if (field === 'socials') {
    key = Object.keys(updateSocialLink(socials, index, text))[index]
    if (
      text === current.source &&
      current.sourceKey &&
      !socials.some(([k], i) => i !== index && k === current.sourceKey)
    )
      key = current.sourceKey
  }
  stage(
    field,
    rows[field].map((row, i) =>
      i === index ? { ...row, key, text, cleared: false } : row,
    ),
  )
}
function act(
  field: ContactField,
  index: number,
  action: 'reset' | 'clear' | 'remove',
): void {
  const next = [...rows[field]]
  const row = next[index]
  if (action === 'remove') next.splice(index, 1)
  else if (action === 'clear')
    next[index] = {
      ...row,
      key: field === 'emails' ? '' : row.key,
      text: '',
      cleared: true,
    }
  else {
    // A later entry may have adopted the old service key. Never overwrite it on reset.
    let key = row.sourceKey ?? row.key
    if (
      field === 'socials' &&
      next.some((other, i) => i !== index && other.key === key)
    )
      key = Object.keys(updateSocialLink(socials, index, row.source ?? ''))[index]
    next[index] = {
      ...row,
      text: row.source ?? '',
      key,
      cleared: false,
    }
  }
  stage(field, next)
}
const parts = getLocationParts()
let phoneControl = $state<ReturnType<typeof FeatureFieldPhone>>()

const present = $derived({
  phoneNumber: Boolean(rows.phoneNumber.length),
  emails: Boolean(rows.emails.length),
  websites: Boolean(websites.length),
  socials: Boolean(socials.length),
})
let section = $state<HTMLElement>()

/** Reuse incomplete rows and focus the existing section instead of duplicating controls. */
async function addContact(field: (typeof contactFields)[number]): Promise<void> {
  if (!rows[field].some(row => !row.text.trim()))
    drafts[field] = [...rows[field], { key: '', text: '' }]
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

{#snippet originalDot(field: ContactField, index: number)}
  {@const row = rows[field][index]}
  {#if shared && row && !row.source && row.text}
    <ProviderOriginalDot {field} shared original="" value={row.text} />
  {:else if field === 'emails' && row?.source}
    <ProviderOriginalDot
      {field}
      {shared}
      original={[row.sourceKey, row.source].filter(Boolean).join(' · ')}
      value={[row.key, row.text].filter(Boolean).join(' · ')}
    />
  {:else if field !== 'emails' &&
    originals?.[field] &&
    row?.source &&
    !Object.values(originals[field] ?? {}).some(
      text =>
        contactKey(text, field === 'phoneNumber') ===
        contactKey(row.text, field === 'phoneNumber'),
    )}
    <ProviderOriginalDot {field} {shared} original={row.source} value={row.text} />
  {/if}
{/snippet}
{#snippet contactAction(field: ContactField, index: number, label: string)}
  {#if rows[field][index]}
    {@const row = rows[field][index]}
    <LocationValueAction
      label={label + ' ' + (index + 1)}
      populated={Boolean(row.text.trim() || (field === 'emails' && row.key))}
      changed={Boolean(
        row.source &&
          ((field === 'emails' && row.key !== row.sourceKey) ||
            contactKey(row.source, field === 'phoneNumber') !==
              contactKey(row.text, field === 'phoneNumber')),
      )}
      cleared={row.cleared && !row.source}
      onAction={action => act(field, index, action)}
    />
  {/if}
{/snippet}
{#snippet compare(field: ContactField)}
  {#if shared && isEditing && editor?.available() && editor.profile?.owned(field)}
    {@const pending = editor.profile.pending(field)}
    {@const current = contactValues(field, false)}
    {@const source = contactValues(field, true)}
    {#if pending || !current.length}
      <div
        class="min-w-0 pl-6 text-sm [overflow-wrap:anywhere]"
        data-inline-contact={field}
      >
        {#each pending ? source : [] as text}
          <p>{text}</p>
        {:else}
          {m.feature_title_no_value()}{#if !pending && source.length}
            <ProviderOriginalDot
              {field}
              shared
              original={source.join(' · ')}
              value=""
            />
          {/if}
        {/each}
      </div>
    {/if}
  {/if}
{/snippet}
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
  {#if isEditing}
    <LinkedFieldToggle
      {field}
      label={{
        phoneNumber: m.location_field_phone(),
        emails: m.location_emails(),
        websites: m.location_websites(),
        socials: m.location_socials(),
      }[field]}
    />
  {/if}
  {#if isEditing && editor?.available() && editor.profile?.owned(field)}
    {#if editor.transfer}
      <LocationTransfer {field} />
    {:else}
      <button
        type="button"
        data-contact-reset={field}
        class="text-primary ml-auto rounded px-1 py-1 text-xs font-medium hover:underline"
        aria-pressed={editor.profile.pending(field)}
        onclick={() => editor?.profile?.toggle(field)}
      >
        {editor.profile.pending(field)
          ? m.linked_undo_address()
          : m.linked_reset_shared_values()}
      </button>
    {/if}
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
      <h3
        class={standalone
          ? 'flex min-h-10 items-center gap-2 text-lg font-semibold'
          : 'flex items-center gap-2 text-base font-semibold'}
      >
        <CommunicationsIcon
          class="text-primary size-5"
          aria-hidden="true"
        />{m.location_communications()}
      </h3>
    </div>
  {:else}
    <h2
      class={standalone
        ? 'flex min-h-10 items-center gap-2 text-lg font-semibold'
        : 'flex min-h-10 items-center text-lg font-semibold'}
    >
      {#if standalone}
        <CommunicationsIcon class="text-primary size-5 shrink-0" aria-hidden="true" />
      {/if}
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
    class="group/transfer min-w-0 space-y-1"
  >
    <h4 class="group/contact flex flex-wrap items-center gap-2 text-sm font-semibold">
      <PhoneIcon class="size-4" aria-hidden="true" />
      {m.location_field_phone()}
      {@render actions(
        'phoneNumber',
        m.location_contact_add_phone(),
        !phoneControl?.canAdd(),
      )}
    </h4>
    {@render compare('phoneNumber')}
    {#if !editor?.profile?.pending('phoneNumber')}
      <div class="min-w-0 pl-6">
        <FeatureFieldPhone
          bind:this={phoneControl}
          headerAction
          compact
          allowRemoveLast={Boolean(parts)}
          id={`${uid}-phone`}
          value={JSON.stringify(rows.phoneNumber.map(row => row.text))}
          {isEditing}
          onChange={text => {
            const numbers: string[] = text ? JSON.parse(text) : []
            stage(
              'phoneNumber',
              numbers.map((text, index) => ({
                ...rows.phoneNumber[index],
                key: '',
                text,
                cleared:
                  rows.phoneNumber[index]?.text === text
                    ? rows.phoneNumber[index]?.cleared
                    : false,
              })),
            )
          }}
        >
          {#snippet indicator(index: number)}
            {@render originalDot('phoneNumber', index)}
          {/snippet}
          {#snippet rowAction(index: number)}
            {@render contactAction('phoneNumber', index, m.location_field_phone())}
          {/snippet}
        </FeatureFieldPhone>
      </div>
    {/if}
  </div>
  <div
    hidden={!show('emails')}
    data-contact="emails"
    class="group/transfer min-w-0 space-y-1"
  >
    <h4 class="group/contact flex flex-wrap items-center gap-2 text-sm font-semibold">
      <MailIcon class="size-4" aria-hidden="true" />{m.location_emails()}
      {@render actions(
        'emails',
        m.location_add_email(),
        rows.emails.some(row => !row.text.trim()),
      )}
    </h4>
    {@render compare('emails')}
    {#if !editor?.profile?.pending('emails')}
      {#each rows.emails as row, index}
        <div
          class={isEditing
            ? 'group/value flex min-w-0 items-center gap-2 pl-6'
            : 'flex min-w-0 items-center gap-3 pl-6'}
        >
          <AtIcon
            class={isEditing ? 'size-5 shrink-0' : 'h-5 w-[1.5625rem] shrink-0'}
            aria-hidden="true"
          />
          {#if isEditing}
            <div
              class="grid min-w-0 flex-1 gap-2 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
            >
              <input
                class="border-border min-w-0 rounded-md border px-3 py-2 text-sm"
                type="email"
                autocomplete="off"
                maxlength="254"
                aria-label={m.location_email_address() + ' ' + (index + 1)}
                placeholder={m.location_email_address()}
                value={row.text}
                required={Boolean(row.key.trim())}
                oninput={event => {
                  const text = event.currentTarget.value
                  stage(
                    'emails',
                    rows.emails.map((item, i) =>
                      i === index ? { ...item, text, cleared: false } : item,
                    ),
                  )
                }}
              >
              <input
                class="border-border min-w-0 rounded-md border px-3 py-2 text-sm"
                maxlength="80"
                aria-label={m.location_email_label() + ' ' + (index + 1)}
                placeholder={m.location_email_label()}
                value={row.key}
                oninput={event => {
                  const key = event.currentTarget.value
                  stage(
                    'emails',
                    rows.emails.map((item, i) =>
                      i === index ? { ...item, key, cleared: false } : item,
                    ),
                  )
                }}
              >
            </div>
          {:else}
            <div class="min-w-0 break-words">
              {#if row.key}
                <span class="text-muted-foreground mr-2">{row.key}</span>
              {/if}<a class="break-all underline" href={`mailto:${row.text}`}
                >{row.text}</a
              >
            </div>
          {/if}
          {@render originalDot('emails', index)}
          {#if isEditing}
            {@render contactAction('emails', index, m.location_emails())}
          {/if}
        </div>
      {/each}
      {#if isEditing && !validEmails}
        <p role="alert" class="text-destructive text-sm">
          {m.location_email_invalid()}
        </p>
      {/if}
    {/if}
  </div>
  <div
    hidden={!show('websites')}
    data-contact="websites"
    class="group/transfer min-w-0 space-y-1"
  >
    <h4 class="group/contact flex flex-wrap items-center gap-2 text-sm font-semibold">
      <LinkIcon class="size-4" aria-hidden="true" />
      {m.location_websites()}
      {@render actions('websites', m.location_add_website(), websites.includes(''))}
    </h4>
    {@render compare('websites')}
    {#if !editor?.profile?.pending('websites')}
      <div class={isEditing ? 'space-y-1' : 'space-y-2'}>
        {#each websites as url, index}
          <div
            class={isEditing
              ? 'group/value flex min-w-0 items-center gap-2 pl-6'
              : 'flex min-h-12 min-w-0 items-center gap-3 pl-6 text-base [&>span[aria-hidden]]:w-[1.5625rem]'}
          >
            <LocationContactLink
              value={url}
              label={`${m.location_websites()} ${index + 1}`}
              {isEditing}
              onChange={next => editLink('websites', index, next)}
            />
            {@render originalDot('websites', index)}
            {#if isEditing}
              {@render contactAction('websites', index, m.location_websites())}
            {/if}
          </div>
        {/each}
      </div>
    {/if}
  </div>
  <div
    hidden={!show('socials')}
    data-contact="socials"
    class="group/transfer min-w-0 space-y-1"
  >
    <h4 class="group/contact flex flex-wrap items-center gap-2 text-sm font-semibold">
      <AtIcon class="size-4" aria-hidden="true" />
      {m.location_socials()}
      {@render actions(
        'socials',
        m.location_add_social(),
        socials.some(([service, url]) => !service || !url),
      )}
    </h4>
    {@render compare('socials')}
    {#if !editor?.profile?.pending('socials')}
      <div class={isEditing ? 'space-y-1' : 'space-y-2'}>
        {#each socials as [, url], index}
          <div
            class={isEditing
              ? 'group/value flex min-w-0 items-center gap-2 pl-6'
              : 'flex min-h-12 min-w-0 items-center gap-3 pl-6 text-base [&>span[aria-hidden]]:w-[1.5625rem]'}
          >
            <LocationContactLink
              value={url}
              label={`${m.location_socials()} ${index + 1}`}
              {isEditing}
              onChange={next => editLink('socials', index, next)}
            />
            {@render originalDot('socials', index)}
            {#if isEditing}
              {@render contactAction('socials', index, m.location_socials())}
            {/if}
          </div>
        {/each}
      </div>
    {/if}
  </div>
{/snippet}
