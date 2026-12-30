<script lang="ts">
// I18N
import { getLocaleKey, m } from '#lib/i18n.js'
// BITS
import SearchSelect from '#lib/bits/core/searchSelect/SearchSelect.svelte'
// API
import { getLocation, getLocations } from '#lib/api/locationDirectory.remote.js'
// DOMAIN
import {
  emptyFeatureAddress,
  getAddressDisplay,
} from '#lib/addresses/featureAddress.js'
import { locationName } from '#lib/locations/searchPresentation.js'
// TYPES
import type { LocationFacts } from '#lib/locations/model.js'

let {
  locationId,
  organisationId,
  value,
  disabled,
  onChange,
}: {
  locationId: string
  organisationId?: string
  value?: string | null
  disabled: boolean
  onChange: (id: string) => void
} = $props()
type Option = { value: string; label: string; description?: string; keywords?: string }
let query = $state('')
let results = $state.raw<Option[]>([])
let selection = $state.raw<Option>()
let failed = $state(false)
const items = $derived(
  selection && selection.value === value
    ? [selection, ...results.filter(item => item.value !== value)]
    : results,
)

/** Present the selected name separately from the address used to disambiguate matches.
 * @param id Stable directory key.
 * @param facts Authorized directory facts.
 * @returns Localized combobox option.
 */
function option(id: string, facts?: LocationFacts | null): Option {
  if (!facts) return { value: id, label: m.location_unavailable() }
  const locale = getLocaleKey()
  const name = locationName(facts, locale)
  const source = facts.location.address
  const address = getAddressDisplay(
    {
      ...emptyFeatureAddress(),
      source,
      matchStatus: source.status,
      coordinates: facts.location.geometry.coordinates,
    },
    locale,
  )
  return {
    value: id,
    label: name || address || m.location_unavailable(),
    description: name && address !== name ? address : undefined,
    keywords: Object.values(facts.names).join(' '),
  }
}
$effect(() => {
  const id = value
  if (!id || selection?.value === id) return
  let cancelled = false
  void getLocation({ id, organisationId })
    .then(record => {
      if (!cancelled) selection = option(id, record?.facts)
    })
    .catch(() => {
      if (!cancelled) selection = option(id)
    })
  return () => {
    cancelled = true
  }
})
$effect(() => {
  const q = query.trim().slice(0, 200)
  const owner = organisationId
  const self = locationId
  results = []
  failed = false
  if (!q) return
  let cancelled = false
  // Private records are eligible only for manual locations in their owning organisation.
  const timer = setTimeout(() => {
    void Promise.all(
      [undefined, ...(owner ? [owner] : [])].map(scope =>
        getLocations({ q, organisationId: scope, includeCount: false }),
      ),
    )
      .then(pages => {
        if (cancelled) return
        const options = new Map<string, Option>()
        for (const page of pages)
          for (const row of page.data) {
            if (
              row.id === self ||
              !row.facts ||
              row.state === 'redirect' ||
              (row.state === 'manual' && (!owner || row.ownerOrganisationId !== owner))
            )
              continue
            options.set(row.id, option(row.id, row.facts))
          }
        results = [...options.values()]
      })
      .catch(() => {
        if (!cancelled) failed = true
      })
  }, 180)
  return () => {
    cancelled = true
    clearTimeout(timer)
  }
})
</script>
<div class="grid min-w-0 gap-2 text-sm">
  <span class="font-medium">{m.location_lifecycle_successor()}</span>
  <SearchSelect
    label={m.location_lifecycle_successor()}
    {items}
    value={value ?? ''}
    {disabled}
    clearOnOpen
    onSearch={text => (query = text)}
    onSelect={id => {
      const match = items.find(item => item.value === id)
      if (!match || id === locationId) return
      selection = match
      onChange(id)
    }}
  />
  {#if failed}
    <p role="alert">{m.feature_location_search_partial()}</p>
  {/if}
</div>
