<script lang="ts">
// SVELTE
import { untrack } from 'svelte'
// FEATURES
import { countryFlagCodes } from '../../features/countryFlags'
// TYPES
import type { programme } from './programme'
let {
  data,
  prefix,
}: { data: NonNullable<Awaited<ReturnType<typeof programme>>>; prefix: string } =
  $props()
const { edition: e, stops, selected, base, code, years } = untrack(() => data)
const date = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'full',
  timeZone: 'UTC',
}).format(new Date(e.start.slice(0, 10)))
const archived =
  e.end.slice(0, 10) <
  new Intl.DateTimeFormat('sv-SE', { timeZone: e.zone || 'Asia/Hong_Kong' }).format(
    new Date(),
  )
const listing = selected ? '/' + selected.slug : ''
const link = untrack(() => prefix) + base + listing
const times = [...new Set(stops.flatMap(s => s.times))].sort()
const title = selected?.title || e.title
const books = stops.some(s => s.author || s.reader)
const text = [
  e.title,
  date,
  selected?.country,
  selected?.title,
  selected?.author && 'By ' + selected.author,
  selected?.reader && 'Read by ' + selected.reader,
  selected?.bio,
  selected?.venue,
  selected?.map,
  selected?.times.join(' · '),
  e.admission,
]
  .filter(Boolean)
  .join('\n')
</script>

<svelte:head>
  <title>{title} · {e.year && !title.endsWith(e.year) ? e.year : 'Hype'}</title>
  <link rel="canonical" href={'https://events.hype.hk' + base + listing}>
  <meta name="description" content={selected?.synopsis || e.intro || title}>
</svelte:head>
{#snippet country(name: string)}
  {#each countryFlagCodes(name) as code (code)}
    <img
      src={'/flags/' + code + '.svg'}
      width="22"
      height="22"
      alt=""
      aria-hidden="true"
    >
  {/each}
  {name}
{/snippet}
<header>
  <a href={prefix + base}>HYPE <span> / Events</span></a>
  <span>{archived ? 'Archive' : 'Programme'} · {e.year || e.start.slice(0, 4)}</span>
</header>
<main>
  <div class="mast">
    <h1><a href={prefix + base}>{e.title}</a></h1>
    {#if years.length > 1}
      <label
        >Edition
        <select aria-label="Edition" data-root={prefix + '/' + code + '/'}>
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
        {e.end.slice(0, 10) !== e.start.slice(0, 10) ? e.end.slice(0, 10) : ''}
        {e.end.slice(11, 16)}</span
      >
    {/if}
    <span>{e.admission || 'Admission · Not specified'}</span>
    {#if e.venue}
      <span>{e.venue}</span>
    {/if}
  </div>
  {#if selected}
    <a class="back" href={prefix + base}>← Full programme</a>
    <article>
      <div>
        <small>{@render country(selected.country || 'Programme')}</small>
        {#if selected.cover}
          <img src={selected.cover} alt={'Cover of ' + selected.title} decoding="async">
        {/if}
        <h2>{selected.title}</h2>
        {#if selected.author}
          <em>by {selected.author}</em>
        {/if}
        {#if selected.publicationDate}
          <p>Published {selected.publicationDate}</p>
        {/if}
        {#if selected.host}
          <p>Hosted by {selected.host}</p>
        {/if}
        {#if selected.awards.length}
          <h3>Awards</h3>
          <ul>
            {#each selected.awards as award}
              <li>{award}</li>
            {/each}
          </ul>
        {/if}
        {#if selected.synopsis}
          <p>{selected.synopsis}</p>
        {/if}
        {#if selected.authorBio}
          <details>
            <summary>About the author</summary>
            <p>{selected.authorBio}</p>
          </details>
        {/if}
        {#if selected.reader}
          <h3>
            {#if selected.portrait}
              <img
                src={selected.portrait}
                alt={'Portrait of ' + selected.reader}
                decoding="async"
              >
            {/if}
            Read by {selected.reader}
          </h3>
        {/if}
        {#if selected.performer?.name.en}
          <h3>Performed by {selected.performer.name.en}</h3>
          <p>{selected.performer.bio.en || ''}</p>
        {/if}
        {#each [selected.writer, selected.readerCredit, selected.performer] as credit}
          {#if credit?.name.en}
            {#if credit.title.en}
              <p>{credit.name.en} · {credit.title.en}</p>
            {/if}
            {#if credit.portrait && credit !== selected.readerCredit}
              <img
                src={'https://hype.hk/api/images/revisions/' +
                  encodeURIComponent(credit.portrait) +
                  '?t=c_fill,h_256,w_256'}
                alt={'Portrait of ' + credit.name.en}
              >
            {/if}
            {#each credit.socials as social (social.key)}
              <p>
                <a href={social.url} rel="noopener noreferrer"
                  >{credit.name.en} · {social.key} ↗</a
                >
              </p>
            {/each}
          {/if}
        {/each}
        {#if selected.bio}
          <p>{selected.bio}</p>
        {/if}
        {#if selected.sources.length}
          <h3>Edition sources</h3>
          <ul>
            {#each selected.sources as link (link.id)}
              <li><a href={link.url} rel="noopener noreferrer">{link.label} ↗</a></li>
            {/each}
          </ul>
        {/if}
      </div>
      <aside>
        {#if selected.venue}
          <small>Venue</small>
          <h3>{selected.venue}</h3>
        {:else if books}
          <p>Venue to be confirmed</p>
        {/if}
        <a href={selected.map}>Open on Hype ↗</a>
        {#if selected.times.length}
          <h3>{books ? 'Reading times' : 'Times'}</h3>
          <div class="times">
            {#each selected.times as time}
              <time>{time}</time>
            {/each}
          </div>
        {/if}
      </aside>
    </article>
  {:else}
    <section>
      <div>
        {#if e.intro}
          <p>{e.intro}</p>
        {/if}
        {#if stops.length}
          <a class="cta" href="#programme"
            >{books ? 'Explore books' : 'Explore programme'} ↓</a
          >
        {/if}
      </div>
      <div aria-hidden="true" class="print"><i></i><i></i><i></i><i></i><i></i></div>
    </section>
    {#if stops.some(s => s.country)}
      <nav aria-label="Participating countries">
        <small>Participating countries</small>
        {#each stops as s (s.slug)}
          {#if s.country}
            <a href={prefix + base + '/' + s.slug}>{@render country(s.country)}</a>
          {/if}
        {/each}
      </nav>
    {/if}
    {#if stops.length}
      <h2 id="programme">{books ? 'Books' : 'Programme'} <sup>{stops.length}</sup></h2>
      {#if times.length}
        <div class="times">
          <small>Filter by time</small
          ><button type="button" aria-pressed="true" data-time="">All</button>
          {#each times as time}
            <button type="button" aria-pressed="false" data-time={time}>{time}</button>
          {/each}
        </div>
      {/if}
      <div class="grid">
        {#each stops as s, index (s.slug)}
          <a
            class="book"
            href={prefix + base + '/' + s.slug}
            data-starts={JSON.stringify(s.times)}
          >
            <small
              >{String(index + 1).padStart(2, '0')} /
              {@render country(s.country || 'Programme')} ↗</small
            >
            {#if s.cover}
              <img src={s.cover} alt={'Cover of ' + s.title} decoding="async">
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
                    alt={'Portrait of ' + s.reader}
                    decoding="async"
                  >
                {/if}
                Read by {s.reader}
              </p>
            {/if}
            <div>
              {s.venue || (books ? 'Venue to be confirmed' : '')}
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
      <button type="button" data-copy={text}>Copy listing</button>
    {/if}
    <button type="button" data-link={link}>Copy permanent link</button>
    <a href={link}>Permalink ↗</a>
    <output aria-live="polite"></output>
  </footer>
</main>
