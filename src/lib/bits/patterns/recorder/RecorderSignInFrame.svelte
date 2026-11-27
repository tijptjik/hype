<script lang="ts">
// SVELTE
import type { Snippet } from 'svelte'
// ARTWORK
import streets from '../../../fieldResearch/kowloon-city.webp'

let {
  title,
  titleArtwork,
  message = '',
  flyby = false,
  children,
}: {
  title: string
  titleArtwork?: Snippet
  message?: string
  flyby?: boolean
  children: Snippet
} = $props()
</script>

<main
  data-recorder-sign-in
  class="relative isolate grid h-dvh w-full grid-rows-[auto_1fr_auto] overflow-y-auto overscroll-contain text-white"
>
  <div
    aria-hidden="true"
    class="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
  >
    <img
      src={streets}
      alt=""
      fetchpriority="high"
      class:flyby
      class="size-full object-cover"
    >
  </div>

  {#if titleArtwork}
    <div
      aria-hidden="true"
      class="pointer-events-none absolute inset-0 overflow-hidden [--echo:min(45dvh,90vw,34rem)] [--lead:min(61dvh,118vw,48rem)]"
    >
      <div
        class="absolute top-[calc(5.5rem+env(safe-area-inset-top))] left-[max(0.5rem,env(safe-area-inset-left))] grid h-(--lead) w-[calc(var(--lead)*50/326)] place-content-center text-[#fff1f5]"
      >
        <div class="w-(--lead) -rotate-90">{@render titleArtwork()}</div>
      </div>
      <div
        class="absolute right-[max(0.5rem,env(safe-area-inset-right))] bottom-[max(21dvh,8rem)] grid h-(--echo) w-[calc(var(--echo)*50/326)] place-content-center text-[#ff78af]"
      >
        <div class="w-(--echo) rotate-90">{@render titleArtwork()}</div>
      </div>
    </div>
  {/if}

  <header
    class="relative flex justify-end pt-[calc(1rem+env(safe-area-inset-top))] pr-[max(1.5rem,env(safe-area-inset-right))]"
  >
    <p
      lang="zh-Hant"
      class="m-0 text-[clamp(2rem,8.5vw,2.625rem)] leading-none font-black tracking-[0.04em] text-[#ff9fc7] [text-shadow:0_2px_12px_#211326,0_1px_2px_#211326]"
    >
      九龍城
    </p>
  </header>

  <section
    class="relative col-start-1 row-start-3 mx-auto grid w-full max-w-96 gap-3 px-6 pb-[calc(1rem+env(safe-area-inset-bottom))] text-center"
  >
    <h1
      class={titleArtwork
        ? 'sr-only'
        : 'text-4xl leading-none font-semibold tracking-tight text-balance drop-shadow-md'}
    >
      {title}
    </h1>
    {#if message}
      <p
        role="status"
        class="m-0 justify-self-center rounded-lg bg-[#292334]/95 px-3 py-2 text-sm leading-snug text-white"
      >
        {message}
      </p>
    {/if}
    {@render children()}
  </section>
</main>

<style>
@media (prefers-reduced-motion: no-preference) {
  img.flyby {
    animation: fly-over-kowloon 24s ease-in-out infinite alternate;
  }
  @keyframes fly-over-kowloon {
    from {
      transform: scale(1.35) translate(-5%, 3%) rotate(-2deg);
    }
    to {
      transform: scale(1.22) translate(5%, -2%) rotate(1deg);
    }
  }
}
</style>
