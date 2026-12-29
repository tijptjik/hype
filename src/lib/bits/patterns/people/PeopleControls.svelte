<script lang="ts">
// BITS
import * as Control from '#lib/bits/patterns/resource/resourceControlBar/components/index.js'
import { ResourceSortControl } from '#lib/bits/patterns/resource/resourceSortControl/index.js'
// ICONS
import FilterIcon from 'virtual:icons/proicons/filter'
let {
  count,
  role,
  descending,
  change,
}: {
  count: number
  role: string
  descending: boolean
  change: (role: string, descending: boolean) => void
} = $props()
</script>
<Control.Root
  filterLabel="Filter by"
  filterIcon={FilterIcon}
  hasActiveSection
  {count}
  countLoading={false}
  resetDisabled={!role && !descending}
  onReset={() => change('', false)}
>
  {#snippet filterMenuContent({ closeMenu })}
    <button type="button" onclick={closeMenu}>Role</button>
  {/snippet}
  {#snippet filterActiveContent()}
    <Control.FilterSelect
      label="Role"
      placeholder="All roles"
      items={['author', 'reader', 'performer'].map(value => ({ value, label: value }))}
      value={role}
      onValueChange={value => change(value || '', descending)}
    />
  {/snippet}
  {#snippet sortContent({ isSortOpen, handleSortOpenChange })}
    <ResourceSortControl
      sortables={{ items: [{ value: 'name', label: 'Name' }] }}
      sorting={{ sortBy: 'name', sortOrder: descending ? 'desc' : 'asc' }}
      onSortingChange={value => change(role, value.sortOrder === 'desc')}
      isOpen={isSortOpen}
      onOpenChange={handleSortOpenChange}
    />
  {/snippet}
</Control.Root>
