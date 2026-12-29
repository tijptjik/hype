<script lang="ts">
// SVELTE
import type { Component } from 'svelte'
import { MediaQuery } from 'svelte/reactivity'
// I18N
import { getLocale, m } from '#lib/i18n.js'
// API
import { getFeatureLocationSyncPolicy } from '#lib/api/location.remote.js'
// COMPONENTS
import SimpleTooltip from '#lib/bits/core/tooltip/SimpleTooltip.svelte'
import CommunityIcon from '#lib/bits/custom/icon/CommunityIcon.svelte'
import Skeleton from '#lib/bits/custom/skeleton/Skeleton.svelte'
// ICONS
import LinkIcon from 'virtual:icons/lucide/link'
import AcceptIcon from 'virtual:icons/lucide/check'
import ReviewIcon from 'virtual:icons/lucide/clipboard-check'
import KeepIcon from 'virtual:icons/lucide/pin'
import DistanceIcon from 'virtual:icons/lucide/ruler'
import DisabledIcon from 'virtual:icons/lucide/minus'
// DOMAIN
import { locationRulesForOrigin } from '#lib/locations/model.js'
import { resolveContentField } from '#lib/i18n/automatic.js'
// TYPES
import type { PolicyDefinition } from '#lib/db/services/featureSyncPolicy.js'
import type { LocationChangeRules } from '#lib/locations/model.js'
let { featureId, manual = false }: { featureId: string; manual?: boolean } = $props()
let open = $state(false)
const sidePlacement = new MediaQuery('(min-width: 768px)')
const settings = $derived(open ? getFeatureLocationSyncPolicy({ featureId }) : null)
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
function describeRule(rule: 'follow' | 'review' | 'fixed' | undefined): string {
  return rule === 'review'
    ? m.location_policy_review()
    : rule === 'fixed'
      ? m.location_policy_fixed()
      : m.location_sync_policy_follow()
}
/** Pair policy choices with distinct icons while retaining their text labels.
 * @param rule Effective policy choice. @returns Decorative icon component.
 */
function ruleIcon(
  rule: string | undefined,
): Component<{ class?: string; 'aria-hidden'?: 'true' }> {
  return rule === 'review'
    ? ReviewIcon
    : rule === 'fixed'
      ? KeepIcon
      : rule === 'withinDistance'
        ? DistanceIcon
        : AcceptIcon
}
/** Produce the same source-specific rules used by the update processor.
 * @param rules Rules for a single source. @returns Display rows.
 */
function rows(rules: LocationChangeRules): {
  group: 'sections' | 'special'
  label: string
  value: string
  icon: ReturnType<typeof ruleIcon>
  help?: string
}[] {
  return [
    {
      group: 'sections',
      label: m.location_policy_establishment(),
      icon: ruleIcon(rules.establishment),
      value: describeRule(rules.establishment),
    },
    {
      group: 'sections',
      label: m.location_policy_address(),
      icon: ruleIcon(rules.address),
      value: describeRule(rules.address),
    },
    {
      group: 'sections',
      label: m.location_policy_unit(),
      icon: ruleIcon(rules.unit),
      value: describeRule(rules.unit),
    },
    {
      group: 'sections',
      label: m.location_policy_coordinates(),
      icon: ruleIcon(rules.coordinates.mode),
      value:
        rules.coordinates.mode === 'withinDistance'
          ? m.location_sync_policy_distance({ metres: rules.coordinates.maxMetres })
          : describeRule(rules.coordinates.mode),
    },
    {
      group: 'sections',
      label: m.location_communications(),
      icon: ruleIcon(rules.communications),
      value: describeRule(rules.communications),
    },
    {
      group: 'special',
      label: m.location_sync_policy_missing(),
      value: rules.acceptMissing ? m.yes() : m.no(),
      icon: rules.acceptMissing ? AcceptIcon : DisabledIcon,
      help: m.location_sync_policy_missing_help(),
    },
    {
      group: 'special',
      label: m.location_policy_relocation(),
      icon: ruleIcon(rules.relocation),
      value: describeRule(rules.relocation),
    },
    {
      group: 'special',
      label: m.location_sync_policy_resolved(),
      value: rules.acceptUnresolved ? m.yes() : m.no(),
      icon: rules.acceptUnresolved ? AcceptIcon : DisabledIcon,
      help: m.location_sync_policy_resolved_help(),
    },
  ]
}
</script>

<SimpleTooltip
  bind:open
  showArrow
  triggerClass="focus-visible:outline-primary rounded-lg focus-visible:outline-2"
  triggerProps={{ 'aria-label': m.location_sync_policy(), role: 'button' }}
  contentProps={{
    side: sidePlacement.current ? 'left' : 'bottom',
    align: sidePlacement.current ? 'center' : 'end',
    'aria-label': m.location_sync_policy(),
  }}
  contentClass="w-[38rem] max-w-[calc(100vw-2rem)] p-4 text-left"
>
  {#snippet trigger()}
    <span
      class="text-foreground hover:bg-muted inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm dark:text-white"
    >
      <LinkIcon class="size-4" aria-hidden="true" />{m.location_sync_policy()}
    </span>
  {/snippet}
  <div
    class="@container max-h-[min(calc(100dvh-5rem),calc(var(--bits-popover-content-available-height,100dvh)-2.5rem))] min-w-0 space-y-3 overflow-y-auto [overflow-wrap:anywhere] whitespace-normal"
    data-sync-policy-content
  >
    <header class="space-y-2">
      <h2 class="text-[15px] leading-snug font-semibold">{m.location_sync_policy()}</h2>
      <p class="text-muted-foreground text-sm">
        {m.location_sync_policy_description()}
      </p>
    </header>
    {#if manual}
      <p class="mt-4 text-sm">{m.location_sync_policy_manual()}</p>
    {/if}
    {#await settings}
      <div
        role="status"
        aria-busy="true"
        aria-label={m.location_policy_loading()}
        class="mt-5 space-y-3"
      >
        {#each Array(8) as _, index (index)}
          <Skeleton class="h-8 w-full" />
        {/each}
      </div>
    {:then value}
      {#if value}
        <p
          class="bg-muted/50 rounded-lg px-3 py-2 text-sm"
          data-sync-policy-source={value.source}
        >
          {#if value.definition}
            {value.source === 'project'
              ? m.location_sync_policy_project()
              : m.location_sync_policy_organisation()}
            <a
              class="text-primary font-semibold underline underline-offset-2"
              href={definitionHref(value.definition)}
              data-sync-policy-definition
              >{definitionName(value.definition)}</a
            >
          {:else}
            <strong>{m.location_sync_policy_hype_defaults()}</strong>
            {m.location_sync_policy_default()}
          {/if}
        </p>
        {@const upstreamRows = rows(locationRulesForOrigin(value.policy, 'saanseoi'))}
        {@const communityRows = rows(locationRulesForOrigin(value.policy, 'community'))}
        <div>
          <div
            class="border-border bg-panel sticky top-0 z-10 grid grid-cols-2 items-start gap-x-2 border-y py-2 text-center @min-[29rem]:grid-cols-3"
          >
            <div class="min-w-0 @min-[29rem]:col-start-2">
              <h3 class="flex items-center justify-center gap-1.5 text-sm font-bold">
                <LinkIcon class="size-4 shrink-0" aria-hidden="true" />SaanSeoi
              </h3>
              <p class="text-muted-foreground mt-1 text-xs">
                {m.location_sync_policy_upstream_source()}
              </p>
            </div>
            <div class="min-w-0">
              <h3 class="flex items-center justify-center gap-1.5 text-sm font-bold">
                <CommunityIcon
                  class="size-4 shrink-0"
                  aria-hidden="true"
                />{m.location_visibility_shared()}
              </h3>
              <p class="text-muted-foreground mt-1 text-xs">
                {m.location_sync_policy_other_users()}
              </p>
              {#if value.source !== 'default' &&
                !value.policy.sameSources &&
                !value.policy.community}
                <p class="mt-1 text-xs font-medium">
                  {m.location_sync_policy_hype_defaults()}
                </p>
              {/if}
            </div>
          </div>
          {#each ['sections', 'special'] as const as group}
            <section data-sync-policy-group={group}>
              <h4 class="bg-muted/40 px-2 py-1.5 text-xs font-semibold">
                {group === 'sections'
                  ? m.location_sync_policy_sections()
                  : m.location_sync_policy_special()}
              </h4>
              <dl class="divide-border/50 divide-y">
                {#each upstreamRows.filter(row => row.group === group) as row, index}
                  {@const other = communityRows.filter(row => row.group === group)[
                    index
                  ]}
                  {@const shared = row.value === other.value && row.icon === other.icon}
                  <div
                    class="grid grid-cols-2 items-center gap-x-2 gap-y-1.5 py-2 text-sm @min-[29rem]:grid-cols-3"
                    data-sync-policy-shared={shared}
                  >
                    <dt
                      class="col-span-2 min-w-0 text-center font-medium @min-[29rem]:col-span-1 @min-[29rem]:text-left"
                    >
                      {row.label}
                    </dt>
                    {#each [row, other] as choice, source}
                      <dd
                        class="flex min-w-0 items-center justify-center gap-1.5 text-center"
                        data-sync-policy-choice
                      >
                        <span class="sr-only"
                          >{source === 0
                            ? 'SaanSeoi'
                            : m.location_visibility_shared()}</span
                        >
                        <choice.icon class="size-4 shrink-0" aria-hidden="true" />
                        <span class="min-w-0">{choice.value}</span>
                      </dd>
                    {/each}
                    {#if row.help}
                      <dd
                        class="text-muted-foreground col-span-full text-xs leading-relaxed"
                      >
                        {row.help}
                      </dd>
                    {/if}
                  </div>
                {/each}
              </dl>
            </section>
          {/each}
        </div>
      {:else}
        <p role="alert" class="mt-4 text-sm">{m.location_policy_unavailable()}</p>
      {/if}
    {:catch}
      <p role="alert" class="mt-4 text-sm">{m.location_policy_unavailable()}</p>
    {/await}
  </div>
</SimpleTooltip>
