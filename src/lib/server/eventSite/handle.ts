// SVELTE
import { render } from 'svelte/server'
import type { Handle } from '@sveltejs/kit'
// SITE
import PublicProgramme from './PublicProgramme.svelte'
import css from './site.css?raw'
import { programme } from './programme'

const controls = `
const selector=document.querySelector('select')
if(selector) selector.onchange=()=>location.assign(selector.dataset.root+selector.value)
for(const button of document.querySelectorAll('[data-time]')) button.onclick=()=>{
  for(const item of document.querySelectorAll('[data-starts]'))
    item.hidden=!!button.dataset.time&&!JSON.parse(item.dataset.starts).includes(button.dataset.time)
  for(const other of document.querySelectorAll('[data-time]')) other.setAttribute('aria-pressed',String(other===button))
}
for(const button of document.querySelectorAll('footer button')) button.onclick=async()=>{
  const value=button.dataset.copy||new URL(button.dataset.link,location.origin).href
  try{await navigator.clipboard.writeText(value);document.querySelector('output').textContent='Copied'}
  catch{prompt('Copy this text',value)}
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
  if (
    !db ||
    !['GET', 'HEAD'].includes(event.request.method) ||
    path.length > 3 ||
    path.some(p => !/^[a-zA-Z0-9_-]{1,100}$/.test(p))
  )
    return missing()
  const data = await programme(db, path)
  if (!data) return missing()
  // Never expose inventory material on a custom domain, LAN host or production Worker.
  if (
    import.meta.env.DEV &&
    prefix &&
    ['localhost', '127.0.0.1', '[::1]'].includes(hostname) &&
    data.code === 'eln'
  ) {
    const { localMedia } = await import('./localMedia')
    await Promise.all((data.selected ? [data.selected] : data.stops).map(localMedia))
  }
  const { head, body } = render(PublicProgramme, { props: { data, prefix } })
  const nonce = crypto.randomUUID()
  return new Response(
    event.request.method === 'HEAD'
      ? null
      : `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${head}<style nonce="${nonce}">${css}</style></head><body>${body}<script nonce="${nonce}">${controls}</script></body></html>`,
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
