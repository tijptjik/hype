// NODE
import { createHash } from 'node:crypto'
import {
  createReadStream,
  createWriteStream,
  existsSync,
  linkSync,
  mkdtempSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { setTimeout as delay } from 'node:timers/promises'
// SQLITE
import { Database } from 'bun:sqlite'
// CLOUDFLARE
import { d1Target } from './d1'
// TYPES
import type { D1Database } from '@cloudflare/workers-types'

type Target = ReturnType<typeof d1Target>
type Transfer = {
  success?: boolean
  status?: string
  at_bookmark?: string
  upload_url?: string
  filename?: string
  result?: { signed_url?: string }
}

/**
 * Run one D1 transfer step with account credentials confined to the Cloudflare API.
 * @param target Validated remote database.
 * @param action Transfer type.
 * @param body D1 request payload.
 * @returns The successful transfer state.
 */
async function step(
  target: Target,
  action: 'import' | 'export',
  body: object,
): Promise<Transfer> {
  const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account } = process.env
  if (
    !token ||
    target.mode === 'development' ||
    (account && account !== target.accountId)
  )
    throw new Error(
      'D1 file transfers require CLOUDFLARE_API_TOKEN for the configured account',
    )
  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${target.accountId}/d1/database/${target.id}/${action}`,
    {
      method: 'POST',
      redirect: 'error',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60000),
    },
  )
  if (!response.ok) throw new Error(`D1 ${action} failed (HTTP ${response.status})`)
  const data = (await response.json()) as { success: boolean; result?: Transfer }
  if (
    !data.success ||
    !data.result ||
    data.result.success === false ||
    data.result.status === 'error'
  )
    throw new Error(`D1 ${action} rejected the transfer`)
  return data.result
}

/**
 * Wait for D1 to finish processing the transfer without reissuing the initial write.
 * @param target Selected database.
 * @param action API operation.
 * @param initial Upload or export state.
 * @param options Original export selection or import poll operation.
 * @returns The final successful state.
 */
async function finish(
  target: Target,
  action: 'import' | 'export',
  initial: Transfer,
  options: object,
): Promise<Transfer> {
  let state = initial
  const deadline = Date.now() + 60 * 60 * 1000
  while (state.status !== 'complete') {
    if (!state.at_bookmark || Date.now() > deadline)
      throw new Error(`D1 ${action} incomplete. Check its status before retrying.`)
    await delay(1000)
    state = await step(target, action, {
      ...options,
      current_bookmark: state.at_bookmark,
    })
  }
  if (state.success !== true) throw new Error(`D1 ${action} did not report success`)
  return state
}

/**
 * Select the existing Miniflare file only for Hype's pinned local binding.
 * @param target Validated local database.
 * @param state - Final local persistence directory including v3.
 * @returns Path to the existing SQLite store. Never creates a second database.
 */
export function localDatabase(target: Target, state = '.wrangler/state/v3'): string {
  if (
    target.mode !== 'development' ||
    target.id !== '6757bbf2-ac2c-4323-b73a-0a48f0c41d62'
  )
    throw new Error('Expected the normal local D1 database')
  const file = resolve(
    state,
    'd1/miniflare-D1DatabaseObject/d3080fe932e72db09a66987b4bc33e3301f57365daef263894a0551146999c8f.sqlite',
  )
  if (!existsSync(file))
    throw new Error('Local D1 is missing. Run db:migration:run:local first.')
  return file
}

/**
 * Export a consistent D1 snapshot to a new private file.
 * @param target Explicit database selection.
 * @param path New output path.
 * @param tables Canonical table selection. Omit for a full backup.
 * @param dataOnly Omit schema when the caller rebuilds it separately.
 * @returns Completion after the streamed output is closed.
 */
export async function exportDatabase(
  target: Target,
  path: string,
  tables?: string[],
  dataOnly = false,
): Promise<void> {
  if (existsSync(path) || tables?.length === 0)
    throw new Error('Expected a new backup path and nonempty table selection')
  if (target.mode === 'development') {
    if (tables || dataOnly) throw new Error('Only full local backups are supported')
    // Preserve Miniflare's D1 dump format and exclude internal SQLite state.
    localDatabase(target)
    const { openLocal } = await import('./local')
    const local = await openLocal<{ DB: D1Database }>()
    try {
      const [lines] = await local.env.DB.prepare('PRAGMA miniflare_d1_export(?,?,?);')
        .bind(false, false)
        .raw<string[]>()
      if (!lines?.length) throw new Error('Empty local D1 export')
      writeFileSync(path, lines.join('\n'), { flag: 'wx', mode: 0o600 })
    } finally {
      await local.dispose()
    }
  } else {
    const options = {
      output_format: 'polling',
      dump_options: { tables: tables ?? [], no_schema: dataOnly, no_data: false },
    }
    const result = await finish(
      target,
      'export',
      await step(target, 'export', options),
      options,
    )
    const url = result.result?.signed_url
    if (!url?.startsWith('https://')) throw new Error('D1 export URL missing')
    // Publish only complete files. A failed download must never become the latest backup.
    const staging = mkdtempSync(join(dirname(path), '.d1-export-'))
    const temporary = join(staging, 'snapshot.sql')
    try {
      const download = await fetch(url, {
        redirect: 'error',
        signal: AbortSignal.timeout(3600000),
      }).catch(() => {
        throw new Error('D1 export download failed')
      })
      if (!download.ok || !download.body) throw new Error('D1 export download failed')
      await pipeline(
        download.body,
        createWriteStream(temporary, { flags: 'wx', mode: 0o600 }),
      )
      if (!statSync(temporary).size) throw new Error('Empty D1 backup')
      linkSync(temporary, path)
    } finally {
      rmSync(staging, { recursive: true, force: true })
    }
  }
  if (!statSync(path).size) throw new Error('Empty D1 backup')
}

/**
 * Apply one reviewed SQL file, preserving SQLite transaction and trigger bodies.
 * @param target Explicit database selection.
 * @param path Local SQL file.
 * @returns Completion after the entire file has been processed.
 * @remarks D1 requires an MD5 ETag for upload integrity and deduplication.
 */
export async function importDatabase(target: Target, path: string): Promise<void> {
  if (!statSync(path).size) throw new Error('Empty D1 import')
  if (target.mode === 'development') {
    const db = new Database(localDatabase(target), { readwrite: true, create: false })
    try {
      db.exec('PRAGMA foreign_keys = ON')
      db.exec(await Bun.file(path).text())
    } finally {
      db.close()
    }
    return
  }
  const hash = createHash('md5')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  const etag = hash.digest('hex')
  let state = await step(target, 'import', { action: 'init', etag })
  if (state.upload_url) {
    if (!state.filename || !state.upload_url.startsWith('https://'))
      throw new Error('Invalid D1 upload destination')
    const upload = await fetch(state.upload_url, {
      method: 'PUT',
      redirect: 'error',
      body: Bun.file(path),
      signal: AbortSignal.timeout(3600000),
    }).catch(() => {
      throw new Error('D1 upload failed')
    })
    if (!upload.ok || upload.headers.get('etag')?.replace(/^"|"$/g, '') !== etag)
      throw new Error('D1 upload integrity check failed')
    state = await step(target, 'import', {
      action: 'ingest',
      filename: state.filename,
      etag,
    })
  }
  await finish(target, 'import', state, { action: 'poll' })
}

if (import.meta.main) {
  const [action, environment, path, ...rest] = process.argv.slice(2)
  if (!path || rest.length || !['local', 'preview'].includes(environment))
    throw new Error('Expected local or preview and a file')
  const target = d1Target(environment)
  if (action === 'import') {
    if (
      environment === 'preview' &&
      !confirm('Import SQL into hype-db-preview? This can overwrite preview data.')
    )
      throw new Error('Preview import cancelled')
    await importDatabase(target, path)
  } else if (action === 'export') await exportDatabase(target, path)
  else throw new Error('Unknown D1 file operation')
}
