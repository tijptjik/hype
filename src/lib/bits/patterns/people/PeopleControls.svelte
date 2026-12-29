<script lang="ts">
// BITS
import * as Control from '#lib/bits/patterns/resource/resourceControlBar/components/index.js'
import { ResourceSortControl } from '#lib/bits/patterns/resource/resourceSortControl/index.js'
let {
  count,
  role,
  descending,
  change,
}: {
  count: number | null
  role: string
  descending: boolean
  change: (role: string, descending: boolean) => void
} = $props()
</script>
<fieldset
  aria-label="People filters"
  class="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2 py-3"
>
  <Control.FilterSelect
    label="Role"
    placeholder="All roles"
    items={['author', 'reader', 'performer'].map(value => ({ value, label: value }))}
    value={role}
    onValueChange={value => change(value || '', descending)}
  />
  <div
    class="text-base-content/60 ml-auto flex min-w-0 items-center gap-4 overflow-x-auto pr-4 whitespace-nowrap"
  >
    <Control.SortCtrl class="shrink-0">
      <ResourceSortControl
        sortables={{ items: [{ value: 'name', label: 'Name' }] }}
        sorting={{ sortBy: 'name', sortOrder: descending ? 'desc' : 'asc' }}
        onSortingChange={value => change(role, value.sortOrder === 'desc')}
      />
    </Control.SortCtrl>
    <Control.ResultCount {count} countLoading={count === null} />
    <Control.FilterReset
      disabled={!role && !descending}
      onClick={() => change('', false)}
    />
  </div>
</fieldset>
