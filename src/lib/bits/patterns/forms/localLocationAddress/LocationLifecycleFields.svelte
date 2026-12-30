<script lang="ts">
// LOCATION EVIDENCE
import ProviderOriginalDot from '#lib/bits/patterns/forms/localLocationAddress/ProviderOriginalDot.svelte'

// I18N
import { m } from '#lib/i18n.js'
// BITS COMPONENTS
import LocationSuccessorPicker from './LocationSuccessorPicker.svelte'
import { Select } from '#lib/bits/core/index.js'
import RelationshipHelp from '../locationRelationships/RelationshipHelp.svelte'
import LocationValueAction from '../featureLocation/LocationValueAction.svelte'
// DOMAIN
import {
  BUILDING_STATUSES,
  OPERATING_STATUSES,
  lifecycleStatus,
} from '#lib/locations/lifecycle.js'
import { lifecycleLabel } from '#lib/locations/lifecycle.i18n.js'
// TYPES
import type {
  LocationLifecycleSummary,
  OperatingStatus,
  BuildingStatus,
} from '#lib/locations/lifecycle.js'
import type { LocationKind } from '#lib/locations/kinds.js'
let {
  locationId,
  organisationId,
  value,
  successorLocationId,
  kind,
  isEditing = false,
  disabled = false,
  onChange,
  onSuccessorChange,
  provider,
  original,
  cleared = false,
  onStatusAction,
  showStatus = true,
  showSuccessor = true,
  successorCleared = false,
  onSuccessorAction,
}: {
  showStatus?: boolean
  showSuccessor?: boolean
  successorCleared?: boolean
  onSuccessorAction?: (action: 'reset' | 'clear' | 'remove') => void
  locationId: string
  organisationId?: string
  provider?: LocationLifecycleSummary
  original?: LocationLifecycleSummary & { successorLocationId?: string | null }
  cleared?: boolean
  onStatusAction?: (action: 'clear' | 'reset' | 'remove') => void
  value?: LocationLifecycleSummary
  successorLocationId?: string | null
  kind: LocationKind
  isEditing?: boolean
  disabled?: boolean
  onChange?: (value: LocationLifecycleSummary) => void
  onSuccessorChange?: (value: string | null) => void
} = $props()
const uid = $props.id()
const supported = $derived(kind === 'building' || kind === 'establishment')
const explanations = $derived({
  unknown: m.location_status_unknown_help(),
  open: m.location_status_open_help(),
  temporarily_closed: m.location_status_temporary_help(),
  permanently_closed: m.location_status_permanent_help(),
  standing: m.location_status_standing_help(),
  demolished: m.location_status_demolished_help(),
})
const items = $derived(
  (
    [
      'unknown',
      ...(kind === 'building' ? BUILDING_STATUSES : OPERATING_STATUSES),
    ] as const
  ).map(value => ({
    value,
    label: lifecycleLabel(value),
  })),
)
/** Stage status without deriving the Feature's existence or visitability from its Location.
 * @param status Selected status, including an explicit unknown choice. @returns Nothing.
 */
function update(status: string): void {
  onChange?.(
    kind === 'building'
      ? {
          operatingStatus: null,
          buildingStatus: status === 'unknown' ? null : (status as BuildingStatus),
        }
      : {
          operatingStatus: status === 'unknown' ? null : (status as OperatingStatus),
          buildingStatus: null,
        },
  )
}
</script>

{#if supported}
  <section
    class="border-border space-y-4 border-b pb-6"
    aria-label={m.location_lifecycle_status()}
  >
    {#if isEditing}
      <fieldset
        {disabled}
        class="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] items-start gap-x-8 gap-y-3"
      >
        {#if showStatus}
          <div class="group/value min-w-0 space-y-1">
            <div class="flex items-center gap-1 text-sm font-medium">
              <label for={`${uid}-status`}>{m.location_lifecycle_status()}</label>
              <RelationshipHelp
                label={m.location_lifecycle_status()}
                accessibleName={m.location_status_help()}
              >
                {#each items as item (item.value)}
                  <p><strong>{item.label}</strong> {explanations[item.value]}</p>
                {/each}
              </RelationshipHelp>
            </div>
            <div class="flex min-w-0 items-center gap-2">
              <div class="min-w-0 flex-1">
                <Select
                  triggerClass="bg-transparent! hover:bg-transparent! shadow-none!"
                  triggerAttrs={{
                    id: `${uid}-status`,
                    'aria-label': m.location_lifecycle_status(),
                  }}
                  placeholder={m.location_lifecycle_status()}
                  value={lifecycleStatus(value)}
                  {items}
                  onValueChange={update}
                />
              </div>
              {#if provider &&
                lifecycleStatus(provider) !== 'unknown' &&
                lifecycleStatus(value) !== 'unknown'}
                <ProviderOriginalDot
                  field="status"
                  original={lifecycleLabel(lifecycleStatus(provider))}
                  value={lifecycleLabel(lifecycleStatus(value))}
                />
              {/if}
              {#if onStatusAction}
                <LocationValueAction
                  compact
                  label={m.location_lifecycle_status()}
                  populated={lifecycleStatus(value) !== 'unknown'}
                  changed={lifecycleStatus(original) !== 'unknown' &&
                    lifecycleStatus(original) !== lifecycleStatus(value)}
                  {cleared}
                  onAction={onStatusAction}
                />
              {/if}
            </div>
          </div>
          <p
            class="text-muted-foreground order-last col-span-full text-xs leading-relaxed"
          >
            {m.location_lifecycle_help()}
          </p>
        {/if}
        {#if showSuccessor}
          <div class="group/value flex min-w-0 items-center gap-2">
            <div class="min-w-0 flex-1">
              <LocationSuccessorPicker
                {locationId}
                {organisationId}
                value={successorLocationId}
                {disabled}
                onChange={id => onSuccessorChange?.(id)}
              />
            </div>
            {#if onSuccessorAction}
              <LocationValueAction
                compact
                label={m.location_lifecycle_successor()}
                populated={Boolean(successorLocationId)}
                changed={Boolean(
                  original?.successorLocationId &&
                    original.successorLocationId !== successorLocationId,
                )}
                cleared={successorCleared}
                onAction={onSuccessorAction}
              />
            {/if}
          </div>
        {/if}
      </fieldset>
    {:else}
      <p class="font-medium">{lifecycleLabel(lifecycleStatus(value))}</p>
      {#if successorLocationId}
        <a
          class="text-primary underline"
          href={`/admin/locations/${encodeURIComponent(successorLocationId)}`}
          >{m.location_successor_id()}: {successorLocationId}</a
        >
      {/if}
    {/if}
  </section>
{/if}
