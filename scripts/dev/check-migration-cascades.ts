// +++ Table Of Contents
// ═══════════════════════
// TABLE OF CONTENTS
// ═══════════════════════
//
// 1. MIGRATION PREFLIGHT
// - prepareConvertedFeatureMigrations
// - pendingMigrations
// - main
// ---

// NODE
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { planD1Export, readSchema } from './export-d1'

const convertedWriters = new Map([
  ['0281_field_research_location_geometry.sql', '0281-accepted-geometry.sql'],
  ['0282_field_research_location_association.sql', '0282-accepted-location.sql'],
])

/**
 * Stage the pending files with the writers for the converted Feature schema.
 * @param stage Private preflight directory.
 * @param target Original Wrangler D1 arguments.
 * @param migrations Ordered pending files from the target ledger.
 * @returns Wrangler arguments and matching files for preflight and apply.
 */
function prepareConvertedFeatureMigrations(
  stage: string,
  target: string[],
  migrations: string[],
): { target: string[]; migrations: string[] } {
  const directory = join(stage, 'migrations')
  mkdirSync(directory)
  const files = migrations.map(source => {
    const name = basename(source)
    const destination = join(directory, name)
    const file = convertedWriters.get(name)
    if (file) {
      const writer = readFileSync(
        join('migrations/pending/feature-lifecycle', file),
        'utf8',
      )
      writeFileSync(destination, writer + readFileSync(source, 'utf8'))
    } else copyFileSync(source, destination)
    return destination
  })
  // Copy the selected binding so Wrangler uses the original database identity and ledger.
  const config = Bun.TOML.parse(
    readFileSync(target[target.indexOf('--config') + 1], 'utf8'),
  ) as {
    name: string
    account_id: string
    d1_databases: { database_name: string }[]
    env?: Record<string, { d1_databases: { database_name: string }[] }>
  }
  const local = target.includes('--local')
  const environment = local ? config : config.env?.[target[target.indexOf('--env') + 1]]
  const binding = environment?.d1_databases.find(row => row.database_name === target[0])
  if (!binding)
    throw new Error('Missing target D1 binding for converted geometry migration')
  const path = join(stage, 'wrangler.json')
  writeFileSync(
    path,
    JSON.stringify({
      name: config.name,
      account_id: config.account_id,
      d1_databases: [{ ...binding, migrations_dir: 'migrations' }],
    }),
  )
  return {
    migrations: files,
    target: [
      target[0],
      local ? '--local' : '--remote',
      '--config',
      path,
      ...(local ? ['--persist-to', resolve('.wrangler/state')] : []),
    ],
  }
}

/**
 * Ask Wrangler for pending filenames in the exact order it will apply them.
 * @param target Database and Wrangler configuration arguments.
 * @returns Relative paths of pending migrations.
 * @remarks Wrangler initializes its migration ledger if it does not exist yet.
 */
async function pendingMigrations(target: string[]): Promise<string[]> {
  const list = Bun.spawn(['bun', 'wrangler', 'd1', 'migrations', 'list', ...target], {
    env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
    stdout: 'pipe',
    stderr: 'inherit',
  })
  const output = await new Response(list.stdout).text()
  if ((await list.exited) !== 0)
    throw new Error('Could not read target D1 migration history')

  const lines = output.split('\n').map(line => line.trim())
  if (lines.includes('✅ No migrations to apply!')) return []
  const start = lines.indexOf('Migrations to be applied:')
  const table = lines.slice(start + 1).filter(line => line !== '')
  const rows = table.filter(line => line.startsWith('│'))
  if (
    start < 0 ||
    !/^│\s*Name\s*│$/.test(rows[0] ?? '') ||
    rows.length < 2 ||
    table.some(line => !/^[┌├└│]/.test(line)) ||
    !table.at(-1)?.startsWith('└')
  )
    throw new Error('Could not parse Wrangler’s pending migration list')

  return rows.slice(1).map(row => {
    const name = /^│ (.+?\.sql) +│$/.exec(row)?.[1]
    if (!name || !/^[^/\\]+\.sql$/.test(name))
      throw new Error(`Unexpected D1 migration filename: ${row}`)
    return resolve('migrations', name)
  })
}

/********************
 *  1. MIGRATION PREFLIGHT
 ************/
// +++ Migration Preflight

/**
 * Check unapplied migrations against the target's current schema before Wrangler applies them.
 * @returns Nothing when the preflight and migration command both succeed.
 * @remarks Refuses to apply any migrations when schema inspection or the cascade scan fails.
 */
async function main(): Promise<void> {
  const [environment] = process.argv.slice(2)
  if (!['local', 'preview', 'prod'].includes(environment))
    throw new Error('Usage: check-migration-cascades.ts <local|preview|prod>')

  const remote = environment !== 'local'
  const database = `hype-db-${environment === 'prod' ? 'prod' : environment}`
  const target = [
    database,
    remote ? '--remote' : '--local',
    '--config',
    remote ? 'wrangler.toml' : 'wrangler.local.toml',
    ...(remote ? ['--env', environment === 'prod' ? 'production' : 'preview'] : []),
  ]
  const migrations = await pendingMigrations(target)
  if (!migrations.length) {
    console.log('No pending D1 migrations.')
    return
  }
  const stage = mkdtempSync(join(tmpdir(), 'hype-d1-migration-check-'))
  const schema = join(stage, 'schema.sql')
  try {
    // D1 export rejects virtual tables. Read their definitions and recreate the FTS shadows locally.
    const metadata = await readSchema(target, join(stage, 'schema.json'))
    const plan = planD1Export(metadata)
    writeFileSync(schema, plan.schemaOnlySql, { mode: 0o600 })
    const converted = plan.objects.some(
      object =>
        object.type === 'table' &&
        object.name === 'feature' &&
        /\bcurrentRevisionId\b/i.test(object.sql),
    )
    const prepared =
      converted && migrations.some(file => convertedWriters.has(basename(file)))
        ? prepareConvertedFeatureMigrations(stage, target, migrations)
        : { target, migrations }

    const check = Bun.spawn(
      [
        'python3',
        join(import.meta.dir, 'check-migration-cascades.py'),
        schema,
        ...prepared.migrations,
      ],
      { stdout: 'inherit', stderr: 'inherit' },
    )
    if ((await check.exited) !== 0)
      throw new Error('Cascade preflight failed; refusing to apply migrations')

    // Refuse to apply if the history changed while the schema was being checked.
    const current = await pendingMigrations(target)
    if (
      current.length !== migrations.length ||
      current.some((name, i) => name !== migrations[i])
    )
      throw new Error(
        'Pending D1 migrations changed during preflight; retry the command',
      )

    const apply = Bun.spawn(
      ['bun', 'wrangler', 'd1', 'migrations', 'apply', ...prepared.target],
      {
        stdin: 'inherit',
        stdout: 'inherit',
        stderr: 'inherit',
      },
    )
    if ((await apply.exited) !== 0) throw new Error('Wrangler migration apply failed')
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
}

if (import.meta.main) await main()
