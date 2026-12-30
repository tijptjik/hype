<script lang="ts">
// COMPONENTS
import RelationshipHelp from './RelationshipHelp.svelte'
// ICONS
import MembershipIcon from 'virtual:icons/lucide/building-2'
import OperatingIcon from 'virtual:icons/lucide/calendar-days'
import AddressIcon from 'virtual:icons/lucide/map-pin'

// THIRD-PARTY
import { draggable, droppable, dndState, type DragDropState } from '@thisux/sveltednd'
// SERVICES
import { getDropIndex } from '#lib/client/services/dragDrop.js'
// ADDRESS
import { compareStreetNumbers } from '#lib/addresses/streetNumber.js'
// COMPONENTS
import { ResourceCard } from '#lib/bits/patterns/cards/resourceCard/index.js'
// I18N
import * as m from '#lib/paraglide/messages.js'
// BITS
import { Button } from '#lib/bits/core/button/index.js'
// API
import {
  getRelationshipPage,
  reorderAddresses,
} from '#lib/api/locationRelationships.remote.js'
import {
  setBuildingOutlineRole,
  getBuildingCompositionRole,
} from '#lib/api/buildingEvidence.remote.js'
import { outlineRoles, type OutlineRole } from '#lib/locations/physicalBuilding.js'
// ICONS
import HistoryIcon from 'virtual:icons/lucide/history'
// TYPES
import type { Snippet } from 'svelte'
import type { RelationshipTable } from '#lib/db/services/locationRelationships.js'
let {
  locationId,
  organisationId,
  table,
  canEdit,
  saving,
  onSave,
  onAddressChanged,
  actions,
  showOperatingHosts = false,
  editor,
}: {
  showOperatingHosts?: boolean
  onAddressChanged?: () => Promise<void>
  actions?: Snippet
  editor?: Snippet
  locationId: string
  organisationId: string | null
  table: RelationshipTable
  canEdit: boolean
  saving: boolean
  onSave: (row: Record<string, unknown>, suppress?: boolean) => Promise<void>
} = $props()
const instanceId = $props.id()
const container = `location-addresses-${instanceId}`
let history = $state(false)
let afterId = $state<string | undefined>()
let pages = $state<Record<string, unknown>[]>([])
let order = $state<string[]>([])
let busy = $state(false)
let failure = $state('')
const request = $derived(
  getRelationshipPage({ locationId, organisationId, table, history, afterId }),
)
// Establishments occupy hosts; their hosts own the physical membership records.
const hostRequest = $derived(
  table === 'locationMembership' && showOperatingHosts
    ? getRelationshipPage({
        locationId,
        organisationId,
        table: 'locationOccupancy',
        history: false,
      })
    : null,
)
const rows = $derived([...pages, ...(request.current?.rows ?? [])])
const currentAddresses = $derived(
  rows.filter(r => r.addressState === 'current' && r.assertionState === 'asserted'),
)
const canOrder = $derived(
  table === 'locationAddress' &&
    canEdit &&
    !history &&
    request.ready &&
    !request.current?.nextCursor &&
    currentAddresses.length > 0 &&
    currentAddresses.length <= 100,
)
// Current addresses are rendered once, as draggable resource rows while ordering is available.
const displayRows = $derived(
  (canOrder ? rows.filter(row => !currentAddresses.includes(row)) : rows).filter(
    row =>
      history || table !== 'locationMembership' || row.assertionState !== 'suppressed',
  ),
)
const ordered = $derived(
  order.length
    ? order
    : [...currentAddresses]
        .sort(
          (a, b) =>
            Number(a.priority ?? Infinity) - Number(b.priority ?? Infinity) ||
            String(a.id).localeCompare(String(b.id)),
        )
        .map(r => String(r.id)),
)
/** Save a reviewed outline role and reload the effective membership and picker.
 * @param revisionId Exact membership shown. @param value Selected architectural role or empty.
 */
async function changeOutlineRole(revisionId: string, value: string): Promise<void> {
  if (!organisationId) return
  busy = true
  failure = ''
  try {
    await setBuildingOutlineRole({
      locationId,
      organisationId,
      revisionId,
      role: value ? (value as OutlineRole) : null,
    })
    afterId = undefined
    pages = []
    await Promise.all([
      request.refresh(),
      getBuildingCompositionRole({ locationId, organisationId }).refresh(),
    ])
  } catch (e) {
    failure = e instanceof Error ? e.message : 'Could not save the outline role.'
  } finally {
    busy = false
  }
}
/** Reset traversal when switching between resolved assertions and immutable versions. */
function toggleHistory(): void {
  history = !history
  afterId = undefined
  pages = []
  order = []
}
/** Advance only after retaining the settled page. */
function more(): void {
  if (request.current?.nextCursor) {
    pages = rows
    afterId = request.current.nextCursor
  }
}
/** Reorder addresses using the same insertion-edge handling as Project layer rows.
 * @param state Current Svelte DND state.
 * @param targetId Address receiving the drop.
 * @returns Nothing; priorities are persisted together by Save address order.
 */
function handleDrop(state: DragDropState, targetId: string): void {
  if (busy || saving) return
  const destination = getDropIndex(state, ordered, targetId, container)
  if (destination === null) return
  const dragged = state.draggedItem
  if (
    !dragged ||
    typeof dragged !== 'object' ||
    !('id' in dragged) ||
    typeof dragged.id !== 'string'
  )
    return
  const next = [...ordered]
  const [item] = next.splice(next.indexOf(dragged.id), 1)
  next.splice(destination, 0, item)
  order = next
}
/** Sort the draft list, keeping the editor's current order for equal street numbers.
 * @returns Nothing. Save address order persists the draft.
 */
function sortByStreetNumber(): void {
  const numbers = new Map(
    currentAddresses.map(row => [String(row.id), String(row.streetNumber ?? '')]),
  )
  order = [...ordered].sort((a, b) =>
    compareStreetNumbers(numbers.get(a) ?? '', numbers.get(b) ?? ''),
  )
}
/** Save exact immutable heads and reject stale or incomplete address lists. */
async function saveOrder(clear = false): Promise<void> {
  busy = true
  failure = ''
  try {
    const result = await reorderAddresses({
      locationId,
      organisationId,
      expectedIds: currentAddresses.map(r => String(r.id)),
      orderedIds: clear ? [] : ordered,
      operationId: crypto.randomUUID(),
    })
    if (result.status === 'conflict') failure = m.relationship_conflict()
    else {
      pages = []
      afterId = undefined
      order = []
      await request.refresh()
      await onAddressChanged?.()
    }
  } catch (error) {
    failure = error instanceof Error ? error.message : m.relationship_conflict()
  } finally {
    busy = false
  }
}
const heading = $derived(
  table === 'locationMembership'
    ? 'Physical membership'
    : table === 'locationOccupancy'
      ? 'Operating periods'
      : 'Address choices',
)
const SectionIcon = $derived(
  table === 'locationMembership'
    ? MembershipIcon
    : table === 'locationOccupancy'
      ? OperatingIcon
      : AddressIcon,
)
</script>
<section class="min-w-0 space-y-1 py-3" aria-label={heading}>
  <div class="flex flex-wrap items-center justify-between gap-x-2">
    <div class="flex min-w-0 items-center gap-1">
      <h4 class="flex min-w-0 items-center gap-2 text-sm font-semibold">
        <SectionIcon
          class="text-muted-foreground size-4 shrink-0"
          aria-hidden="true"
        />{heading}
      </h4>
      <RelationshipHelp label={heading}
        >{#if table === 'locationMembership'}
          <p>Physical membership connects a complex to its parts.</p>
          {#if hostRequest}
            <p>
              For establishments, check the host building or complex for physical
              membership.
            </p>
          {/if}
        {:else if table === 'locationOccupancy'}
          <p>
            Where an establishment operates. Current, former and unconfirmed periods are
            kept separately.
          </p>
          {#if canEdit}
            <p>{m.location_operating_help()}</p>
          {/if}
        {:else}
          <p>Addresses belong to a place but do not define its identity.</p>
          {#if canEdit}
            <p>
              Drag addresses or sort by street number, with ranges first. Save the order
              to give the first address highest priority.
            </p>
          {/if}
        {/if}</RelationshipHelp
      >
    </div>
    <div class="ml-auto flex max-w-full flex-wrap items-center justify-end gap-1">
      {@render actions?.()}
      <Button
        size="sm"
        style={history ? 'soft' : 'ghost'}
        modifier="square"
        iconComponent={HistoryIcon}
        hideLabel
        hideLabelInstantly
        attrs={{
          'aria-pressed': history,
          'data-tooltip': history
            ? 'Show latest relationships'
            : 'Show version history',
        }}
        type="button"
        text={history ? m.relationship_current() : m.relationship_history()}
        onClick={toggleHistory}
      />
    </div>
  </div>
  {#if history}
    <p class="text-primary text-xs font-medium">Version history</p>
  {/if}
  {@render editor?.()}
  {#if !request.ready}
    <div
      class="bg-muted ml-6 h-5 w-40 animate-pulse rounded-md"
      role="status"
      aria-label={m.relationship_loading()}
    ></div>
  {/if}
  {#each displayRows as row (String(row.id))}
    <div
      class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 py-1.5 pl-6 text-sm"
    >
      {#if table !== 'locationAddress'}
        <span class="text-muted-foreground text-xs"
          >{table === 'locationMembership'
            ? row.parentLocationId === locationId
              ? 'Contains'
              : 'Part of'
            : row.isOperator
              ? row.containerLocationId
                ? 'Operates in'
                : 'Address'
              : 'Operator'}</span
        >
      {/if}
      {#each table === 'locationMembership'
        ? [row.parentLocationId === locationId ? 'childLocationId' : 'parentLocationId']
        : table === 'locationOccupancy'
          ? [row.isOperator ? 'containerLocationId' : 'establishmentLocationId']
          : ['locationId'] as endpoint}
        {#if row[endpoint]}
          <a
            class="min-w-0 font-medium break-words whitespace-normal hover:underline"
            href={`/admin/locations/${row[endpoint]}${organisationId ? `?organisation=${encodeURIComponent(organisationId)}` : ''}`}
            >{String(row[endpoint + 'Label'] ?? row[endpoint])}</a
          >
        {/if}
      {/each}
      {#if table === 'locationOccupancy' && row.addressRevisionId}
        <span class="min-w-0 font-medium break-words whitespace-normal"
          >{String(row.addressLabel || 'Address unavailable')}</span
        >
      {/if}
      <span class="text-muted-foreground"
        >{String(
          row.assertionState === 'suppressed'
            ? 'Suppressed in this scope'
            : (row.occupancyState ?? row.membershipState ?? row.addressState),
        )}</span
      >
      {#if canEdit &&
        !history &&
        row.canReviewOutline &&
        row.parentLocationId === locationId &&
        row.membershipState === 'current' &&
        row.assertionState === 'asserted'}
        <label class="flex items-center gap-2 text-xs">
          Outline role
          <select
            class="border-border bg-background rounded-md border p-1"
            value={row.outlineRole ?? ''}
            disabled={busy || saving}
            onchange={event => {
              const select = event.currentTarget
              const next = select.value
              select.value = String(row.outlineRole ?? '')
              void changeOutlineRole(String(row.id), next)
            }}
          >
            <option value="">Unclassified</option>
            {#each outlineRoles as role (role)}
              <option value={role}>
                {role[0].toUpperCase() + role.slice(1)} footprint
              </option>
            {/each}
          </select>
        </label>
      {:else if row.outlineRole}
        <span class="text-xs capitalize">{String(row.outlineRole)} footprint</span>
      {/if}
      {#if row.effectiveFrom || row.effectiveTo}
        <span
          >{String(row.effectiveFrom ?? 'Unknown')}
          – {String(row.effectiveTo ?? 'Unknown')}</span
        >
      {/if}
      {#if table === 'locationAddress'}
        <span>{String(row.addressLabel || 'Canonical address')}</span>
        <span>{row.priority === null ? 'Unranked' : `Priority ${row.priority}`}</span>
      {/if}
      {#if canEdit && !history && row.assertionState !== 'suppressed'}
        <div class="ml-auto flex max-w-full flex-wrap items-center justify-end gap-1">
          {#if table !== 'locationAddress' &&
            (row.occupancyState ?? row.membershipState) !== 'former'}
            <Button
              text="Mark former"
              size="sm"
              style="ghost"
              disabled={saving}
              onClick={() =>
                onSave({
                  ...row,
                  [table === 'locationOccupancy'
                    ? 'occupancyState'
                    : 'membershipState']: 'former',
                })}
            />
          {/if}
          <Button
            text={table === 'locationMembership'
              ? row.parentLocationId === locationId
                ? 'Remove constituent'
                : 'Remove from building'
              : organisationId
                ? 'Hide for this organisation'
                : 'Withdraw shared relationship'}
            attrs={{
              'data-tooltip':
                table === 'locationMembership'
                  ? organisationId
                    ? 'Remove this incorrect membership for this organisation. Both Locations and the recorded history are retained.'
                    : 'Withdraw this incorrect shared membership. Both Locations and the recorded history are retained.'
                  : organisationId
                    ? 'Exclude this relationship from this organisation’s view. Other organisations and version history are unchanged.'
                    : 'Withdraw this shared assertion from current views. Its recorded history remains available.',
            }}
            size="sm"
            style="ghost"
            disabled={saving}
            onClick={() => onSave(row, true)}
          />
        </div>
      {/if}
    </div>
  {:else}
    {#if request.ready && !displayRows.length && !currentAddresses.length}
      <p class="text-muted-foreground pl-6 text-sm">
        {#if hostRequest}
          Managed by the host building or complex.
        {:else}
          {m.relationship_empty()}
        {/if}
      </p>
      {#if hostRequest}
        {#await hostRequest then hosts}
          {#each hosts.rows.filter(
            row =>
              row.occupancyState === 'current' &&
              row.containerLocationId &&
              row.assertionState !== 'suppressed',
          ) as host (String(host.id))}
            <a
              class="text-primary block text-sm font-medium hover:underline"
              href={`/admin/locations/${host.containerLocationId}${organisationId ? `?organisation=${encodeURIComponent(organisationId)}` : ''}#relationships`}
              >View physical membership ·
              {String(host.containerLocationIdLabel ?? host.containerLocationId)}</a
            >
          {/each}
        {/await}
      {/if}
    {/if}
  {/each}

  {#if request.current?.nextCursor}
    <Button type="button" text={m.relationship_more()} onClick={more} disabled={busy} />
  {/if}
  {#if canOrder}
    <!-- Match Project layer rows: the grip starts dragging and each row owns its insertion gap. -->
    <div
      class="flex min-w-0 flex-col gap-0 py-1.5 [--bits-dnd-gap:0px]"
      data-address-order
    >
      {#each ordered as id, index (id)}
        <div
          data-dnd-item
          data-address-id={id}
          data-dnd-active={dndState.isDragging}
          class="before:bg-foreground! after:bg-foreground! relative py-1.5 before:top-0! after:bottom-0!"
          class:cursor-grab={!busy && !saving}
          use:draggable={{
            container: `${container}-${id}`,
            containerGroup: container,
            dragData: { id },
            disabled: busy || saving,
            handle: '.bits-card__drag-handle',
            interactive: ['a', 'button', 'input', 'label'],
            attributes: { draggingClass: 'opacity-55' },
          }}
          use:droppable={{
            container: `${container}-${id}`,
            containerGroup: container,
            disabled: busy || saving,
            callbacks: { onDrop: state => handleDrop(state, id) },
          }}
        >
          <ResourceCard.Root
            isDraggable={!busy && !saving}
            reserveDragSpace={true}
            class="border-border bg-foreground/4 min-h-14 rounded-lg border bg-none shadow-none before:hidden [&>span]:z-3 [&>span]:cursor-grab [&>span]:active:cursor-grabbing"
          >
            <ResourceCard.Body
              code={String(index + 1)}
              name={String(rows.find(row => row.id === id)?.addressLabel ?? id)}
              wrapTitle
            />
          </ResourceCard.Root>
        </div>
      {/each}
    </div>
    <div class="flex flex-wrap gap-2">
      <Button
        type="button"
        text={m.relationship_sort_by_number()}
        disabled={busy || saving || ordered.length < 2}
        onClick={sortByStreetNumber}
      />
      <Button
        type="button"
        text={m.relationship_order()}
        disabled={busy || saving}
        onClick={() => saveOrder()}
      />
      <Button
        type="button"
        text={m.relationship_clear_order()}
        disabled={busy || saving}
        onClick={() => saveOrder(true)}
      />
    </div>
  {/if}
  {#if failure}
    <p role="alert" class="text-destructive text-sm">{failure}</p>
  {/if}
</section>
