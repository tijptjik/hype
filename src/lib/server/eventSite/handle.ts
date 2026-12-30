// SVELTE
import { render } from 'svelte/server'
import type { Handle } from '@sveltejs/kit/hooks'
// SITE
import PublicProgramme from './PublicProgramme.svelte'
import css from './site.css?raw'
import { THEMES } from '../../themes/themes'
import { language } from './language'
import SiteDirectory from './SiteDirectory.svelte'
import { directory, programme } from './programme'

// Apply the stored preference before first paint. Without one, follow system changes.
const theme = `
const root=document.documentElement
const languageKey='hype.eventSite.language'
const modes=${JSON.stringify(Object.fromEntries(THEMES.map(t => [t.id, t.mode])))}
const read=key=>{try{return localStorage.getItem(key)}catch{return null}}
const cookie=key=>document.cookie.split('; ').find(item=>item.startsWith(key+'='))?.slice(key.length+1)
const themeKey='hype.eventSite.theme'
const systemDark=matchMedia('(prefers-color-scheme: dark)')
try {
  const stored=read(themeKey)||modes[read('hype-theme')]||modes[cookie('hype-theme')]
  if(stored==='dark'||stored==='light') root.dataset.theme=stored
} catch {}
try {
 const url=new URL(location.href)
 const preferred=read(languageKey)||read('PARAGLIDE_LOCALE')||cookie('PARAGLIDE_LOCALE')
 if(!url.searchParams.has('lang')&&['zh-hant','zh-hans'].includes(preferred)){
  url.searchParams.set('lang',preferred)
  location.replace(url)
 }
} catch {}
`

const controls = `
const preferences=document.querySelector('[data-preferences]')
document.addEventListener('click',event=>{
 if(!preferences.contains(event.target))preferences.open=false
})
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&preferences.open){
   preferences.open=false
   preferences.querySelector('summary').focus()
 }
})
document.addEventListener('focusin',event=>{
 if(!preferences.contains(event.target))preferences.open=false
})
const toggle=document.querySelector('[data-theme-toggle]')
const dark=()=>root.dataset.theme?root.dataset.theme==='dark':systemDark.matches
const sync=()=>toggle.setAttribute('aria-pressed',String(dark()))
sync()
systemDark.addEventListener('change',sync)
toggle.onclick=()=>{
  root.dataset.theme=dark()?'light':'dark'
  sync()
  try {localStorage.setItem(themeKey,root.dataset.theme)} catch {}
}

const languagePicker=document.querySelector('[data-language]')
languagePicker.onchange=()=>{
  const url=new URL(location.href)
  try {localStorage.setItem(languageKey,languagePicker.value)} catch {}
  url.searchParams.set('lang',languagePicker.value)
  location.assign(url)
}
const selector=document.querySelector('select[data-root]')
if(selector) selector.onchange=()=>location.assign(selector.dataset.root+selector.value+selector.dataset.suffix)
for(const button of document.querySelectorAll('[data-time]')) button.onclick=()=>{
  for(const item of document.querySelectorAll('[data-starts]'))
    item.hidden=!!button.dataset.time&&!JSON.parse(item.dataset.starts).includes(button.dataset.time)
  for(const other of document.querySelectorAll('[data-time]')) other.setAttribute('aria-pressed',String(other===button))
}
for(const button of document.querySelectorAll('footer button')) button.onclick=async()=>{
  const value=button.dataset.copy||new URL(button.dataset.link,location.origin).href
  try{await navigator.clipboard.writeText(value);document.querySelector('output').textContent=document.querySelector('output').dataset.copied}
  catch{prompt(document.querySelector('output').dataset.prompt,value)}
}`

/** Serve a self-contained public document before session and hub resolution.
 * @param input SvelteKit request
 * @returns Anonymous document or the existing application response
 */
export const eventSite: Handle = async ({ event, resolve }) => {
  const { hostname, pathname } = event.url
  const prefix = hostname === 'events.hype.hk' ? '' : '/event-preview'
  if (prefix && (!import.meta.env.DEV || !pathname.startsWith(prefix + '/')))
    return resolve(event)
  const path = pathname
    .slice(prefix.length + 1)
    .replace(/\/$/, '')
    .split('/')
  const db = event.locals.platform?.env.DB
  const missing = () =>
    new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } })
  const root = pathname === prefix + '/'
  if (
    !db ||
    !['GET', 'HEAD'].includes(event.request.method) ||
    path.length > 3 ||
    (!root && path.some(p => !/^[a-zA-Z0-9_-]{1,100}$/.test(p)))
  )
    return missing()
  const locale = language(event.url.searchParams.get('lang'))
  if (root) {
    const sites = await directory(db, locale)
    return documentResponse(
      event.request,
      locale,
      render(SiteDirectory, { props: { sites, locale, prefix } }),
    )
  }
  const data = await programme(db, path, locale)
  if (!data) return missing()
  // Never expose inventory material on a custom domain, LAN host or production Worker.
  if (
    import.meta.env.DEV &&
    prefix &&
    ['localhost', '127.0.0.1', '[::1]'].includes(hostname) &&
    data.code === 'eln' &&
    data.template === 'books'
  ) {
    const { localMedia } = await import('./localMedia')
    await Promise.all((data.selected ? [data.selected] : data.stops).map(localMedia))
  }
  return documentResponse(
    event.request,
    locale,
    render(PublicProgramme, { props: { data, prefix } }),
  )
}

/** Wrap either public view with the same isolated preferences and security policy.
 * @param request Anonymous request
 * @param locale Validated language tag
 * @param rendered Server-rendered HTML
 * @returns Non-cacheable document
 */
function documentResponse(
  request: Request,
  locale: string,
  { head, body }: { head: string; body: string },
): Response {
  const nonce = crypto.randomUUID()
  return new Response(
    request.method === 'HEAD'
      ? null
      : `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${head}<script nonce="${nonce}">${theme}</script><style nonce="${nonce}">${css}</style></head><body>${body}<script nonce="${nonce}">${controls}</script></body></html>`,
    {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': `default-src 'none'; img-src 'self' data: https://hype.hk; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'`,
        'Referrer-Policy': 'no-referrer',
      },
    },
  )
}
