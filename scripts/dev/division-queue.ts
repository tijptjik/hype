// BUN
import { Database } from 'bun:sqlite'
// CLOUDFLARE
import { d1Target } from '../cloud/d1'
import { localDatabase } from '../cloud/d1-files'
// SERVICES
import { refreshDivisions } from '../../workers/division-refresh/src/refresh'
import { divisionDatabase } from './division-database'

/**
 * Consume bounded batches of due jobs only, using the current local release.
 * @param state - Local adapter persistence directory including v3.
 * @param env - Development settings. Never log credentials or send them off-host.
 * @returns Nothing once the current queue is drained or the tick budget is spent.
 */
export async function drainLocalJobs(
  state: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  const path = localDatabase(d1Target('local'), state)
  const sqlite = new Database(path, { readwrite: true, create: false, strict: true })
  try {
    sqlite.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=2000')
    const due = sqlite.query(
      'SELECT 1 FROM featureDivisionJob WHERE retryAt<=? LIMIT 1',
    )
    if (!due.get(Date.now())) return
    const token = env.SAANSEOI_API_KEY || env.VITE_SAANSEOI_API_KEY
    const url = new URL(env.SAANSEOI_BASE_URL || 'http://api.atlas.localhost')
    if (
      !token ||
      !['http:', 'https:'].includes(url.protocol) ||
      !['api.atlas.localhost', 'localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    )
      throw new Error('Local Atlas configuration required')
    const db = divisionDatabase(sqlite)
    // Avoid retrying failed jobs indefinitely or monopolizing a large imported queue.
    const started = Date.now()
    for (let batch = 0; batch < 10 && due.get(started); batch++) {
      if (Date.now() - started >= 60_000) break
      const phase = await refreshDivisions(
        db,
        { baseUrl: url.origin, token },
        Date.now(),
        { jobsOnly: true },
      )
      if (phase !== 'idle') break
    }
    if (sqlite.query('SELECT 1 FROM featureDivisionJob LIMIT 1').get())
      console.warn('[divisions] Jobs pending. Will check again in five minutes.')
  } finally {
    sqlite.close()
  }
}

/**
 * @param run - One bounded local queue check.
 * @param interval - Delay after completion in milliseconds.
 * @returns A cancellation callback that prevents any later checks.
 */
export function pollDivisions(
  run: () => Promise<void>,
  interval = 300_000,
): () => void {
  let stopped = false
  let timer: ReturnType<typeof setTimeout>
  const tick = async (): Promise<void> => {
    try {
      await run()
    } catch {
      console.warn(
        '[divisions] Check local D1 migrations and Atlas settings. Retrying in five minutes.',
      )
    }
    if (!stopped) timer = setTimeout(tick, interval)
  }
  void tick()
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}

if (import.meta.main) pollDivisions(() => drainLocalJobs(process.argv[2]))
