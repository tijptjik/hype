// NODE
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
// CONFIGURATION
import { hypeConfig } from './config'

/**
 * Resolve one explicitly selected database through the same inventory as the Worker.
 * @param environment Hype database script target.
 * @returns Validated target identity and CLI options for CF.
 * @remarks Local commands must always reuse the existing Miniflare state root.
 */
export function d1Target(environment: string): {
  accountId: string
  id: string
  args: string[]
  mode: 'development' | 'preview' | 'production'
} {
  if (environment !== 'local' && environment !== 'preview' && environment !== 'prod')
    throw new Error('Expected local, preview or prod')
  const local = environment === 'local'
  const mode = local ? 'development' : environment === 'prod' ? 'production' : 'preview'
  const { accountId, worker } = hypeConfig(
    mode,
    local ? { HYPE_LOCAL_R2: '1' } : { CLOUDFLARE_ENV: mode },
  )
  const db = worker.env?.DB
  if (!db) throw new Error('Missing D1 binding')
  if (db.type !== 'd1' || !db.id || db.name !== `hype-db-${environment}`)
    throw new Error('Unexpected D1 target')
  return {
    accountId,
    id: db.id,
    args: [
      db.id,
      '--mode',
      mode,
      ...(local ? ['--local', '--persist-to', resolve('.wrangler/state')] : []),
    ],
    mode,
  }
}

type Target = ReturnType<typeof d1Target>

/**
 * Execute a CF command with the account and database pinned together.
 * @param target Validated Hype database identity.
 * @param command CF D1 operation.
 * @param options Operation-specific arguments.
 * @returns CF JSON response. Diagnostic messages and approval prompts stay on stderr.
 */
export async function runD1(
  target: Target,
  command: ['raw'] | ['migrations', 'list' | 'apply'],
  options: string[] = [],
): Promise<unknown> {
  // Refuse a mismatched account before CF can create or update the migration ledger.
  if (
    process.env.CLOUDFLARE_ACCOUNT_ID &&
    process.env.CLOUDFLARE_ACCOUNT_ID !== target.accountId
  )
    throw new Error('Cloudflare account does not match D1 target')
  const local = target.mode === 'development'
  const child = Bun.spawn(
    [resolve('node_modules/.bin/cf'), 'd1', ...command, ...target.args, ...options],
    {
      env: {
        ...process.env,
        CLOUDFLARE_ACCOUNT_ID: target.accountId,
        CLOUDFLARE_ENV: local ? undefined : target.mode,
        HYPE_LOCAL_R2: local ? '1' : undefined,
      },
      stdin: 'inherit',
      stdout: 'pipe',
      stderr: command[0] === 'raw' ? 'pipe' : 'inherit',
    },
  )
  const [output, diagnostics, code] = await Promise.all([
    new Response(child.stdout).text(),
    typeof child.stderr === 'number' || !child.stderr
      ? ''
      : new Response(child.stderr).text(),
    child.exited,
  ])
  if (code !== 0) {
    if (/SQLITE_BUSY|database is locked/.test(output + diagnostics))
      throw new Error('SQLITE_BUSY')
    throw new Error(`CF D1 ${command.join(' ')} failed`)
  }
  return JSON.parse(output)
}

/**
 * Run bounded SQL statements through the raw endpoint shared by local and hosted D1.
 * @param target Validated database identity.
 * @param statements Individual SQL statements. Never split stored values on semicolons.
 * @returns Validated column-keyed results in statement order.
 */
export async function batchD1(
  target: Target,
  statements: string[],
): Promise<
  {
    success: true
    results: Record<string, unknown>[]
    meta?: Record<string, unknown>
  }[]
> {
  if (!statements.length) throw new Error('Empty D1 batch')
  // Avoid placing private data in process listings or exceeding OS argument limits.
  const dir = mkdtempSync(join(tmpdir(), 'hype-d1-'))
  try {
    const file = join(dir, 'batch.json')
    writeFileSync(file, JSON.stringify(statements.map(sql => ({ sql }))), {
      mode: 0o600,
    })
    const response = await runD1(target, ['raw'], ['--batch:file', file])
    if (!Array.isArray(response) || response.length !== statements.length)
      throw new Error('Invalid D1 result count')
    return response.map(item => {
      if (item?.success !== true) throw new Error('D1 statement failed')
      const { columns, rows } = item.results
      if (
        !Array.isArray(columns) ||
        !Array.isArray(rows) ||
        !columns.every(name => typeof name === 'string')
      )
        throw new Error('Invalid D1 response')
      const results = rows.map(row => {
        if (!Array.isArray(row) || row.length !== columns.length)
          throw new Error('Invalid D1 row')
        return Object.fromEntries(columns.map((name, index) => [name, row[index]]))
      })
      return { success: true, results, meta: item.meta }
    })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/**
 * Run one schema inspection on local or hosted D1.
 * @param target Validated database identity.
 * @param sql Read-only query.
 * @returns Rows for the export planner.
 */
export async function queryD1(
  target: Target,
  sql: string,
): Promise<Record<string, unknown>[]> {
  return (await batchD1(target, [sql]))[0].results
}

if (import.meta.main) {
  const [action, environment, sql, ...rest] = process.argv.slice(2)
  if (action === 'check-preview' && !environment)
    await queryD1(d1Target('preview'), 'SELECT currentRevisionId FROM feature LIMIT 0')
  else if (action === 'inspect' && sql && !rest.length && /^SELECT\s/i.test(sql))
    console.log(JSON.stringify(await queryD1(d1Target(environment), sql)))
  else throw new Error('Expected check-preview or inspect <target> <select>')
}
