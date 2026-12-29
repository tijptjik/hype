<script lang="ts">
// SITE
import SiteHeader from './SiteHeader.svelte'
import { labels, type Language } from './language'
import type { directory } from './programme'
let {
  sites,
  locale,
  prefix,
}: { sites: Awaited<ReturnType<typeof directory>>; locale: Language; prefix: string } =
  $props()
const t = $derived(labels(locale))
const suffix = $derived(locale === 'en' ? '' : '?lang=' + locale)
const date = $derived(
  new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale, {
    dateStyle: 'full',
    timeZone: 'UTC',
  }),
)
</script>
<svelte:head>
  <title>Hype · {t('Events')}</title>
  <link rel="canonical" href="https://events.hype.hk/">
</svelte:head>
<SiteHeader {locale} {prefix} {suffix} caption={t('Event directory')} />
<main>
  <div class="mast">
    <h1>{t('Events')}</h1>
    <sup>{sites.length}</sup>
  </div>
  {#each sites as site (site.siteCode)}
    <a data-site href={prefix + '/' + site.siteCode + suffix}>
      <small>{date.format(new Date(site.start.slice(0, 10)))}</small>
      <h2>{site.title}</h2>
      {#if site.intro}
        <p>{site.intro}</p>
      {/if}
      <strong>{t('View programme')} ↗</strong>
    </a>
  {:else}
    <p>{t('No public events')}</p>
  {/each}
</main>
