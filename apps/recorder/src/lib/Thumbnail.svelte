<script lang="ts">
// TYPES
import type { HTMLAttributes } from 'svelte/elements'
// IMAGES
import { selectorIcons } from './selectorIcons'
import { photoThumbnail } from './hype'
import { cachedThumbnail, readyThumbnail } from './thumbnailCache'
let {
  revision,
  project = false,
  class: className = '',
  alt = '',
}: {
  revision?: string | null
  project?: boolean
  class?: HTMLAttributes<HTMLSpanElement>['class']
  alt?: string
} = $props()
const source = $derived(
  revision ? { key: photoThumbnail(revision, project), project } : null,
)
let phase = $derived<'loading' | 'loaded' | 'failed'>(
  source && readyThumbnail(source) ? 'loaded' : 'loading',
)
function onFailure(retrying: boolean): void {
  phase = retrying ? 'loading' : 'failed'
}
</script>
<span
  class={['bg-surface relative block overflow-hidden', className]}
  aria-busy={Boolean(source) && phase === 'loading'}
>
  {#if !source || phase === 'failed'}
    <svg
      role="img"
      aria-label={alt || undefined}
      aria-hidden={!alt}
      class="text-muted h-full w-full"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d={selectorIcons.layer} transform="translate(4 4) scale(.667)" />
    </svg>
  {:else if phase === 'loading'}
    <span aria-hidden="true" class="bg-raised absolute inset-0 animate-pulse"></span>
  {/if}
  {#if source}
    {#key source.key}
      <img
        {alt}
        use:cachedThumbnail={{ ...source, onFailure }}
        onload={() => (phase = 'loaded')}
        class={[
          'absolute inset-0 h-full w-full object-cover',
          phase !== 'loaded' && 'opacity-0',
        ]}
      >
    {/key}
  {/if}
</span>
