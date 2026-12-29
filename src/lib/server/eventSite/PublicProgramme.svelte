<script lang="ts">
// SVELTE
import { untrack } from 'svelte'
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
    <span>{e.zone}</span>
    <span>Admission · {e.admission || 'Not specified'}</span>
    {#if e.venue}
      <span>{e.venue}</span>
    {/if}
  </div>
  {#if selected}
    <a class="back" href={prefix + base}>← Full programme</a>
    <article>
      <div>
        <small>{selected.country || 'Programme'}</small>
        <h2>{selected.title}</h2>
        {#if selected.author}
          <em>by {selected.author}</em>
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
          <h3>Read by {selected.reader}</h3>
        {/if}
        {#if selected.bio}
          <p>{selected.bio}</p>
        {/if}
      </div>
      <aside>
        {#if selected.venue}
          <small>Venue</small>
          <h3>{selected.venue}</h3>
          <a
            href={'https://www.google.com/maps/search/?api=1&query=' +
              encodeURIComponent(selected.venue)}
            >Open map ↗</a
          >
        {/if}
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
            <a href={prefix + base + '/' + s.slug}>{s.country}</a>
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
              {s.country || 'Programme'} ↗</small
            >
            <h3>{s.title}</h3>
            {#if s.author}
              <em>{s.author}</em>
            {/if}
            {#if s.reader}
              <p>Read by {s.reader}</p>
            {/if}
            <div>
              {s.venue}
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
