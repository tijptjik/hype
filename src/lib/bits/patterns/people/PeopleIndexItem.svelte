<script lang="ts">
// BITS
import Row from '#lib/bits/custom/rows/Row.svelte'
import {
  IndexCard,
  IndexCardPrimitive,
} from '#lib/bits/patterns/cards/indexCard/index.js'
// ICONS
import PeopleIcon from 'virtual:icons/lucide/contact-round'
// TYPES
import type { peopleIndex } from '#lib/api/people.remote.js'

type Entry = Awaited<ReturnType<typeof peopleIndex>>[number]
let {
  entity,
  index,
  card,
  selected,
  busy,
  open,
}: {
  entity: Entry
  index: number
  card: boolean
  selected: boolean
  busy: boolean
  open: (entry: Entry) => void
} = $props()
const title = $derived(
  entity.profile.name.en || Object.values(entity.profile.name).find(Boolean) || '',
)
const description = $derived(entity.profile.title.en || entity.code || '')
const image = $derived(
  entity.approved && entity.profile.portrait
    ? '/api/images/revisions/' +
        entity.profile.portrait +
        (card ? '?t=c_fill,h_512,w_512' : '?t=c_fill,h_128,w_128')
    : '',
)
const roles = $derived(entity.roles.join(' · '))
</script>
<div
  class={[
    'relative',
    card ? 'rounded-2xl' : 'rounded-lg',
    selected && 'ring-primary ring-2 ring-inset',
  ]}
  data-person-item={entity.id}
>
  {#if card}
    <IndexCard
      {title}
      {description}
      imageAlt=""
      imageSrc={image}
      breadcrumbs={roles ? [{ label: roles }] : []}
    >
      {#snippet header()}
        {#if image}
          <IndexCardPrimitive.Header imageSrc={image} imageAlt="" imageLayout="cover" />
        {:else}
          <div
            class="bits-index-card__header bg-base-200 flex items-center justify-center"
          >
            <PeopleIcon class="text-base-content/50 size-12" />
          </div>
        {/if}
      {/snippet}
    </IndexCard>
  {:else}
    <Row
      {index}
      entityId={entity.id}
      interactive={false}
      isSelected={selected}
      class="grid-cols-[minmax(0,1fr)_auto]"
      {title}
      {description}
      imageSrc={image || undefined}
      alt=""
    >
      {#snippet imageFallback()}
        <PeopleIcon class="text-base-content/50 size-6" />
      {/snippet}
      <span class="text-base-content/65 px-3 text-xs">{roles}</span>
    </Row>
  {/if}
  <button
    type="button"
    data-index-action
    aria-pressed={selected}
    disabled={busy}
    aria-label={[title, description].filter(Boolean).join(' · ')}
    onclick={() => open(entity)}
    class="focus-visible:ring-primary absolute inset-0 z-10 cursor-pointer rounded-[inherit] focus-visible:ring-2 focus-visible:ring-inset"
  ></button>
</div>
