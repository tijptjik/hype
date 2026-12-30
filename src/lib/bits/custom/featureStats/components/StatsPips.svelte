<script lang="ts">
import SimpleTooltip from '#lib/bits/core/tooltip/SimpleTooltip.svelte'
import type { FeatureStatPipsProps } from '../featureStats.types'

let {
  title,
  icon,
  statuses,
  showTitle = true,
  tooltipMode = 'rich',
}: FeatureStatPipsProps = $props()
function stateLabel(label: string, status: boolean | null): string {
  return `${label} · ${status === null ? 'Partial' : status ? 'Yes' : 'No'}`
}
</script>

<div
  class="bits-theme bits-feature-stat"
  data-index-stats={tooltipMode === 'native' ? '' : undefined}
>
  <span
    class="text-base-content/60 text-xs leading-4"
    data-tooltip={tooltipMode === 'native' ? title : undefined}
  >
    {#if showTitle}
      <span class="bits-feature-stat__title-text">{title}</span>
      {#if icon}
        {@const IconComponent = icon}
        <span class="bits-feature-stat__title-icon">
          <IconComponent class="h-4 w-4" />
        </span>
      {/if}
    {:else if icon}
      {@const IconComponent = icon}
      <IconComponent class="h-4 w-4" />
    {/if}
  </span>

  <div class="flex gap-1.5">
    {#each Object.entries(statuses) as [label, status]}
      {@const pipClass = `bits-feature-stat__pip ${
        status === true
          ? 'bits-feature-stat__pip--ok'
          : status === false
            ? 'bits-feature-stat__pip--error'
            : 'bits-feature-stat__pip--pending'
      }`}
      {#if tooltipMode === 'native'}
        <span
          class={pipClass}
          data-tooltip={stateLabel(label, status)}
          role="img"
          aria-label={stateLabel(label, status)}
        ></span>
      {:else}
        <SimpleTooltip>
          {#snippet trigger()}
            <div class={pipClass}></div>
          {/snippet}
          {label}
        </SimpleTooltip>
      {/if}
    {/each}
  </div>
</div>
