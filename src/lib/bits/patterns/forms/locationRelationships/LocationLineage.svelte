<script lang="ts">
// COMPONENTS
import RelationshipHelp from './RelationshipHelp.svelte'
// ICONS
import LineageIcon from 'virtual:icons/lucide/git-fork'

// I18N
import * as m from '#lib/paraglide/messages.js'
// BITS
import { Button } from '#lib/bits/core/button/index.js'
import { SelectField, TextInput, TextArea } from '#lib/bits/custom/form/index.js'
import HistoryIcon from 'virtual:icons/lucide/history'
import RelationshipLocationPicker from './RelationshipLocationPicker.svelte'
import LineageDiagram from './LineageDiagram.svelte'
// API
import {
  getLocationLineage,
  saveLocationTransition,
} from '#lib/api/locationRelationships.remote.js'
let {
  locationId,
  organisationId,
  canEdit = false,
  queryScope = '',
}: {
  locationId: string
  organisationId: string | null
  canEdit?: boolean
  queryScope?: string
} = $props()
let type = $state<'replacement' | 'merge' | 'split' | 'reconfiguration'>('replacement')
const uid = $props.id()
let adding = $state(false)
let before = $state<{ id: string; label: string }[]>([])
let after = $state<{ id: string; label: string }[]>([])
let sourceUrl = $state('')
let description = $state('')
let busy = $state(false)
let failure = $state('')
/** Append an evidenced real-world event; identity deduplication uses its separate impact review. */
async function record(): Promise<void> {
  busy = true
  failure = ''
  try {
    const id = crypto.randomUUID()
    await saveLocationTransition({
      id,
      relationshipId: id,
      previousRevisionId: null,
      scopeOrganisationId: organisationId,
      assertionState: 'asserted',
      type,
      basis: 'real_world',
      before: before.length ? before.map(item => item.id) : [locationId],
      after: after.map(item => item.id),
      observedAt: new Date().toISOString(),
      verifiedAt: null,
      effectiveFrom: null,
      effectiveTo: null,
      evidence: [
        {
          source: { kind: 'url', url: sourceUrl, accessedAt: new Date().toISOString() },
          supports: ['before', 'after'],
          quotedText: null,
          description,
          sourceDate: null,
        },
      ],
    })
    pages = []
    afterId = undefined
    await request.refresh()
    before = []
    after = []
    adding = false
    sourceUrl = ''
    description = ''
  } catch (error) {
    failure = error instanceof Error ? error.message : m.relationship_conflict()
  } finally {
    busy = false
  }
}
let history = $state(false)
let afterId = $state<string | undefined>()
let pages = $state<
  (Record<string, unknown> & {
    participants: { locationId: string; side: string; label?: string }[]
  })[]
>([])
const request = $derived(
  getLocationLineage({ locationId, organisationId, history, afterId }),
)
const rows = $derived([...pages, ...(request.current?.rows ?? [])])
/** Retain the settled page before advancing the cursor. */
function more(): void {
  if (request.current?.nextCursor) {
    pages = rows
    afterId = request.current.nextCursor
  }
}
/** Reset the immutable cursor when changing the view. */
function toggle(): void {
  history = !history
  pages = []
  afterId = undefined
}
const heading = $derived(m.relationship_lineage())
</script>
<section class="min-w-0 space-y-1 py-3" aria-label={heading}>
  <div class="flex flex-wrap items-center justify-between gap-x-2">
    <div class="flex min-w-0 items-center gap-1">
      <h4 class="flex min-w-0 items-center gap-2 text-sm font-semibold">
        <LineageIcon
          class="text-muted-foreground size-4 shrink-0"
          aria-hidden="true"
        />{heading}
      </h4>
      <RelationshipHelp label={heading}
        ><p>{m.relationship_lineage_hint()}</p>
        {#if canEdit}
          <p>Leave Before empty to use this location.</p>
        {/if}</RelationshipHelp
      >
    </div>
    <div class="ml-auto flex max-w-full flex-wrap items-center justify-end gap-1">
      {#if canEdit}
        <Button
          text={adding ? 'Cancel' : m.lineage_record()}
          size="sm"
          style="ghost"
          disabled={busy}
          onClick={() => (adding = !adding)}
        />
      {/if}
      <Button
        size="sm"
        style={history ? 'soft' : 'ghost'}
        modifier="square"
        iconComponent={HistoryIcon}
        hideLabel
        hideLabelInstantly
        attrs={{
          'aria-pressed': history,
          'data-tooltip': history ? 'Show latest changes' : 'Show version history',
        }}
        type="button"
        text={history ? m.relationship_current() : m.relationship_history()}
        onClick={toggle}
      />
    </div>
  </div>
  {#if history}
    <p class="text-primary text-xs font-medium">Version history</p>
  {/if}
  {#if !request.ready}
    <div
      class="bg-muted ml-6 h-5 w-40 animate-pulse rounded"
      role="status"
      aria-label={m.relationship_loading()}
    ></div>
  {/if}
  {#each rows as row (String(row.id))}
    <article class="space-y-2 py-2 pl-6 text-sm">
      <p>
        {row.type === 'merge'
          ? m.lineage_merge()
          : row.type === 'split'
            ? m.lineage_split()
            : row.type === 'replacement'
              ? m.lineage_replacement()
              : m.lineage_reconfiguration()}
        {#if row.effectiveFrom}
          · {String(row.effectiveFrom)}
        {/if}
        {#if row.basis === 'identity_correction'}
          · Identity correction
        {/if}
      </p>
      <LineageDiagram participants={row.participants} {organisationId} />
    </article>
  {:else}
    {#if request.ready}
      <p class="text-muted-foreground pl-6 text-sm">
        {m.relationship_empty()}
      </p>
    {/if}
  {/each}
  {#if request.current?.nextCursor}
    <Button type="button" text={m.relationship_more()} onClick={more} />
  {/if}
  {#if canEdit && adding}
    <fieldset disabled={busy} class="grid min-w-0 gap-4 py-3 md:grid-cols-2">
      <div class="md:col-span-2">
        <SelectField
          triggerClass="bg-transparent! hover:bg-transparent! shadow-none!"
          id={uid + '-type'}
          label={m.lineage_type()}
          value={type}
          items={[
            { value: 'replacement', label: m.lineage_replacement() },
            { value: 'merge', label: m.lineage_merge() },
            { value: 'split', label: m.lineage_split() },
            { value: 'reconfiguration', label: m.lineage_reconfiguration() },
          ]}
          onValueChange={value => (type = value as typeof type)}
        />
      </div>
      <div class="min-w-0 space-y-2">
        <RelationshipLocationPicker
          label="Before · Locations involved"
          selected={before}
          onChange={items => (before = items)}
          {organisationId}
          {queryScope}
          multiple
          disabled={busy}
        />
      </div>
      <RelationshipLocationPicker
        label="After · Resulting Locations"
        selected={after}
        onChange={items => (after = items)}
        {organisationId}
        {queryScope}
        multiple
        disabled={busy}
      />
      <TextInput
        variant="resource"
        id={uid + '-source'}
        name=""
        label={m.lineage_source()}
        inputAttrs={{ inputmode: 'url' }}
        required
        bind:value={sourceUrl}
        class="md:col-span-2"
      />
      <TextArea
        controlClass="bg-transparent!"
        id={uid + '-description'}
        name=""
        label={m.lineage_description()}
        rows={3}
        required
        bind:value={description}
        class="md:col-span-2"
      />
      <p class="text-muted-foreground text-xs md:col-span-2">
        This records a real-world change. It does not merge identities, redirect
        Locations or move Features.
      </p>
      <div class="flex flex-wrap gap-2 md:col-span-2">
        <Button
          text={busy ? 'Recording…' : m.lineage_record()}
          color="primary"
          disabled={busy || !after.length || !sourceUrl || !description.trim()}
          onClick={record}
        />
        <Button
          text="Cancel"
          style="ghost"
          disabled={busy}
          onClick={() => (adding = false)}
        />
      </div>
    </fieldset>
  {/if}
  {#if failure}
    <p role="alert" class="text-destructive text-sm">{failure}</p>
  {/if}
</section>
