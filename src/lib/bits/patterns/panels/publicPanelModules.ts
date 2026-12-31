/**
 * Share a module across intent, background work and opening.
 * @param load - Dynamic module import.
 * @returns Loader that permits another attempt after a failure.
 */
export function sharedImport<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | undefined
  return () => {
    pending ??= load().catch(error => {
      pending = undefined
      throw error
    })
    return pending
  }
}

/**
 * Yield between speculative loads without blocking later panels on a slow response.
 * @param loads - Loaders in menu priority order.
 * @returns Cleanup for the outstanding idle callback or fallback timer.
 */
export function schedulePanelPreloads(
  loads: Array<() => Promise<unknown>>,
): () => void {
  let cancel = () => {}
  let index = 0
  function schedule(): void {
    if (index >= loads.length) return
    const run = () => {
      void loads[index++]().catch(() => {})
      schedule()
    }
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(run, { timeout: 400 })
      cancel = () => window.cancelIdleCallback(id)
    } else {
      const id = window.setTimeout(run, 80)
      cancel = () => window.clearTimeout(id)
    }
  }
  schedule()
  return () => cancel()
}

// Menu intent and opening share each dynamic module without mounting its contents.
export const publicPanelModules = {
  navigation: sharedImport(
    () => import('#lib/bits/patterns/navigationPanel/NavigationPanel.svelte'),
  ),
  profile: sharedImport(
    () => import('#lib/bits/patterns/profilePanel/ProfilePanel.svelte'),
  ),
  station: sharedImport(() => import('#lib/bits/patterns/station/StationPanel.svelte')),
  prisms: sharedImport(
    () => import('#lib/bits/patterns/resourcePanel/ResourcePanel.svelte'),
  ),
  stars: sharedImport(() => import('#lib/bits/patterns/starsPanel/StarsPanel.svelte')),
  hub: sharedImport(() => import('#lib/bits/patterns/hubPanel/HubPanel.svelte')),
  filters: sharedImport(
    () => import('#lib/bits/patterns/filtersPanel/FiltersPanel.svelte'),
  ),
  settings: sharedImport(
    () => import('#lib/bits/patterns/settingsPanel/SettingsPanel.svelte'),
  ),
}
