<script lang="ts">
// SVELTE
import { dev } from '$app/env'
// ICONS
import Calendar from 'virtual:icons/lucide/calendar-days'
import Chevron from 'virtual:icons/lucide/chevron-right'
import Book from 'virtual:icons/lucide/book-open'
// COMPONENTS
import { FormFeatureSectionHeader } from '../forms/formFeatureSectionHeader/index.js'
// TYPES
import type { directory } from '#lib/api/people.remote.js'
let {
  credits,
}: {
  credits: Awaited<ReturnType<typeof directory>>['credits']
} = $props()
</script>
<FormFeatureSectionHeader title="Appearances">
  {#snippet left()}
    <Calendar class="text-primary size-6" />
  {/snippet}
</FormFeatureSectionHeader>
<ul
  class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,max(12rem,calc(25%_-_9px))),1fr))] gap-3 p-6 text-sm"
>
  {#each credits as credit}
    {@const event = credit.eventId && (credit.specificEvent || !credit.featureId)}
    {@const cover = credit.cover
      ? '/api/images/revisions/' +
        encodeURIComponent(credit.cover.id) +
        '?t=c_fit,h_1024,w_1024'
      : ''}
    {@const banner = credit.eventImage?.startsWith('https://') ? credit.eventImage : ''}
    {@const image = event ? banner || cover : cover || banner}
    {@const context = [
      ...new Set(
        [
          credit.project,
          credit.layer,
          event ? credit.featureId && credit.title : credit.eventId && credit.context,
        ].filter(Boolean),
      ),
    ]}
    <li class="min-w-0">
      <a
        class="group border-border bg-card hover:border-primary/50 hover:bg-muted/40 focus-visible:outline-primary flex h-full items-center gap-2 rounded-xl border p-2 shadow-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
        href={event
          ? '/admin/events/' + encodeURIComponent(credit.eventId!)
          : '/admin/features/' + encodeURIComponent(credit.featureId!) + '#fields'}
      >
        <span
          class="bg-muted text-muted-foreground relative grid h-18 w-12 shrink-0 place-items-center overflow-hidden rounded-md"
          aria-hidden="true"
        >
          {#if event}
            <Calendar class="size-6" />
          {:else}
            <Book class="size-6" />
          {/if}
          {#if image}
            {#key image}
              <img
                class="bg-muted absolute inset-0 size-full object-contain"
                src={image}
                loading="lazy"
                alt=""
                referrerpolicy="no-referrer"
                onerror={e => {
                  const img = e.currentTarget
                  if (!(img instanceof HTMLImageElement)) return
                  // Local mirrors may have the pin without the production object.
                  if (
                    cover &&
                    img.getAttribute('src') !== cover &&
                    !img.dataset.retried
                  ) {
                    img.dataset.retried = 'true'
                    img.src = cover
                  } else if (
                    dev &&
                    credit.cover?.production &&
                    img.getAttribute('src') === cover
                  ) {
                    img.src = 'https://hype.hk' + cover
                  } else img.hidden = true
                }}
              >
            {/key}
          {/if}
        </span>
        <span class="grid min-w-0 flex-1 gap-1 break-words whitespace-normal">
          <span class="text-primary text-xs font-medium">{credit.role}</span>
          <span
            class="text-base leading-snug font-semibold underline-offset-4 group-hover:underline"
            >{event ? credit.context : credit.title}</span
          >
          <span class="text-muted-foreground text-xs">{context.join(' · ')}</span>
          {#if credit.start}
            <time class="text-muted-foreground text-xs" datetime={credit.start}
              >{credit.start.slice(0, 16).replace('T', ' ')}</time
            >
          {/if}
        </span>
        <Chevron class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
      </a>
    </li>
  {:else}
    <li class="text-muted-foreground py-4">No appearances yet.</li>
  {/each}
</ul>
