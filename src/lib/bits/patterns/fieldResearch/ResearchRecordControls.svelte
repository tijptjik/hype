<script lang="ts">
// BITS COMPONENTS
import Select from '#lib/bits/core/select/Select.svelte'
import ResourceBulkEditControl from '#lib/bits/patterns/resource/resourceControlBar/ResourceBulkEditControl.svelte'
import FilterReset from '#lib/bits/patterns/resource/resourceControlBar/components/ResourceControlBarFilterReset.svelte'
import ResultCount from '#lib/bits/patterns/resource/resourceControlBar/components/ResourceControlBarResultCount.svelte'
// TYPES
import type { ResourceBulkEditConfig } from '#lib/client/services/bulkEdit.types.js'

let {
  filtersVisible,
  isSuperAdmin,
  readOnly,
  search,
  setting,
  archived,
  total,
  countLoading,
  bulkConfig,
  onSearch,
  onSetting,
  onArchived,
  onReset,
}: {
  filtersVisible: boolean
  isSuperAdmin: boolean
  readOnly: boolean
  search: string
  setting?: string
  archived: boolean
  total: number
  countLoading: boolean
  bulkConfig: ResourceBulkEditConfig
  onSearch: (value: string) => void
  onSetting: (value: string) => void
  onArchived: (value: string) => void
  onReset: () => void
} = $props()

let bulkOpen = $state(false)
</script>

<fieldset
  aria-label="Record filters and bulk actions"
  class="bits-theme border-border flex min-w-0 flex-wrap items-center gap-3 border-b px-4 py-3"
>
  {#if !bulkOpen}
    <input
      type="search"
      aria-label="Search record titles"
      placeholder="Search record titles"
      maxlength="200"
      value={search}
      oninput={event => onSearch(event.currentTarget.value)}
      class="border-border bg-panel text-foreground h-9 w-48 max-w-full rounded-lg border px-3 text-sm"
    >
    {#if filtersVisible}
      <Select
        placeholder="Setting"
        value={setting ?? 'all'}
        items={[
          { value: 'all', label: 'All settings' },
          { value: 'interior', label: 'Interior' },
          { value: 'exterior', label: 'Exterior' },
          { value: 'unspecified', label: 'Unspecified setting' },
        ]}
        triggerClass="h-9 w-max text-sm"
        onValueChange={onSetting}
      />
      {#if isSuperAdmin}
        <Select
          placeholder="Status"
          triggerAttrs={{ 'aria-label': 'Record status' }}
          value={archived ? 'archived' : 'active'}
          items={[
            { value: 'active', label: 'Active records' },
            { value: 'archived', label: 'Archived records' },
          ]}
          triggerClass="h-9 w-max text-sm"
          onValueChange={onArchived}
        />
      {/if}
    {/if}
  {/if}
  {#if !readOnly}
    <div class={bulkOpen ? 'min-w-0 flex-1 overflow-x-auto' : 'ml-auto'}>
      <ResourceBulkEditControl config={bulkConfig} bind:isOpen={bulkOpen} />
    </div>
  {/if}
  {#if !bulkOpen}
    <ResultCount count={total} {countLoading} />
    {#if filtersVisible}
      <FilterReset disabled={!setting && !archived} onClick={onReset} />
    {/if}
  {/if}
</fieldset>
