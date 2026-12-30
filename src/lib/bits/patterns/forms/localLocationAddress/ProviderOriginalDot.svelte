<script lang="ts">
// BITS
import { Tooltip } from 'bits-ui'
// I18N
import { m } from '#lib/i18n.js'
// COMPONENTS
import HypeMarkIcon from '#lib/bits/patterns/cards/resourceCard/components/HypeMarkIcon.svelte'
import SaanSeoiMarkIcon from '#lib/bits/patterns/cards/resourceCard/components/SaanSeoiMarkIcon.svelte'

let {
  profile = false,
  override = false,
  compareAddress = false,
  portrait,
  original,
  field = 'name',
  shared = false,
  value,
  onLocate,
  disabled = false,
}: {
  profile?: boolean
  override?: boolean
  compareAddress?: boolean
  portrait?: string
  field?: string
  shared?: boolean
  original?: string | null
  value?: string
  onLocate?: () => void
  disabled?: boolean
} = $props()
let open = $state(false)
// An explicit empty shared value differs from a source that was never supplied.
const supplied = $derived(
  profile
    ? portrait
      ? 'Profile portrait'
      : original?.trim() || 'No value on the profile'
    : shared && original === ''
      ? m.feature_title_no_value()
      : original,
)
</script>

{#if supplied &&
  (compareAddress ||
    override ||
    profile ||
    onLocate ||
    (value !== undefined && original !== value))}
  <Tooltip.Provider delayDuration={400}>
    <Tooltip.Root bind:open disableCloseOnTriggerClick={profile}>
      <Tooltip.Trigger
        type="button"
        data-provider-name={onLocate || field !== 'name' || shared ? undefined : ''}
        data-original-field={field}
        data-provider-coordinate={onLocate ? '' : undefined}
        aria-label={profile
          ? field + ' on the shared profile · ' + supplied
          : shared
            ? m.shared_value_original({ value: supplied })
            : field !== 'name'
              ? m.provider_value_original({ value: supplied })
              : onLocate
                ? m.provider_marker_original({ value: supplied })
                : m.provider_name_original({ value: supplied })}
        {disabled}
        onclick={profile
          ? () => {
              open = true
            }
          : onLocate}
        class="text-primary focus-visible:outline-primary inline-grid shrink-0 place-items-center rounded-full align-middle focus-visible:outline-2 {onLocate
          ? '-ml-3 size-6'
          : 'size-5'}"
      >
        <span class="size-1.5 rounded-full bg-current"></span>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          role="tooltip"
          sideOffset={8}
          collisionPadding={16}
          data-provider-tooltip
          class="bits-theme bits-tooltip__content w-max max-w-[min(21rem,calc(100vw-2rem))] space-y-2 border-0 p-3 shadow-lg"
        >
          {#if compareAddress}
            <dl class="grid grid-cols-2 gap-3 text-sm [overflow-wrap:anywhere]">
              <div>
                <dt class="text-muted-foreground text-xs">{m.link_policy_held()}</dt>
                <dd><bdi>{value || m.feature_title_no_value()}</bdi></dd>
              </div>
              <div>
                <dt class="text-muted-foreground text-xs">
                  {m.linked_community_source()}
                </dt>
                <dd><bdi data-provider-value>{supplied}</bdi></dd>
              </div>
            </dl>
          {:else}
            <div class="flex min-w-0 items-center gap-2">
              {#if shared}
                <HypeMarkIcon class="text-muted-foreground size-4 shrink-0" />
                <span class="sr-only">Hype</span>
              {:else}
                <SaanSeoiMarkIcon class="text-muted-foreground size-4 shrink-0" />
                <span class="sr-only">SaanSeoi</span>
              {/if}
              <bdi
                data-provider-value
                class="border-border bg-muted/30 min-w-0 rounded-md border px-2 py-1 text-sm leading-5 font-medium [overflow-wrap:anywhere] {onLocate
                  ? 'font-mono text-xs tabular-nums'
                  : ''}"
                >{#if portrait}
                  <img
                    src={portrait}
                    alt={supplied}
                    class="size-24 rounded-md object-cover"
                  >
                {:else if profile}
                  <span class="block max-h-[45vh] overflow-y-auto whitespace-pre-line"
                    >{supplied}</span
                  >
                {:else}
                  {supplied}
                {/if}</bdi
              >
            </div>
            <p class="text-muted-foreground text-xs leading-4">
              {profile
                ? 'Original value on the shared profile'
                : shared
                  ? m.shared_location_original_hint()
                  : field !== 'name'
                    ? m.provider_value_hint()
                    : onLocate
                      ? m.provider_marker_hint()
                      : m.provider_name_hint()}
            </p>
          {/if}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  </Tooltip.Provider>
{/if}
