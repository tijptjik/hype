<script lang="ts">
// SVELTE
import { untrack } from 'svelte'
// SITE
import SiteHeader from './SiteHeader.svelte'
import { labels } from './language'
// FEATURES
import { creditName } from '../../people/honorific'
import { countryFlagCodes } from '../../features/countryFlags'
// TYPES
import type { programme } from './programme'
let {
  data,
  prefix,
}: { data: NonNullable<Awaited<ReturnType<typeof programme>>>; prefix: string } =
  $props()
const { locale, edition: e, stops, selected, base, code, years } = untrack(() => data)
const t = labels(locale)
const suffix = locale === 'en' ? '' : '?lang=' + locale
const regions = new Intl.DisplayNames([locale], { type: 'region' })
const countryName = (name: string, original?: string): string => {
  if (locale === 'en' || name !== original) return name
  const codes = countryFlagCodes(name)
  return codes.length
    ? codes.map(code => regions.of(code.toUpperCase())).join('、')
    : name
}
const localized = (values?: Record<string, string>) =>
  values?.[locale]?.trim() ?? values?.en
const admission = e.admission === 'Free admission' ? t('Free admission') : e.admission
const formatDate = (raw: string): string =>
  new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale, {
    dateStyle: 'full',
    timeZone: 'UTC',
  }).format(new Date(raw.slice(0, 10)))
const date = formatDate(e.start)
const publication = (raw: string) =>
  locale === 'en'
    ? raw
    : raw.replace(
        /^(\d{4})(?:-(\d\d))?(?:-(\d\d))?$/,
        (_, y, m, d) =>
          y + '年' + (m ? Number(m) + '月' : '') + (d ? Number(d) + '日' : ''),
      )
const archived =
  e.end.slice(0, 10) <
  new Intl.DateTimeFormat('sv-SE', { timeZone: e.zone || 'Asia/Hong_Kong' }).format(
    new Date(),
  )
const listing = selected ? '/' + selected.slug : ''
const link = untrack(() => prefix) + base + listing + suffix
const times = [...new Set(stops.flatMap(s => s.times))].sort()
const title = selected?.title || e.title
const books = untrack(() => data.template === 'books')
const text = [
  e.title,
  date,
  selected?.country && countryName(selected.country, selected.originalCountry),
  selected?.title,
  selected?.author && t('By') + ' ' + selected.author,
  selected?.reader && t('Read by') + ' ' + selected.reader,
  selected?.bio,
  selected?.venue,
  selected?.map,
  selected?.times.join(' · '),
  admission,
]
  .filter(Boolean)
  .join('\n')
</script>

<svelte:head>
  <title>{title} · {e.year && !title.endsWith(e.year) ? e.year : 'Hype'}</title>
  <link rel="canonical" href={'https://events.hype.hk' + base + listing}>
  <meta name="description" content={selected?.synopsis || e.intro || title}>
</svelte:head>
{#snippet country(name: string, original?: string)}
  {#each countryFlagCodes(original || name) as code (code)}
    <img
      src={'/flags/' + code + '.svg'}
      width="22"
      height="22"
      alt=""
      aria-hidden="true"
    >
  {/each}
  {countryName(name, original)}
{/snippet}
<SiteHeader
  {locale}
  {prefix}
  {suffix}
  caption={(archived ? t('Archive') : t('Programme')) +
    ' · ' +
    (e.year || e.start.slice(0, 4))}
/>
<main data-template={books ? 'books' : 'general'}>
  <div class="mast">
    <h1><a href={prefix + base + suffix}>{e.title}</a></h1>
    {#if years.length > 1}
      <label
        >{t('Edition')}
        <select
          aria-label={t('Edition')}
          data-suffix={suffix}
          data-root={prefix + '/' + code + '/'}
        >
          {#each years as year (year)}
            <option selected={e.year === year}>{year}</option>
          {/each}
        </select>
      </label>
    {/if}
  </div>
  <div class="facts">
    <strong>{date}</strong>
    {#if e.start.length > 10 && e.start.slice(11, 16) !== '00:00'}
      <span
        >{e.start.slice(11, 16)} –
        {e.end.slice(0, 10) !== e.start.slice(0, 10) ? formatDate(e.end) : ''}
        {e.end.slice(11, 16)}</span
      >
    {/if}
    <span>{admission || t('Admission · Not specified')}</span>
    {#if e.venue}
      <span>{e.venue}</span>
    {/if}
  </div>
  {#if selected}
    <a class="back" href={prefix + base + suffix}>← {t('Full programme')}</a>
    <article>
      <div>
        <small
          >{@render country(
            selected.country || t('Programme'),
            selected.originalCountry,
          )}</small
        >
        {#if selected.cover}
          <img
            src={selected.cover}
            alt={t('Cover of') + ' ' + selected.title}
            decoding="async"
          >
        {/if}
        <h2>{selected.title}</h2>
        {#if selected.author}
          <em>{t('By')} {selected.author}</em>
        {/if}
        {#if selected.hardcover}
          <p>
            <a href={selected.hardcover.url} rel="noreferrer"
              >{selected.hardcover.label}</a
            >
          </p>
        {/if}
        {#if selected.bookazine}
          <p>
            <a href={selected.bookazine.url} rel="noreferrer"
              >{selected.bookazine.label}</a
            >
          </p>
        {/if}
        {#if selected.publicationDate}
          <p>{t('Published')} {publication(selected.publicationDate)}</p>
        {/if}
        {#if selected.host}
          <p>{t('Hosted by')} {selected.host}</p>
        {/if}
        {#if selected.awards.length}
          <h3>{t('Awards')}</h3>
          <ul>
            {#each selected.awards as award}
              <li>{award}</li>
            {/each}
          </ul>
        {/if}
        {#if selected.synopsis}
          <p>{selected.synopsis}</p>
        {/if}
        {#if selected.people.translator?.rows.length}
          <p>
            {t('Translated by')}
            {selected.people.translator.rows
              .map(v => creditName(v, locale))
              .filter(Boolean)
              .join(', ')}
          </p>
        {/if}
        {#if selected.authorBio}
          <details>
            <summary>{t('About the author')}</summary>
            <p>{selected.authorBio}</p>
          </details>
        {/if}
        {#if selected.reader}
          <h3>
            {#if selected.portrait}
              <img
                src={selected.portrait}
                alt={t('Portrait of') + ' ' + selected.reader}
                decoding="async"
              >
            {/if}
            {t('Read by')} {selected.reader}
          </h3>
        {/if}
        {#if selected.performer && creditName(selected.performer, locale)}
          <h3>{t('Performed by')} {creditName(selected.performer, locale)}</h3>
          <p>{localized(selected.performer.bio) || ''}</p>
        {/if}
        {#each [selected.writer, selected.readerCredit, selected.performer] as credit}
          {#if credit && creditName(credit, locale)}
            {#if credit.portrait && credit !== selected.readerCredit}
              <img
                src={(prefix
                  ? '/api/images/revisions/'
                  : 'https://hype.hk/api/images/revisions/') +
                  encodeURIComponent(credit.portrait) +
                  '?t=c_fill,h_256,w_256'}
                alt={t('Portrait of') + ' ' + creditName(credit, locale)}
              >
            {/if}
            {#each credit.socials as social, index (index)}
              <p>
                <a href={social.url} rel="noopener noreferrer"
                  >{creditName(credit, locale)} ·
                  {social.key === 'professionalProfile'
                    ? t('Professional profile')
                    : social.key}
                  ↗</a
                >
              </p>
            {/each}
          {/if}
        {/each}
        {#if selected.bio}
          <p>{selected.bio}</p>
        {/if}
        {#if selected.sources.length}
          <h3>{t('Edition sources')}</h3>
          <ul>
            {#each selected.sources as link (link.id)}
              <li><a href={link.url} rel="noopener noreferrer">{link.label} ↗</a></li>
            {/each}
          </ul>
        {/if}
      </div>
      <aside>
        {#if selected.venue}
          <small>{t('Venue')}</small>
          <h3>{selected.venue}</h3>
        {:else if books}
          <p>{t('Venue to be confirmed')}</p>
        {/if}
        <a href={selected.map}>{t('Open on Hype')} ↗</a>
        {#if selected.times.length}
          <h3>{books ? t('Reading times') : t('Times')}</h3>
          <div class="times">
            {#each selected.times as time}
              {@const reading = selected.readings.find(row => row.time === time)}
              {@const names = (
                reading?.people.performer ?? reading?.people.reader
              )?.rows
                .map(person => creditName(person, locale))
                .filter(Boolean)
                .join(', ')}
              <time
                >{time}{names && names !== selected.reader ? ' · ' + names : ''}</time
              >
            {/each}
          </div>
        {/if}
      </aside>
    </article>
  {:else}
    <section>
      <div>
        {#if e.artworkRevisionId}
          <img
            src={(prefix
              ? '/api/images/revisions/'
              : 'https://hype.hk/api/images/revisions/') +
              encodeURIComponent(e.artworkRevisionId) +
              '?t=c_fit,h_1024,w_1024'}
            alt={e.title}
          >
        {/if}
        {#if e.intro}
          <p>{e.intro}</p>
        {/if}
        {#if stops.length}
          <a class="cta" href="#programme"
            >{books ? t('Explore books') : t('Explore programme')} ↓</a
          >
        {/if}
      </div>
      <div aria-hidden="true" class="print"><i></i><i></i><i></i><i></i><i></i></div>
    </section>
    {#if stops.some(s => s.country)}
      <nav aria-label={t('Participating countries')}>
        <small>{t('Participating countries')}</small>
        {#each stops as s (s.slug)}
          {#if s.country}
            <a href={prefix + base + '/' + s.slug + suffix}
              >{@render country(s.country, s.originalCountry)}</a
            >
          {/if}
        {/each}
      </nav>
    {/if}
    {#if stops.length}
      <h2 id="programme">
        {books ? t('Books') : t('Programme')} <sup>{stops.length}</sup>
      </h2>
      {#if times.length}
        <div class="times">
          <small>{t('Filter by time')}</small
          ><button type="button" aria-pressed="true" data-time="">{t('All')}</button>
          {#each times as time}
            <button type="button" aria-pressed="false" data-time={time}>{time}</button>
          {/each}
        </div>
      {/if}
      <div class="grid">
        {#each stops as s, index (s.slug)}
          <a
            class="book"
            href={prefix + base + '/' + s.slug + suffix}
            data-starts={JSON.stringify(s.times)}
          >
            <small
              >{String(index + 1).padStart(2, '0')} /
              {@render country(s.country || t('Programme'), s.originalCountry)} ↗</small
            >
            {#if s.cover}
              <img src={s.cover} alt={t('Cover of') + ' ' + s.title} decoding="async">
            {/if}
            <h3>{s.title}</h3>
            {#if s.author}
              <em>{s.author}</em>
            {/if}
            {#if s.reader}
              <p>
                {#if s.portrait}
                  <img
                    src={s.portrait}
                    alt={t('Portrait of') + ' ' + s.reader}
                    decoding="async"
                  >
                {/if}
                {t('Read by')} {s.reader}
              </p>
            {/if}
            <div>
              {s.venue || (books ? t('Venue to be confirmed') : '')}
              {#if s.times.length}
                <strong
                  >{s.times[0]}{s.times.length > 1
                    ? ' – ' + s.times.at(-1)
                    : ''}</strong
                >
              {/if}
            </div>
          </a>
        {/each}
      </div>
    {/if}
  {/if}
  <footer>
    {#if selected}
      <button type="button" data-copy={text}>{t('Copy listing')}</button>
    {/if}
    <button type="button" data-link={link}>{t('Copy permanent link')}</button>
    <a href={link}>{t('Permalink')} ↗</a>
    <output
      aria-live="polite"
      data-copied={t('Copied')}
      data-prompt={t('Copy this text')}
    ></output>
  </footer>
</main>
