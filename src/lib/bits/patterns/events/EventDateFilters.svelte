<script lang="ts">
// BITS
import DatePicker from '#lib/bits/custom/datePicker/DatePicker.svelte'
// TYPES
import type { EventFilters } from '#lib/events/indexQuery.js'

let {
  filters,
  change,
}: {
  filters: EventFilters
  change: (next: EventFilters) => void
} = $props()
</script>

<fieldset aria-label="Event dates" class="mr-3 flex min-w-0 items-center gap-2">
  {#each ['from', 'to'] as const as field}
    <DatePicker
      compact
      label={field === 'from' ? 'From' : 'To'}
      value={filters[field]}
      min={field === 'to' ? filters.from : undefined}
      max={field === 'from' ? filters.to : undefined}
      onChange={value => change({ ...filters, [field]: value || undefined })}
    />
  {/each}
</fieldset>
