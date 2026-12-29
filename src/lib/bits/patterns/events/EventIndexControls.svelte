<script lang="ts">
// BITS
import * as Control from '#lib/bits/patterns/resource/resourceControlBar/components/index.js'
import { ResourceSortControl } from '#lib/bits/patterns/resource/resourceSortControl/index.js'
// DOMAIN
import {
  eventLabels,
  purposeLabels,
  eventFilters,
  type EventFilters,
} from '#lib/events/indexQuery.js'

let {
  filters,
  count,
  change,
}: {
  filters: EventFilters
  count: number | null
  change: (next: EventFilters) => void
} = $props()
const types = Object.entries(eventLabels).map(([value, label]) => ({ value, label }))
const statuses = eventFilters.shape.status
  .unwrap()
  .options.map(value => ({ value, label: value[0].toUpperCase() + value.slice(1) }))
const canReset = $derived(
  !!(
    filters.type ||
    filters.purpose ||
    filters.status ||
    filters.from ||
    filters.to ||
    filters.q ||
    filters.descending ||
    filters.scheduled != null ||
    filters.limited != null
  ),
)
</script>

<fieldset
  aria-label="Event filters"
  class="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2 py-3"
>
  <Control.FilterSelect
    label="Type"
    placeholder="All types"
    items={types}
    value={filters.type}
    onValueChange={value =>
      change({
        ...filters,
        type: eventFilters.shape.type.parse(value || undefined),
      })}
  />
  <Control.FilterSelect
    label="Purpose"
    placeholder="All purposes"
    items={Object.entries(purposeLabels).map(([value, label]) => ({ value, label }))}
    value={filters.purpose}
    onValueChange={value =>
      change({
        ...filters,
        purpose: eventFilters.shape.purpose.parse(value || undefined),
      })}
  />
  <Control.FilterSelect
    label="Status"
    placeholder="All statuses"
    items={statuses}
    value={filters.status}
    onValueChange={value =>
      change({
        ...filters,
        status: eventFilters.shape.status.parse(value || undefined),
      })}
  />
  <Control.TriStateToggle
    label="Scheduled"
    falseLabel="No"
    trueLabel="Yes"
    currentValue={filters.scheduled ?? null}
    onCheckedChange={value => change({ ...filters, scheduled: value ?? undefined })}
  />
  <Control.TriStateToggle
    label="Capacity limit"
    falseLabel="No"
    trueLabel="Yes"
    currentValue={filters.limited ?? null}
    onCheckedChange={value => change({ ...filters, limited: value ?? undefined })}
  />
  <Control.FilterReset disabled={!canReset} onClick={() => change({})} />
  <Control.ResultCount {count} countLoading={count === null} />
  <ResourceSortControl
    sortables={{ items: [{ value: 'start', label: 'Start time' }] }}
    sorting={{ sortBy: 'start', sortOrder: filters.descending ? 'desc' : 'asc' }}
    onSortingChange={value =>
      change({ ...filters, descending: value.sortOrder === 'desc' })}
  />
</fieldset>
