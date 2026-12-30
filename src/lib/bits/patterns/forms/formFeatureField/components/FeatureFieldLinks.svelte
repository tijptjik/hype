<script lang="ts">
// SVELTE
import { onDestroy } from 'svelte'
// DRAG AND DROP
import { draggable, droppable, type DragDropState } from '@thisux/sveltednd'
import { getDropIndex } from '#lib/client/services/dragDrop.js'
// COMPONENTS
import { shortLocaleLabel } from '#lib/bits/custom/localeControls/localeControls.js'
import { TextInput } from '#lib/bits/custom/index.js'
import FormSection from '#lib/bits/patterns/forms/formI18nSection/components/FormSection.svelte'
// I18N
import { toLocaleKey, getLocaleKey, m } from '#lib/i18n.js'
import type { Locale } from '#lib/types.js'
// ICONS
import LinkIcon from 'virtual:icons/lucide/link'
import GripIcon from 'virtual:icons/lucide/grip-vertical'
import TrashIcon from 'virtual:icons/proicons/delete'
import PlusIcon from 'virtual:icons/proicons/add'
// API
import { translateText } from '#lib/api/translation.remote.js'
import { getLinkTitle } from '#lib/api/link.remote.js'
// VALUE CONTRACT
import { LINK_LIMIT, LinkUrl, type LinkItem } from '#lib/properties/value.js'

let {
  fieldLabel = '',
  shownLocales,
  value = '',
  cardinality = 'one',
  isEditing = true,
  headerAction = false,
  collapsed = false,
  onChange,
}: {
  fieldLabel?: string
  shownLocales?: string[]
  collapsed?: boolean
  headerAction?: boolean
  value?: string | null
  cardinality?: 'one' | 'many'
  isEditing?: boolean
  onChange: (value: string) => void
} = $props()
const decoded = $derived.by(() => {
  if (!value) return { items: [] as LinkItem[], available: true }
  try {
    const parsed = JSON.parse(value)
    // Allow incomplete text while editing, but never discard unknown payload fields.
    if (
      parsed.version !== 1 ||
      !Array.isArray(parsed.items) ||
      parsed.items.length > LINK_LIMIT ||
      Object.keys(parsed).some(key => key !== 'version' && key !== 'items') ||
      parsed.items.some(
        (item: LinkItem) =>
          !item ||
          typeof item.id !== 'string' ||
          typeof item.url !== 'string' ||
          !item.label ||
          typeof item.label !== 'object' ||
          Array.isArray(item.label) ||
          Object.keys(item).some(key => !['id', 'url', 'label'].includes(key)) ||
          Object.entries(item.label).some(
            ([key, label]) =>
              !['en', 'zhHans', 'zhHant'].includes(key) || typeof label !== 'string',
          ),
      ) ||
      new Set(parsed.items.map((item: LinkItem) => item.id)).size !==
        parsed.items.length
    )
      throw new Error('Unsupported value')
    return { items: parsed.items as LinkItem[], available: true }
  } catch {
    return { items: [] as LinkItem[], available: false }
  }
})
let titleStatus = $state<Record<string, string>>({})
const requestedUrls = new Map<string, string>()
let active = true
onDestroy(() => {
  active = false
})
let editGeneration = 0
$effect(() => {
  if (!isEditing) {
    // Ending an edit invalidates pending work even if the editor is reopened later.
    editGeneration += 1
    requestedUrls.clear()
    titleStatus = {}
  }
})

/** Fills an empty label only while the same pasted URL still belongs to this item. */
async function lookupTitle(id: string, url: string): Promise<void> {
  if (
    !active ||
    !isEditing ||
    !/^https?:\/\//i.test(url) ||
    requestedUrls.get(id) === url
  )
    return
  const generation = editGeneration
  requestedUrls.set(id, url)
  titleStatus[id] = 'Looking up page title…'
  try {
    const result = await getLinkTitle({ url, meta: { isAdminRequest: true } })
    // A detached or read-only editor no longer owns delayed autofill results.
    if (!active || !isEditing || generation !== editGeneration) return
    const current = decoded.items.find(item => item.id === id)
    if (!current || current.url !== url) return
    if (result && !current.label[result.locale]?.trim()) {
      update(id, result.locale, result.title)
      titleStatus[id] = 'Page title added — you can edit it.'
    } else titleStatus[id] = result ? '' : 'No title available. Enter link text below.'
  } catch {
    if (
      active &&
      isEditing &&
      generation === editGeneration &&
      decoded.items.some(item => item.id === id && item.url === url)
    )
      titleStatus[id] = 'Could not fetch the title. Enter link text below.'
  }
}
const dragId = $props.id()
const dragGroup = `feature-links-${dragId}`
const locales = ['en', 'zhHant', 'zhHans'] as const
const displayed = $derived(
  shownLocales
    ? shownLocales.filter((key): key is (typeof locales)[number] =>
        locales.some(locale => locale === key),
      )
    : locales,
)
function save(items: LinkItem[]): void {
  onChange(JSON.stringify({ version: 1, items }))
}
function update(
  id: string,
  field: 'url' | (typeof locales)[number],
  value: string,
): void {
  save(
    decoded.items.map(item =>
      item.id !== id
        ? item
        : field === 'url'
          ? { ...item, url: value }
          : { ...item, label: { ...item.label, [field]: value } },
    ),
  )
}
function move(index: number, offset: number): void {
  if (index + offset < 0 || index + offset >= decoded.items.length) return
  const items = [...decoded.items]
  const [item] = items.splice(index, 1)
  items.splice(index + offset, 0, item)
  save(items)
}
/** Reorders only links from this field, retaining IDs and all locale text. */
function dropLink(state: DragDropState, targetId: string): void {
  const ids = decoded.items.map(item => item.id)
  const index = getDropIndex(state, ids, targetId, dragGroup)
  const dragged = state.draggedItem as { id?: string } | null
  if (index === null || !dragged?.id) return
  const from = ids.indexOf(dragged.id)
  move(from, index - from)
}
/** Uses the same translation service as descriptor forms, without overwriting newer edits. */
async function translateLabel(
  id: string,
  source: Locale,
  target: Locale,
): Promise<void | boolean> {
  const sourceKey = toLocaleKey(source),
    targetKey = toLocaleKey(target)
  const item = decoded.items.find(item => item.id === id)
  const text = item?.label[sourceKey]?.trim()
  if (!active || !isEditing || !item || !text) return false
  const generation = editGeneration
  const previous = item.label[targetKey] ?? ''
  const [translated] = await translateText({
    source: sourceKey,
    target: targetKey,
    texts: [text],
  })
  const current = decoded.items.find(item => item.id === id)
  if (
    active &&
    isEditing &&
    generation === editGeneration &&
    translated &&
    current?.url === item.url &&
    current.label[sourceKey]?.trim() === text &&
    (current.label[targetKey] ?? '') === previous
  )
    update(id, targetKey, translated.slice(0, 256))
}
/** Whether there are link rows to collapse.
 * @returns True when at least one supported link exists.
 */
export function hasItems(): boolean {
  return decoded.available && decoded.items.length > 0
}
/** Whether this collection permits another link.
 * @returns True for editable supported values below the cardinality limit.
 */
export function canAdd(): boolean {
  return (
    decoded.available &&
    decoded.items.length < (cardinality === 'many' ? LINK_LIMIT : 1)
  )
}
/** Append an empty link while preserving stable IDs.
 * @returns Nothing; emits the updated collection.
 */
export function add(): void {
  if (isEditing && canAdd())
    save([...decoded.items, { id: crypto.randomUUID(), url: '', label: {} }])
}
</script>

<div
  class={[
    '@container/links flex min-w-0 flex-1 flex-col',
    String.raw`[&_.bits-form\_\_label]:hidden! [&_.bits-form\_\_field]:gap-0! [&_.bits-form\_\_field]:py-0!`,
    !fieldLabel && String.raw`[&_.bits-form\_\_control--input]:h-9!`,
    collapsed ? 'gap-0' : 'gap-2',
  ]}
>
  <!-- The same editor handles unsupported and empty collections. -->
  {#if fieldLabel && !decoded.items.length && (isEditing || !decoded.available)}
    <strong>{fieldLabel}</strong>
  {/if}
  {#if !decoded.available}
    <p role="status">
      This value requires a newer editor. The stored value is preserved.
    </p>
  {:else if !isEditing && fieldLabel}
    {#each decoded.items as item, index (item.id)}
      {@const title =
        cardinality === 'many' ? `${fieldLabel} · ${index + 1}` : fieldLabel}
      <section aria-label={title} class="min-w-0 space-y-2">
        <div class="flex min-w-0 items-center gap-2">
          <LinkIcon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
          <strong class="text-sm">{title}</strong>
        </div>
        <div class="min-w-0 space-y-2 pl-[15px]">
          {#if LinkUrl.safeParse(item.url).success}
            <a
              href={item.url}
              rel="noopener noreferrer"
              target="_blank"
              class="text-muted-foreground hover:text-primary focus-visible:outline-primary block w-full rounded-md border border-transparent px-2 py-1 font-mono text-xs leading-5 break-all focus-visible:outline-2"
              >{item.url}</a
            >
          {:else}
            <span class="font-mono text-xs break-all">{item.url || '—'}</span>
          {/if}
          {#each displayed as locale, i (locale)}
            <p class="flex min-w-0 items-baseline text-sm leading-6" data-link-value>
              {#if i}
                <span
                  data-link-locale
                  class="text-muted-foreground w-12 shrink-0 pr-2 text-center font-mono text-xs leading-[22px]"
                  >{shortLocaleLabel(locale)}</span
                >
              {/if}
              <span
                class="min-w-0 flex-1 border border-transparent px-2 py-1 break-words"
                lang={locale === 'en'
                  ? 'en'
                  : locale === 'zhHant'
                    ? 'zh-Hant'
                    : 'zh-Hans'}
                >{item.label[locale]?.trim() || '—'}</span
              >
            </p>
          {/each}
        </div>
      </section>
    {:else}
      <div class="flex min-w-0 items-center gap-2">
        <LinkIcon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
        <strong class="text-sm">{fieldLabel}</strong>
      </div>
      <span class="pl-6 text-sm leading-6">—</span>
    {/each}
  {:else}
    {#each decoded.items as item, index (item.id)}
      {@const many = cardinality === 'many'}
      {@const heading = many
        ? [fieldLabel, `Link ${index + 1}`].filter(Boolean).join(' · ')
        : fieldLabel}
      <section
        aria-label={heading || 'Link'}
        class={[
          'border-border min-w-0 border-b last:border-0',
          collapsed ? 'py-2' : 'space-y-2 pb-2 last:pb-0',
        ]}
        use:draggable={{
          container: `${dragGroup}-${item.id}`,
          containerGroup: dragGroup,
          dragData: { id: item.id },
          handle: '[data-link-drag-handle]',
          disabled: cardinality !== 'many' || !isEditing || decoded.items.length < 2,
          attributes: { draggingClass: 'opacity-40' },
        }}
        use:droppable={{
          container: `${dragGroup}-${item.id}`,
          containerGroup: dragGroup,
          disabled: cardinality !== 'many' || !isEditing,
          callbacks: { onDrop: state => dropLink(state, item.id) },
          attributes: { dragOverClass: 'ring-2' },
        }}
      >
        <div
          class={fieldLabel && !collapsed
            ? 'relative grid min-w-0 gap-2'
            : 'flex min-w-0 items-center gap-2'}
        >
          {#if many && isEditing && decoded.items.length > 1}
            <button
              type="button"
              data-link-drag-handle
              disabled={decoded.items.length < 2}
              aria-label={`Reorder link ${index + 1}`}
              data-tooltip="Drag to reorder; Alt + arrow keys to move"
              class="{fieldLabel && !collapsed
                ? 'absolute -top-1.5 right-8'
                : ''} text-muted-foreground hover:bg-primary/10 hover:text-primary flex size-8 shrink-0 cursor-grab items-center justify-center rounded active:cursor-grabbing disabled:cursor-default disabled:opacity-40"
              onkeydown={event => {
                if (event.altKey && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
                  event.preventDefault()
                  move(index, event.key === 'ArrowUp' ? -1 : 1)
                }
              }}
            >
              <GripIcon class="size-5" />
            </button>
          {/if}
          {#if collapsed}
            <span
              class="text-foreground block min-w-0 flex-1 text-base leading-6 font-medium break-words"
              data-tooltip={item.label[getLocaleKey()]?.trim() ||
                item.label.en?.trim() ||
                m.property__link_untitled()}
              >{item.label[getLocaleKey()]?.trim() ||
                item.label.en?.trim() ||
                m.property__link_untitled()}</span
            >
          {:else}
            {#if fieldLabel}
              <div class="flex min-w-0 items-center gap-2 pr-16">
                <LinkIcon
                  class="text-muted-foreground size-4 shrink-0"
                  aria-hidden="true"
                />
                <strong class="text-sm">{heading}</strong>
              </div>
              <textarea
                id={`${dragId}-${item.id}-url`}
                aria-label={`${heading} · URL`}
                inputmode="url"
                rows="1"
                required
                maxlength="2048"
                placeholder="https://"
                spellcheck="false"
                class="border-border/30 hover:border-border/60 focus-visible:border-primary/70 text-muted-foreground ml-[15px] block w-[calc(100%-15px)] rounded-md border bg-transparent px-2 py-1 font-mono text-xs leading-5 break-all focus-visible:outline-none"
                value={item.url}
                oninput={event =>
                  update(
                    item.id,
                    'url',
                    event.currentTarget.value.replace(/[\r\n]/g, ''),
                  )}
                onblur={event =>
                  void lookupTitle(item.id, event.currentTarget.value.trim())}
                onpaste={event => {
                  const pasted = event.clipboardData?.getData('text').trim() ?? ''
                  if (/^https?:\/\//i.test(pasted)) {
                    event.preventDefault()
                    update(item.id, 'url', pasted)
                    void lookupTitle(item.id, pasted)
                  }
                }}
              ></textarea>
            {:else}
              <label for={`${dragId}-${item.id}-url`} class="text-sm font-bold"
                >URL</label
              >
              <div class="min-w-0 flex-1">
                <TextInput
                  name=""
                  id={`${dragId}-${item.id}-url`}
                  label=""
                  value={item.url}
                  {isEditing}
                  placeholder="https://"
                  inputAttrs={{
                    type: 'url',
                    'aria-label': fieldLabel ? `${heading} · URL` : 'URL',
                    maxlength: 2048,
                    required: true,
                    onpaste: (event: ClipboardEvent) => {
                      const pasted = event.clipboardData?.getData('text').trim() ?? ''
                      if (/^https?:\/\//i.test(pasted)) {
                        event.preventDefault()
                        update(item.id, 'url', pasted)
                        void lookupTitle(item.id, pasted)
                      }
                    },
                    onblur: (event: FocusEvent) => {
                      void lookupTitle(
                        item.id,
                        (event.currentTarget as HTMLInputElement).value.trim(),
                      )
                    },
                  }}
                  onValueChange={text => update(item.id, 'url', text)}
                />
              </div>
            {/if}
          {/if}
          {#if isEditing}
            <button
              type="button"
              aria-label={many ? `Remove link ${index + 1}` : 'Remove link'}
              data-tooltip="Remove link"
              class="{fieldLabel && !collapsed
                ? 'absolute -top-1.5 right-0'
                : ''} text-muted-foreground hover:bg-destructive/10 hover:text-destructive flex size-8 items-center justify-center rounded"
              onclick={() => save(decoded.items.filter(link => link.id !== item.id))}
            >
              <TrashIcon class="size-5" />
            </button>
          {/if}
        </div>
        {#if !collapsed}
          {#if isEditing && titleStatus[item.id]}
            <p role="status" class="text-muted-foreground text-xs">
              {titleStatus[item.id]}
            </p>
          {/if}
          <div class="min-w-0 space-y-2">
            {#each displayed as locale, rowIndex (locale)}
              <FormSection
                {locale}
                {isEditing}
                showTranslationBar={true}
                cardClass={String.raw`relative min-w-0 [&_.bits-form\_\_i18n-translation]:top-1! [&_.bits-form\_\_i18n-translation]:right-0! [&_.bits-form\_\_i18n-translation-bar]:mt-0! [&_.bits-form\_\_i18n-translation-bar]:transform-none! ${fieldLabel ? 'pl-[15px]' : isEditing ? 'pr-32' : ''}`}
                contentClass="flex min-w-0 items-center"
                localeCodeClass="[&:not(:has(svg))]:hidden!"
                onTranslate={(source, target) =>
                  translateLabel(item.id, source, target)}
                onResetLocale={target => update(item.id, toLocaleKey(target), '')}
              >
                {#if rowIndex > 0}
                  <span
                    class="text-muted-foreground w-12 shrink-0 pr-2 text-center font-mono text-xs leading-[22px]"
                    aria-hidden="true"
                    data-link-locale
                  >
                    {shortLocaleLabel(locale)}
                  </span>
                {/if}
                <div class="min-w-0 flex-1">
                  <TextInput
                    name=""
                    id={`${dragId}-${item.id}-${locale}`}
                    label=""
                    value={item.label[locale] ?? ''}
                    {locale}
                    isTranslated={locale !== getLocaleKey()}
                    {isEditing}
                    inputAttrs={{
                      maxlength: 256,
                      'aria-label': `${fieldLabel ? `${heading} · ` : ''}Link text — ${locale === 'en' ? 'English' : locale === 'zhHant' ? '繁體中文' : '简体中文'}`,
                    }}
                    onValueChange={text => update(item.id, locale, text)}
                  />
                </div>
              </FormSection>
            {/each}
          </div>
        {/if}
      </section>
    {/each}
    {#if isEditing && !headerAction && canAdd()}
      <button
        type="button"
        class="border-primary/25 text-primary hover:bg-primary/10 inline-flex min-h-9 items-center gap-2 self-start rounded border px-3 text-sm"
        onclick={add}
      >
        <PlusIcon class="size-4" />Add link
      </button>
    {/if}
  {/if}
</div>
