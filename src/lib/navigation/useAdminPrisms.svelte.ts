// SVELTE
import { untrack } from 'svelte'
import { afterNavigate, replaceState } from '$app/navigation'
import { page, navigating } from '$app/state'
// API
import { getPinnedResource } from '#lib/api/resources.remote.js'
// NAVIGATION
import { adminPrisms, adminPrismUrl, resolveAdminPrisms } from './adminPrisms'
// TYPES
import type { ResourceViewCtx } from '#lib/context/resourceView.svelte.js'

/** Synchronize only the root admin panel, leaving scoped indexes and public maps independent.
 * @param view Shared admin resource view
 * @param active True after authentication and account initialization
 * @returns Bootstrap and retry state for the admin shell
 */
export function useAdminPrisms(
  view: ResourceViewCtx,
  active: () => boolean,
): { readonly ready: boolean; readonly failed: boolean; retry: () => void } {
  let destination = $state.raw<{ history: boolean } | null>(null)
  let validated = $state<string | null>(null)
  let failed = $state(false)
  let writing = $state(false)
  const scope = $derived(active() ? view.resources.scopeKey : null)
  const ready = $derived(!!scope && validated === scope)
  // A normal index link inherits the current panel. Back/forward restores even an empty entry.
  afterNavigate(({ type, to }) => {
    if (!to || !/^\/admin(?:\/|$)/.test(to.url.pathname)) return
    destination = { history: type === 'popstate' }
  })
  $effect.pre(() => {
    const target = destination
    const current = scope
    if (!target || !current) {
      validated = null
      return
    }
    // Shallow writes leave page.url pointing at the original page. Read the visible
    // address again on role changes and history traversal, without tracking our own writes.
    const requested = adminPrisms(untrack(() => page.shallow?.url ?? page.url))
    const existing = untrack(() => JSON.stringify(view.scope.prisms))
    const sameScope = untrack(() => validated === current)
    failed = false
    if (!requested) {
      if (!sameScope || target.history)
        view.scope.prisms = { organisation: [], project: [], layer: [] }
      validated = current
      return
    }
    if (sameScope && JSON.stringify(requested) === existing) return
    // Block initial index queries until all off-page pins have passed the same panel authorization.
    validated = null
    if (!sameScope) view.scope.prisms = { organisation: [], project: [], layer: [] }
    let stale = false
    const meta = view.resources.queryMeta
    void resolveAdminPrisms(
      requested,
      async (type, id) => (await getPinnedResource({ type, id, meta }))?.id === id,
    )
      .then(selection => {
        if (stale || current !== scope) return
        view.scope.prisms = selection
        validated = current
      })
      .catch(() => {
        if (!stale && current === scope) failed = true
      })
    return () => {
      stale = true
    }
  })
  // Shallow replacement keeps the current focus, page state and history position. Serialize
  // rapid changes so a previous write cannot replace a newer selection.
  $effect(() => {
    if (!ready || writing || navigating.to) return
    const url = page.shallow?.url ?? page.url
    if (!/^\/admin(?:\/|$)/.test(url.pathname)) return
    const next = adminPrismUrl(url, view.scope.prisms)
    if (next.href === url.href) return
    writing = true
    void replaceState(next, page.state)
      .catch(() => {
        failed = true
        validated = null
      })
      .finally(() => {
        writing = false
      })
  })
  return {
    get ready() {
      return ready
    },
    get failed() {
      return failed
    },
    retry() {
      if (destination) destination = { ...destination }
    },
  }
}
