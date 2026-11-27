<script lang="ts">
// I18N
import { t } from './i18n'
// COMPONENTS
import Choice from './Choice.svelte'
import { optionLabel } from './optionLabel'
import RecordField from './RecordField.svelte'
// DOMAIN
import type { RecordFilters } from './recordFilters'
// TYPES
import type { RecorderEditor } from '../../../../src/lib/fieldResearch/recorderEditor'
let {
  filters = $bindable(),
  details,
  loading,
  failure,
  onretry,
}: {
  filters: RecordFilters
  details: RecorderEditor[]
  loading: boolean
  failure: string
  onretry: () => void
} = $props()
const excludedFieldKeys = new Set(['characters', 'calligrapher'])
let fields = $derived(
  [...new Map(details.flatMap(d => d.fields).map(f => [f.id, f])).values()].filter(
    field => !excludedFieldKeys.has(field.key.trim().toLowerCase()),
  ),
)
let types = $derived([
  ...new Map(details.flatMap(d => d.types).map(f => [f.id, f])).values(),
])
const statuses = [
  { key: 'isVisitable', label: 'visitable', yes: 'visitable', no: 'not_visitable' },
  { key: 'isIntangible', label: 'tangibility', yes: 'intangible', no: 'tangible' },
  { key: 'isDraft', label: 'draft', yes: 'draft', no: 'not_draft' },
  {
    key: 'isPendingReview',
    label: 'queue_for_review',
    yes: 'queue_for_review',
    no: 'not_queued',
  },
] as const
function togglePresence(key: 'images' | 'title' | 'description', value: string): void {
  const next = value === 'true'
  filters[key] = filters[key] === next ? null : next
}
</script>
<div class="grid gap-5">
  <Choice
    label={t('photos')}
    value={filters.images === null ? '' : String(filters.images)}
    options={[
      { value: 'true', label: t('with_images') },
      { value: 'false', label: t('without_images') },
    ]}
    onchange={value => togglePresence('images', value)}
  />
  <section class="border-line grid gap-4 border-t pt-4">
    <h3 class="font-semibold">{t('status')}</h3>
    <Choice
      label={t('archived')}
      value={filters.archived ? 'archived' : ''}
      options={[{ value: 'archived', label: t('archived') }]}
      onchange={() => (filters.archived = !filters.archived)}
    />
    {#if types.length}
      <Choice
        label={t('feature_type')}
        value={filters.types}
        options={types.map(type => ({ value: type.id, label: type.label }))}
        onchange={value =>
          (filters.types = filters.types.includes(value)
            ? filters.types.filter(v => v !== value)
            : [...filters.types, value])}
      />
    {/if}
    {#each statuses as status}
      <Choice
        label={t(status.label)}
        value={filters.status[status.key] === undefined
          ? ''
          : String(filters.status[status.key])}
        options={[
          { value: 'true', label: t(status.yes) },
          { value: 'false', label: t(status.no) },
        ]}
        onchange={value => {
          const next = value === 'true'
          if (filters.status[status.key] === next) delete filters.status[status.key]
          else filters.status[status.key] = next
        }}
      />
    {/each}
  </section>
  {#if failure}
    <p role="alert">{failure}</p>
    <button type="button" class="min-h-11" onclick={onretry}>{t('retry')}</button>
  {/if}
  {#if loading && !fields.length}
    <section
      role="status"
      aria-label={t('loading_filters')}
      class="border-line grid gap-4 border-t pt-4"
    >
      <h3 class="font-semibold">{t('fields')}</h3>
      {#each [1, 2] as row (row)}
        <div aria-hidden="true" class="grid animate-pulse gap-2">
          <span class="bg-surface h-4 w-24 rounded"></span>
          <span class="bg-surface h-11 rounded-lg"></span>
        </div>
      {/each}
    </section>
  {:else if fields.length}
    <section class="border-line grid gap-4 border-t pt-4">
      <h3 class="font-semibold">{t('fields')}</h3>
      {#each fields as field (field.id)}
        {#if field.values?.length}
          <Choice
            label={field.i18n?.en?.label || field.key}
            value={Array.isArray(filters.fields[field.id])
              ? (filters.fields[field.id] as string[])
              : []}
            options={field.values.map(option => ({
              value: option.id,
              label: optionLabel(option),
              icon: option.icon,
            }))}
            onchange={value => {
              const selected = (filters.fields[field.id] as string[]) ?? []
              filters.fields[field.id] = selected.includes(value)
                ? selected.filter(v => v !== value)
                : [...selected, value]
            }}
          />
        {:else if field.dataType === 'boolean'}
          <Choice
            label={field.i18n?.en?.label || field.key}
            value={filters.fields[field.id] == null
              ? ''
              : String(filters.fields[field.id])}
            options={[
              { value: 'true', label: t('yes') },
              { value: 'false', label: t('no') },
            ]}
            onchange={value => {
              const next = value === 'true'
              filters.fields[field.id] = filters.fields[field.id] === next ? null : next
            }}
          />
        {:else}
          <RecordField
            {field}
            value={filters.fields[field.id] ?? null}
            onchange={value => (filters.fields[field.id] = value)}
          />
        {/if}
      {/each}
    </section>
  {/if}
  <section class="border-line grid gap-4 border-t pt-4">
    <h3 class="font-semibold">{t('details')}</h3>
    <Choice
      label={t('record_title')}
      value={filters.title === null ? '' : String(filters.title)}
      options={[
        { value: 'true', label: t('with_title') },
        { value: 'false', label: t('without_title') },
      ]}
      onchange={value => togglePresence('title', value)}
    />
    <Choice
      label={t('description')}
      value={filters.description === null ? '' : String(filters.description)}
      options={[
        { value: 'true', label: t('with_description') },
        { value: 'false', label: t('without_description') },
      ]}
      onchange={value => togglePresence('description', value)}
    />
  </section>
</div>
