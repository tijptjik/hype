<script lang="ts">
// SVELTE
import type { Component } from 'svelte'
import { tick } from 'svelte'
import { Popover } from 'bits-ui'
// I18N
import { getLocale, m } from '#lib/i18n.js'
// API
import {
  getFeatureLocationSyncPolicy,
  setFeatureLocationSyncPolicy,
} from '#lib/api/location.remote.js'
// COMPONENTS
import SimpleTooltip from '#lib/bits/core/tooltip/SimpleTooltip.svelte'
import { Button, Select } from '#lib/bits/core/index.js'
import ResetIcon from 'virtual:icons/lucide/rotate-ccw'
import {
  linkPolicy,
  LinkPolicySchema,
  type LinkPolicyEdit,
  type LinkPolicy,
  type LinkOrigin,
  type LinkChoices,
} from '#lib/locations/linkPolicy.js'
import CommunityIcon from '#lib/bits/custom/icon/CommunityIcon.svelte'
import Skeleton from '#lib/bits/custom/skeleton/Skeleton.svelte'
// ICONS
import OrganisationIcon from 'virtual:icons/proicons/person-multiple'
import ProjectIcon from 'virtual:icons/proicons/grid'
import LinkIcon from 'virtual:icons/lucide/link'
import AcceptIcon from 'virtual:icons/lucide/check'
import ReviewIcon from 'virtual:icons/lucide/clipboard-check'
import KeepIcon from 'virtual:icons/lucide/ban'
import ReplaceIcon from 'virtual:icons/lucide/replace'
import DistanceIcon from 'virtual:icons/lucide/ruler'
// DOMAIN
import { locationRulesForOrigin } from '#lib/locations/model.js'
import { resolveContentField } from '#lib/i18n/automatic.js'
// TYPES
import type { PolicyDefinition } from '#lib/db/services/featureSyncPolicy.js'

let {
  featureId,
  manual = false,
  expectedVersion,
  policyEdit,
  onStage,
  disabled = false,
  onSourceUpdate,
}: {
  featureId: string
  manual?: boolean
  expectedVersion?: string
  policyEdit?: LinkPolicyEdit
  onStage?: (edit?: LinkPolicyEdit) => void
  disabled?: boolean
  onSourceUpdate?: () => Promise<void>
} = $props()
let open = $state(false)
let sourceHelp = $state<LinkOrigin>()
let editing = $state(false)
let saving = $state(false)
let failure = $state('')
let draft = $state<LinkPolicy>({})
let inspected = $state('')
let panel = $state<HTMLDivElement>()
let anchor = $state<HTMLButtonElement | null>(null)
let offset = $state(0)
let available = $state(500)
const settings = $derived(open ? getFeatureLocationSyncPolicy({ featureId }) : null)
const valid = $derived(LinkPolicySchema.safeParse(draft).success)
const emptyChoices: LinkPolicy = {}
const origins = ['saanseoi', 'community'] as const
/** Keep the top of the panel below the trigger even on a narrow screen. */
async function toggle(next: boolean): Promise<void> {
  if (saving) return
  sourceHelp = undefined
  open = next
  editing = false
  failure = ''
  if (!next) return
  if (anchor) {
    if (window.innerHeight - anchor.getBoundingClientRect().bottom < 300)
      anchor.scrollIntoView({ block: 'start', behavior: 'instant' })
    const box = anchor.getBoundingClientRect()
    const width = Math.min(
      38 * parseFloat(getComputedStyle(document.documentElement).fontSize),
      window.innerWidth - 24,
    )
    offset =
      box.right - Math.min(window.innerWidth - 12, Math.max(width + 12, box.right))
    available = window.innerHeight - box.bottom - 24
  }
  await tick()
  panel?.scrollTo?.(0, 0)
}
/** Omitted cells continue to follow the live ancestor. */
function setCell(
  origin: LinkOrigin,
  key: keyof LinkChoices,
  value: LinkChoices[keyof LinkChoices],
): void {
  const column: LinkChoices = { ...draft[origin] }
  if (value === undefined) delete column[key]
  else Object.assign(column, { [key]: value })
  draft = { ...draft, [origin]: column }
  if (!Object.keys(column).length) delete draft[origin]
}
/** Save an inspected link without submitting the surrounding Feature form. */
async function save(version: string, saved: LinkPolicy): Promise<void> {
  if (!valid || disabled || saving || !editing) return
  // Never rebase a draft onto a different link after a background refresh.
  if (
    inspected !== version ||
    (expectedVersion && expectedVersion !== version) ||
    (policyEdit && policyEdit.expectedRevision !== version)
  ) {
    failure = m.location_policy_conflict()
    return
  }
  const custom = linkPolicy($state.snapshot(draft))
  if (onStage) {
    onStage(
      JSON.stringify(custom) === JSON.stringify(saved)
        ? undefined
        : { expectedRevision: inspected, custom },
    )
    open = false
    editing = false
    return
  }
  saving = true
  failure = ''
  try {
    await setFeatureLocationSyncPolicy({
      featureId,
      version: inspected,
      custom,
    })
    editing = false
    try {
      await settings?.refresh?.()
      await onSourceUpdate?.()
    } catch {
      failure = m.link_policy_refresh_failed()
      return
    }
    open = false
  } catch (error) {
    failure =
      error instanceof Error && error.message.includes('LOCATION_LINK_CHANGED')
        ? m.location_policy_conflict()
        : m.location_policy_failed()
  } finally {
    if (failure) panel?.scrollTo(0, 0)
    saving = false
  }
}
/** Resolve the defining resource's admin name, including legacy stored names.
 * @param definition Persisted policy ancestor. @returns Its localized name or resource ID.
 */
function definitionName(definition: PolicyDefinition): string {
  return (
    resolveContentField(definition.i18n, 'name', getLocale(), false, true).value ||
    definition.id
  )
}
/** Link to the Advanced facet containing the actual policy controls.
 * @param definition Persisted policy ancestor. @returns Local admin settings URL.
 */
function definitionHref(definition: PolicyDefinition): string {
  return `/admin/${definition.kind}s/${encodeURIComponent(definition.id)}#advanced`
}
/** Describe an effective rule without treating missing communications policy as review.
 * @param rule Resolved policy value. @returns Localized behavior.
 */
function describeRule(
  rule: 'follow' | 'review' | 'fixed' | 'replace' | undefined,
): string {
  return rule === 'review'
    ? m.link_policy_review()
    : rule === 'replace'
      ? m.link_policy_replace()
      : rule === 'fixed'
        ? m.link_policy_ignore()
        : m.link_policy_update()
}
/** Pair policy choices with distinct icons while retaining their text labels.
 * @param rule Effective policy choice. @returns Decorative icon component.
 */
function ruleIcon(
  rule: string | undefined,
): Component<{ class?: string; 'aria-hidden'?: 'true' }> {
  return rule === 'review'
    ? ReviewIcon
    : rule === 'replace'
      ? ReplaceIcon
      : rule === 'fixed'
        ? KeepIcon
        : rule === 'withinDistance'
          ? DistanceIcon
          : AcceptIcon
}
const actions = $derived([
  { rule: 'replace', help: m.link_policy_replace_help({ effect: '|' }) },
  { rule: 'follow', help: m.link_policy_update_help() },
  { rule: 'review', help: m.link_policy_review_help() },
  { rule: 'fixed', help: m.link_policy_ignore_help() },
] as const)
/** Produce the same source-specific rows used by the update processor. */
const rows = $derived([
  { key: 'establishment', label: m.location_policy_establishment() },
  { key: 'address', label: m.location_policy_address() },
  { key: 'unit', label: m.location_policy_unit() },
  { key: 'coordinates', label: m.location_policy_coordinates() },
  { key: 'communications', label: m.location_communications() },
] as const)
/** Describe distance thresholds as well as ordinary rules. */
function describeChoice(
  key: keyof LinkChoices,
  choice: LinkChoices[keyof LinkChoices],
): string {
  if (typeof choice === 'object')
    return choice.mode === 'withinDistance'
      ? m.location_sync_policy_distance({ metres: choice.maxMetres })
      : describeChoice(key, choice.mode)
  return describeRule(typeof choice === 'string' ? choice : undefined)
}
</script>
<Popover.Root {open} onOpenChange={toggle}>
  <Popover.Trigger
    bind:ref={anchor}
    type="button"
    aria-label={m.location_sync_policy()}
    class="text-foreground hover:bg-muted focus-visible:outline-primary rounded-lg focus-visible:outline-2 dark:text-white"
  >
    <span class="inline-flex min-h-10 items-center gap-2 px-3 text-sm dark:text-white"
      ><LinkIcon class="size-4" aria-hidden="true" />{m.location_sync_policy()}</span
    >
  </Popover.Trigger>
  <Popover.Portal>
    <Popover.Content
      side="bottom"
      align="end"
      alignOffset={offset}
      avoidCollisions={false}
      sideOffset={8}
      onOpenAutoFocus={event => {
        event.preventDefault()
        panel?.focus({ preventScroll: true })
      }}
      onInteractOutside={event => {
        if (saving) event.preventDefault()
      }}
      aria-label={m.location_sync_policy()}
      class="bits-theme bg-panel text-foreground border-border z-[120] w-[min(38rem,calc(100vw-1.5rem))] rounded-xl border shadow-xl"
    >
      <div
        tabindex="-1"
        bind:this={panel}
        style:max-height={`min(80dvh,${Math.max(100, available)}px)`}
        class="@container min-w-0 space-y-3 overflow-y-auto overscroll-contain px-4 py-3 text-left [overflow-wrap:anywhere] whitespace-normal outline-none"
        data-sync-policy-content
      >
        {#await settings}
          <div
            role="status"
            aria-busy="true"
            aria-label={m.location_policy_loading()}
            class="space-y-3"
          >
            {#each Array(7) as _, index (index)}
              <Skeleton class="h-8 w-full" />
            {/each}
          </div>
        {:then value}
          {#if value}
            {@const saved = value.link?.custom ?? emptyChoices}
            {@const initial = policyEdit?.custom ?? saved}
            {@const choices = editing ? draft : initial}
            {@const stale =
              (expectedVersion && expectedVersion !== value.link?.version) ||
              (policyEdit && policyEdit.expectedRevision !== value.link?.version) ||
              (editing && inspected !== value.link?.version)}
            {@const custom = origins.some(
              origin => Object.keys(choices[origin] ?? {}).length,
            )}
            <header class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <h2 class="text-primary text-lg font-semibold uppercase">
                    {custom ? m.link_policy_custom() : m.link_policy_default()}
                  </h2>
                  <span
                    class="text-muted-foreground inline-flex items-center gap-1 text-xs font-medium"
                    data-sync-policy-source={value.source}
                  >
                    {#if value.source === 'project'}
                      <ProjectIcon class="size-4 shrink-0" aria-hidden="true" />
                      {m.location_sync_policy_project()}
                    {:else if value.source === 'organisation'}
                      <OrganisationIcon class="size-4 shrink-0" aria-hidden="true" />
                      {m.location_sync_policy_organisation()}
                    {:else}
                      {m.location_sync_policy_hype_defaults()}
                    {/if}
                  </span>
                </div>
                {#if value.definition}
                  <a
                    class="text-primary block w-fit max-w-full text-xs break-words underline underline-offset-2"
                    href={definitionHref(value.definition)}
                    data-sync-policy-definition
                    >{definitionName(value.definition)}</a
                  >
                {/if}
              </div>
              {#if !editing && value.canEdit && value.link}
                <Button
                  text={m.forms__edit()}
                  style="soft"
                  size="sm"
                  disabled={disabled || Boolean(stale)}
                  onClick={() => {
                    draft = structuredClone($state.snapshot(initial))
                    inspected = value.link?.version ?? ''
                    editing = true
                    failure = ''
                  }}
                />
              {/if}
            </header>
            {#if failure}
              <p role="alert" class="text-destructive text-sm">{failure}</p>
            {/if}
            {#if stale}
              <p role="alert" class="text-destructive text-sm">
                {m.location_policy_conflict()}
              </p>
            {/if}
            <div class="text-muted-foreground space-y-2.5 text-xs leading-5">
              <p>{m.link_policy_help()}</p>
              <div
                class="bg-muted/50 flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm"
              >
                <dl
                  data-policy-actions
                  class="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 @min-[28rem]:gap-x-5"
                >
                  {#each actions as action (action.rule)}
                    {@const Icon = ruleIcon(action.rule)}
                    <dt class="text-foreground flex items-start gap-1.5 font-semibold">
                      <Icon
                        class="text-primary mt-0.5 size-4 shrink-0"
                        aria-hidden="true"
                      />
                      {describeRule(action.rule)}
                    </dt>
                    <dd class="min-w-0">
                      {#if action.rule === 'replace'}
                        {@const parts = action.help.split('|')}
                        {parts[0]}<strong
                          >{m.link_policy_replace_effect()}</strong
                        >{parts[1]}
                      {:else}
                        {action.help}
                      {/if}
                    </dd>
                  {/each}
                </dl>
              </div>
              {#if onStage}
                <p class="text-primary">{m.link_policy_stage()}</p>
              {/if}
              {#if manual}
                <p>{m.location_sync_policy_manual()}</p>
              {/if}
            </div>
            <div>
              <h3
                class="bg-primary/10 text-foreground rounded-t-md px-2 py-2 text-center text-base font-bold"
              >
                {m.link_policy_table_heading()}
              </h3>
              <div
                data-policy-columns
                class="border-border bg-panel sticky top-0 z-10 grid grid-cols-2 gap-2 border-y py-1 text-center text-sm font-semibold @min-[35rem]:grid-cols-[16.5rem_minmax(0,1fr)_minmax(0,1fr)]"
              >
                {#each origins as origin (origin)}
                  {@const upstream = origin === 'saanseoi'}
                  {@const sourceName = upstream
                    ? 'SaanSeoi'
                    : m.location_visibility_shared()}
                  <div class="@min-[35rem]:first:col-start-2">
                    <SimpleTooltip
                      open={sourceHelp === origin}
                      onOpenChange={visible => {
                        if (visible) sourceHelp = origin
                        else if (sourceHelp === origin) sourceHelp = undefined
                      }}
                      triggerProps={{
                        role: 'button',
                        'aria-label': sourceName,
                        openDelay: 300,
                        onfocus: event => {
                          if (event.currentTarget.matches(':focus-visible'))
                            sourceHelp = origin
                        },
                        onblur: () => {
                          if (sourceHelp === origin) sourceHelp = undefined
                        },
                      }}
                      triggerClass="inline-flex min-h-8 cursor-help items-center justify-center gap-1.5 rounded-md hover:text-primary focus-visible:outline-primary focus-visible:outline-2"
                      contentClass="z-[130]! max-w-64 text-left text-sm"
                    >
                      {#snippet trigger()}
                        {#if upstream}
                          <span
                            aria-hidden="true"
                            class="size-5 shrink-0 bg-current [mask:url(/logos/saanseoi.svg)_center/contain_no-repeat]"
                          ></span>
                        {:else}
                          <CommunityIcon class="size-4" />
                        {/if}
                        {sourceName}
                      {/snippet}
                      {upstream
                        ? m.link_policy_saanseoi_help()
                        : m.link_policy_community_help()}
                    </SimpleTooltip>
                  </div>
                {/each}
              </div>
              {#each rows as row, index (row.key)}
                {#if index === 0}
                  <h4
                    class="bg-muted/40 px-2 py-1.5 text-xs font-semibold"
                    data-sync-policy-group="sections"
                  >
                    {m.location_sync_policy_sections()}
                  </h4>
                {/if}
                <div
                  data-sync-policy-shared={describeChoice(
                    row.key,
                    choices.saanseoi?.[row.key] ??
                      locationRulesForOrigin(value.policy, 'saanseoi')[row.key],
                  ) ===
                    describeChoice(
                      row.key,
                      choices.community?.[row.key] ??
                        locationRulesForOrigin(value.policy, 'community')[row.key],
                    )}
                  class="border-border/50 grid grid-cols-2 items-center gap-2 border-b py-2.5 text-sm @min-[35rem]:grid-cols-[16.5rem_minmax(0,1fr)_minmax(0,1fr)]"
                >
                  <div
                    class="col-span-2 pl-2 text-left font-medium @min-[35rem]:col-span-1"
                  >
                    <span data-policy-label="sections">{row.label}</span>
                    {#if value.link?.customized.includes(row.key)}
                      <span class="text-primary block text-xs" data-link-local={row.key}
                        >{m.link_policy_held()}</span
                      >
                    {/if}
                  </div>
                  {#each origins as origin (origin)}
                    {@const key = row.key}
                    {@const base = locationRulesForOrigin(value.policy, origin)[key]}
                    {@const choice = choices[origin]?.[key]}
                    {@const effective = choice ?? base}
                    {@const mode =
                      typeof effective === 'object' ? effective.mode : effective}
                    {@const Icon = ruleIcon(mode)}
                    {@const label =
                      (origin === 'community'
                        ? m.location_visibility_shared()
                        : 'SaanSeoi') +
                      ' · ' +
                      row.label}
                    {@const original =
                      m.link_policy_original() + ' · ' + describeChoice(key, base)}
                    <div
                      data-sync-policy-choice
                      data-policy-cell={origin + '-' + key}
                      class="grid min-w-0 gap-1 text-center"
                    >
                      <div class="flex min-w-0 items-center justify-center gap-1.5">
                        {#if editing}
                          {@const inherited = describeChoice(key, base)}
                          {@const items = [
                            {
                              value: 'default',
                              label: `${m.link_policy_inherit()} ${inherited}`,
                            },
                            ...actions.map(({ rule }) => ({
                              value: rule,
                              label: describeRule(rule),
                            })),
                            ...(key === 'coordinates'
                              ? [
                                  {
                                    value: 'withinDistance',
                                    label: m.link_policy_limit(),
                                  },
                                ]
                              : []),
                          ]}
                          {@const selected =
                            choice === undefined ? 'default' : String(mode)}
                          <Select
                            {items}
                            value={selected}
                            disabled={saving}
                            triggerAttrs={{
                              'aria-label': label,
                              'data-policy-action': selected,
                            }}
                            triggerClass="min-w-0 flex-1 h-auto! min-h-10 px-1.5! py-1.5 text-xs! hover:border-primary/50! [&>span]:pl-0! [&>span]:whitespace-normal!"
                            contentClass="bits-theme z-[130]! w-64 max-w-[calc(100vw-2rem)] [&_[role=option]]:h-auto! [&_[role=option]]:min-h-10 [&_[role=option]]:py-2"
                            onValueChange={next => {
                              if (next === 'default') setCell(origin, key, undefined)
                              else if (
                                next === 'withinDistance' &&
                                key === 'coordinates'
                              )
                                setCell(origin, key, {
                                  mode: 'withinDistance',
                                  maxMetres:
                                    typeof base === 'object' &&
                                    base.mode === 'withinDistance'
                                      ? base.maxMetres
                                      : 50,
                                })
                              else if (
                                next === 'follow' ||
                                next === 'replace' ||
                                next === 'review' ||
                                next === 'fixed'
                              )
                                setCell(
                                  origin,
                                  key,
                                  key === 'coordinates' ? { mode: next } : next,
                                )
                            }}
                          >
                            {#snippet itemLabel(option)}
                              {@const inheritedOption = option === 'default'}
                              {@const baseMode =
                                typeof base === 'object' ? base.mode : base}
                              {@const ActionIcon = ruleIcon(
                                inheritedOption
                                  ? typeof baseMode === 'string'
                                    ? baseMode
                                    : undefined
                                  : option,
                              )}
                              <span
                                class="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-left leading-tight"
                              >
                                {#if inheritedOption}
                                  <span class="text-muted-foreground"
                                    >{m.link_policy_inherit()}</span
                                  >
                                {/if}
                                <span
                                  class="inline-flex min-w-0 items-center gap-1 font-medium whitespace-normal"
                                >
                                  <ActionIcon
                                    class="text-primary size-3.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                  {inheritedOption
                                    ? inherited
                                    : items.find(item => item.value === option)?.label}
                                </span>
                              </span>
                            {/snippet}
                          </Select>
                        {:else}
                          <Icon class="size-4 shrink-0" aria-hidden="true" /><span
                            >{describeChoice(key, effective)}</span
                          >
                        {/if}
                        {#if choice !== undefined}
                          {#if editing}
                            <button
                              type="button"
                              class="text-primary rounded p-1"
                              title={original}
                              aria-label={m.forms__reset() + ' · ' + label}
                              disabled={saving}
                              onclick={() => setCell(origin, key, undefined)}
                            >
                              <ResetIcon class="size-4" />
                            </button>
                          {:else}
                            <SimpleTooltip
                              triggerProps={{ 'aria-label': original, role: 'button' }}
                              triggerClass="inline-grid size-5 shrink-0 place-items-center"
                            >
                              {#snippet trigger()}
                                <span class="bg-primary size-1.5 rounded-full"></span>
                              {/snippet}
                              {original}
                            </SimpleTooltip>
                          {/if}
                        {/if}
                      </div>
                      {#if editing}
                        {#if typeof choice === 'object' &&
                          choice.mode === 'withinDistance'}
                          <input
                            type="number"
                            min="0"
                            step="any"
                            class="bg-panel border-border h-9 min-w-0 rounded-md border px-2"
                            aria-label={label + ' · ' + m.location_policy_metres()}
                            disabled={saving}
                            value={choice.maxMetres}
                            oninput={event =>
                              setCell(origin, key, {
                                mode: 'withinDistance',
                                maxMetres: event.currentTarget.valueAsNumber,
                              })}
                          >
                        {/if}
                      {/if}
                    </div>
                  {/each}
                </div>
              {/each}
            </div>

            {#if editing}
              <footer
                class="bg-panel border-border sticky bottom-0 flex items-center justify-end gap-2 border-t py-2"
              >
                {#if !valid}
                  <span role="alert" class="text-destructive text-xs"
                    >{m.location_policy_invalid()}</span
                  >
                {/if}
                <Button
                  text={m.cancel()}
                  style="ghost"
                  size="sm"
                  disabled={saving}
                  onClick={() => {
                    editing = false
                    failure = ''
                  }}
                />
                <Button
                  text={onStage ? m.link_policy_apply() : m.forms__save()}
                  size="sm"
                  disabled={saving ||
                    disabled ||
                    Boolean(stale) ||
                    !valid ||
                    JSON.stringify(draft) === JSON.stringify(initial)}
                  onClick={() => save(value.link?.version ?? '', saved)}
                />
              </footer>
            {/if}
          {:else}
            <p role="alert">{m.location_policy_unavailable()}</p>
          {/if}
        {:catch}
          <p role="alert">{m.location_policy_unavailable()}</p>
        {/await}
      </div>
    </Popover.Content></Popover.Portal
  ></Popover.Root
>
