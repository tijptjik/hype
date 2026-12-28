// CLOUDFLARE
import { getPlatformProxy } from 'wrangler'

/**
 * Open an authenticated remote binding session without local persistence or secret files.
 * @param options Explicit operator inventory and optional environment.
 * @returns Remote Worker bindings and the session disposer.
 * @remarks CF 1.4 does not expose remote binding sessions to Node scripts. Keep
 * native D1 sessions and conditional R2 operations until it does.
 */
export async function openRemote<Env>(options: {
  configPath: string
  environment?: string
}): Promise<{ env: Env; dispose: () => Promise<void> }> {
  return getPlatformProxy<Env>({
    ...options,
    remoteBindings: true,
    persist: false,
    envFiles: [],
  })
}
