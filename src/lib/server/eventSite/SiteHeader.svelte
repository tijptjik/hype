<script lang="ts">
// SITE
import { languages, labels, type Language } from './language'
let {
  locale,
  caption,
  prefix,
  suffix,
}: { locale: Language; caption: string; prefix: string; suffix: string } = $props()
const t = $derived(labels(locale))
</script>
<header>
  <a href={prefix + '/' + suffix}>HYPE <span> / {t('Events')}</span></a>
  <span>{caption}</span>
  <details data-preferences>
    <summary aria-label={t('Preferences')} title={t('Preferences')}>
      <svg
        aria-hidden="true"
        width="23"
        height="23"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
      >
        <path d="M3 6h5m4 0h9M3 12h11m4 0h3M3 18h3m4 0h11" />
        <circle cx="10" cy="6" r="2" />
        <circle cx="16" cy="12" r="2" />
        <circle cx="8" cy="18" r="2" />
      </svg>
    </summary>
    <div>
      <label
        >{t('Language')}
        <select aria-label={t('Language')} data-language>
          {#each Object.entries(languages) as [tag, label]}
            <option lang={tag} selected={locale === tag} value={tag}>{label}</option>
          {/each}
        </select></label
      >
      <button type="button" aria-pressed="false" data-theme-toggle>
        {t('Dark mode')}
      </button>
    </div>
  </details>
</header>
