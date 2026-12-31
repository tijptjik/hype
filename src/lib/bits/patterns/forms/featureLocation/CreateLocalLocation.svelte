<script lang="ts">
// SVELTE
import { onDestroy } from 'svelte'
// I18N
import { getLocaleKey, m } from '#lib/i18n.js'
// BITS
import { Button } from '#lib/bits/core/index.js'
import { SelectField } from '#lib/bits/custom/form/index.js'
// API
import {
  createLocalLocation,
  getLocalLocationCreationAccess,
} from '#lib/api/location.remote.js'
// GEOCODING
import { geocodeAddressCandidates } from '#lib/api/external/geocoding.js'
import { prepareLocalLocationAddress } from '#lib/addresses/locationDraft.js'
import {
  ADDRESS_LOCALES,
  getAddressDisplay,
  type FeatureAddress,
} from '#lib/addresses/featureAddress.js'
// DOMAIN
import { locationTaxonomy } from '#lib/locations/taxonomy.js'
import LocalLocationAddressFields from '#lib/bits/patterns/forms/localLocationAddress/LocalLocationAddressFields.svelte'
import { createLocalLocationAddress } from '#lib/addresses/localLocationAddress.js'
import { LocalLocationInputSchema } from '#lib/locations/local.js'
import { locationNamesEditSchema } from '#lib/locations/validation.js'
import BuildingPartParents from '../localLocationAddress/BuildingPartParents.svelte'
import LocationKindField from '../localLocationAddress/LocationKindField.svelte'
import BuildingUnnamedField from '../localLocationAddress/BuildingUnnamedField.svelte'
import LocationNameFields from '../localLocationAddress/LocationNameFields.svelte'
import type { LocationKind } from '#lib/locations/kinds.js'
// TYPES
import type { AddressParseResult } from '@saanseoi/address'
import type { LocationFacts } from '#lib/locations/model.js'

let {
  open = $bindable(false),
  hideTrigger = false,
  initialAddress,
  selectedAddress,
  lookupRequest,
  initialName = '',
  initialNames,
  allowedKinds,
  initialKind = 'establishment',
  onCancel,
  projectId,
  coordinates,
  disabled,
  onCreated,
}: {
  open?: boolean
  hideTrigger?: boolean
  initialAddress?: FeatureAddress
  selectedAddress?: FeatureAddress
  lookupRequest?: { query: string; revision: number }
  initialNames?: Record<string, string>
  initialName?: string
  allowedKinds?: readonly string[]
  initialKind?: LocationKind
  onCancel?: () => void
  projectId: string
  coordinates: number[]
  disabled: boolean
  onCreated: (selection: {
    locationId: string
    revisionId: string
    kind: LocationKind
    facts: LocationFacts
  }) => void
} = $props()
// Reset or navigation can dispose the originating draft during the write.
let disposed = false
onDestroy(() => {
  disposed = true
})
let allowed = $state(false)
// Offer creation only after checking the owning Organisation; writes reauthorize independently.
$effect(() => {
  const access = getLocalLocationCreationAccess({ projectId })
  let cancelled = false
  allowed = false
  void access
    .refresh()
    .then(() => access)
    .then(result => {
      if (!cancelled) allowed = result.allowed
    })
    .catch(() => {
      if (!cancelled) allowed = false
    })
  return () => {
    cancelled = true
  }
})
// The initial name belongs to this creation draft, not subsequent parent edits.
// svelte-ignore state_referenced_locally
let names = $state<Record<string, string>>(
  initialNames ?? {
    [getLocaleKey() === 'en'
      ? 'en'
      : getLocaleKey() === 'zhHant'
        ? 'zh-hant'
        : 'zh-hans']: initialName,
  },
)
// The caller supplies the intended entity type; matching state stays a separate choice.
// svelte-ignore state_referenced_locally
let kind = $state<LocationKind>(initialKind)
let buildingId = $state('')
let parentPartId = $state('')
let confirmedUnnamed = $state(false)
const hasName = $derived(Object.values(names).some(name => name.trim()))
const editedNames = $derived(locationNamesEditSchema(kind).safeParse(names))
let address = $state(createLocalLocationAddress())
let parseReview = $state.raw<AddressParseResult | undefined>()
let parseSource = $state<Record<string, string> | undefined>()
let locationState = $state<'manual' | 'unresolved'>('unresolved')
let busy = $state(false)
let failed = $state(false)
let preparing = $state(false)
let geocodeFailed = $state(false)
let geocodeEmpty = $state(false)
let geocodeChoices = $state<FeatureAddress[]>([])
let preparedRevision = -1
$effect(() => {
  if (!open || !initialAddress) return
  const revision = lookupRequest?.revision ?? 0
  if (preparedRevision === revision) return
  preparedRevision = revision
  const original = initialAddress
  const query = lookupRequest?.query ?? getAddressDisplay(original, getLocaleKey())
  address = prepareLocalLocationAddress(original)
  parseReview = undefined
  parseSource = Object.fromEntries(
    Object.entries(ADDRESS_LOCALES).map(([locale, tag]) => [
      tag,
      getAddressDisplay(original, locale as keyof typeof ADDRESS_LOCALES),
    ]),
  )
  if (selectedAddress && !lookupRequest) {
    address = prepareLocalLocationAddress(original, selectedAddress)
    return
  }
  if (!query.trim()) return
  let cancelled = false
  preparing = true
  geocodeFailed = false
  geocodeEmpty = false
  void geocodeAddressCandidates({ address: query })
    .then(results => {
      if (cancelled) return
      geocodeChoices = results.flatMap(row =>
        row.addressMeta.address ? [row.addressMeta.address] : [],
      )
      geocodeEmpty = geocodeChoices.length === 0
      // Only a unique resolved match can seed the proposal automatically.
      if (geocodeChoices.length === 1 && geocodeChoices[0].matchStatus === 'resolved') {
        address = prepareLocalLocationAddress(original, geocodeChoices[0])
        geocodeChoices = []
      }
    })
    .catch(() => {
      if (!cancelled) geocodeFailed = true
    })
    .finally(() => {
      if (!cancelled) preparing = false
    })
  return () => {
    cancelled = true
  }
})
const kinds = $derived([
  { value: 'unresolved', label: m.feature_location_unresolved_kind() },
  { value: 'manual', label: m.feature_location_manual_kind() },
])

/** Create a local baseline with explicit sharing consent before the separate link action.
 * @param sharingPreference Permission for future reconciliation, never immediate publication.
 * @returns Nothing; emits the created revision for explicit association.
 */
async function create(sharingPreference: 'private' | 'allow-sharing'): Promise<void> {
  if (!allowed || busy || disabled || !editedNames.success) return
  busy = true
  failed = false
  try {
    const input = LocalLocationInputSchema.parse({
      state: locationState,
      ...locationTaxonomy(kind),
      sharingPreference,
      ...(kind === 'building_part'
        ? { buildingId, parentPartId: parentPartId || undefined }
        : {}),
      parseSource: parseReview ? undefined : parseSource,
      parseReview,
      facts: {
        names: editedNames.data,
        ...(kind === 'building' && confirmedUnnamed && !hasName
          ? { confirmedUnnamed: true }
          : {}),
        phoneNumber: [],
        brands: [],
        location: {
          geometry: { type: 'Point', coordinates },
          address: {
            status: 'unresolved',
            address2dId: null,
            address3dId: null,
            address3dUnitId: null,
            snapshotId: null,
            rawSource: {},
            fallbackDisplay: {},
            authored:
              kind === 'building' ? { ...address, unit: null, unitI18n: {} } : address,
          },
        },
      },
    })
    const identity = await createLocalLocation({ projectId, ...input })
    if (disposed) return
    onCreated({ ...identity, kind: input.kind, facts: input.facts })
    open = false
    names = {}
    confirmedUnnamed = false
    address = createLocalLocationAddress()
    parseReview = undefined
    parseSource = undefined
  } catch {
    failed = true
  } finally {
    busy = false
  }
}
</script>

{#if allowed}
  <div
    class={hideTrigger
      ? 'min-w-0 space-y-5'
      : 'border-border space-y-4 rounded-xl border p-4'}
    data-create-location-form
  >
    {#if !hideTrigger}
      <Button
        type="button"
        text={m.feature_location_create_local()}
        onClick={() => (open = !open)}
        disabled={busy || disabled || preparing}
      />
    {/if}
    {#if open}
      <div class="flex items-center justify-between gap-3">
        <h2 class="text-base font-semibold">{m.feature_location_create()}</h2>
        {#if onCancel}
          <Button
            text={m.feature_location_change_cancel()}
            size="sm"
            style="ghost"
            disabled={busy}
            onClick={onCancel}
          />
        {/if}
      </div>
      {#if preparing}
        <div
          role="status"
          aria-label={m.feature_location_geocoding()}
          class="bg-foreground/10 h-5 w-48 animate-pulse rounded"
        ></div>
      {/if}
      {#if geocodeFailed}
        <p role="alert" class="text-error text-sm">{m.feature_address_failed()}</p>
      {/if}
      {#if geocodeEmpty}
        <p role="status" class="text-muted-foreground text-sm">
          {m.feature_address_no_match()}
        </p>
      {/if}
      {#if geocodeChoices.length}
        <p class="text-muted-foreground text-sm">{m.feature_address_choose_result()}</p>
        {#each geocodeChoices as choice}
          <button
            type="button"
            class="border-border hover:bg-primary/5 w-full rounded-lg border p-3 text-left text-sm"
            onclick={() => {
              if (initialAddress)
                address = prepareLocalLocationAddress(initialAddress, choice)
              geocodeChoices = []
            }}
          >
            {getAddressDisplay(choice, getLocaleKey())}
          </button>
        {/each}
      {/if}
      <p class="text-muted-foreground text-sm">{m.feature_location_create_help()}</p>
      <SelectField
        id="local-location-kind"
        label={m.location_record_matching_state()}
        value={locationState}
        items={kinds}
        disabled={busy || disabled || preparing}
        onValueChange={value => {
          if (value === 'manual' || value === 'unresolved') locationState = value
        }}
      />
      <LocationKindField
        {allowedKinds}
        exactKinds
        allowPartCreation
        value={kind}
        disabled={busy || disabled || preparing}
        onChange={next => {
          if (next !== kind) confirmedUnnamed = false
          kind = next
        }}
      />
      {#if kind === 'building_part'}
        <BuildingPartParents
          {projectId}
          address={selectedAddress ?? initialAddress}
          bind:buildingId
          bind:parentPartId
          disabled={busy || disabled}
        />
      {/if}
      <LocationNameFields
        {names}
        required={kind !== 'building'}
        disabled={busy || disabled || preparing}
        onChange={next => {
          names = next
          if (Object.values(next).some(name => name.trim())) confirmedUnnamed = false
        }}
      />
      {#if kind === 'building'}
        <BuildingUnnamedField
          checked={confirmedUnnamed}
          {hasName}
          disabled={busy || disabled || preparing}
          onChange={checked => (confirmedUnnamed = checked)}
        />
      {/if}
      <LocalLocationAddressFields
        locationKind={kind}
        bind:value={address}
        disabled={busy || disabled || preparing}
        show3dAddressOptions={kind !== 'building'}
        onParsed={proposal => {
          parseReview = proposal
        }}
      />
      <p class="text-muted-foreground text-sm">
        {m.feature_location_local_coordinates()} {coordinates.join(', ')}
      </p>
      <p class="text-muted-foreground text-sm">{m.feature_location_sharing_help()}</p>
      <div class="flex flex-wrap gap-3 pb-4">
        <Button
          type="button"
          text={m.feature_location_create_share()}
          onClick={() => create('allow-sharing')}
          disabled={busy ||
            disabled ||
            preparing ||
            !editedNames.success ||
            (kind === 'building_part' && !buildingId)}
        />
        <Button
          type="button"
          style="outline"
          text={m.feature_location_create_private()}
          onClick={() => create('private')}
          disabled={busy ||
            disabled ||
            preparing ||
            !editedNames.success ||
            (kind === 'building_part' && !buildingId)}
        />
      </div>
      {#if failed}
        <p role="alert" class="text-destructive text-sm">
          {m.feature_location_failed()}
        </p>
      {/if}
    {/if}
  </div>
{/if}
