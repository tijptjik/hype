// NODE
import { existsSync, mkdirSync, readlinkSync, symlinkSync, unlinkSync } from 'node:fs'
import { resolve } from 'node:path'
// TYPES
import type { Plugin } from 'vite'

/**
 * Point an adapter-owned path at the existing local resource without copying it.
 * @param path - Link inside the per-server generated directory.
 * @param target - Absolute source path, or undefined to remove a stale link.
 * @returns Nothing. Refuses to overwrite ordinary files or directories.
 */
function linkResource(path: string, target?: string): void {
  try {
    if (readlinkSync(path) === target) return
    unlinkSync(path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  if (target) symlinkSync(target, path)
}

/**
 * Keep Wrangler's existing dev secrets and exact proxy state path with adapter 10.
 * @param outDir - Process-owned SvelteKit output directory.
 * @param state - Optional final storage directory used by the persona seeder.
 * @returns A dev-only plugin running before SvelteKit opens the platform proxy.
 */
export function localCloudflareResources(outDir: string, state?: string): Plugin {
  return {
    name: 'hype-local-cloudflare-resources',
    enforce: 'pre',
    apply: 'serve',
    configureServer() {
      if (process.env.SVELTE_ADAPTER === 'static') return
      const directory = resolve(outDir, 'cloudflare')
      mkdirSync(directory, { recursive: true })
      // Wrangler looks beside the generated configuration. Never copy secret values.
      const stage = process.env.CLOUDFLARE_ENV
      const vars = stage ? `.dev.vars.${stage}` : '.dev.vars'
      linkResource(
        resolve(directory, '.dev.vars'),
        existsSync(vars) ? resolve(vars) : undefined,
      )
      // The adapter appends v3, whereas getPlatformProxy takes the final directory.
      if (state) {
        const parent = resolve(outDir, 'persona-state')
        mkdirSync(parent, { recursive: true })
        linkResource(resolve(parent, 'v3'), resolve(state))
      }
    },
  }
}
