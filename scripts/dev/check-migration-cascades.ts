// +++ Table Of Contents
// ═══════════════════════
// TABLE OF CONTENTS
// ═══════════════════════
//
// 1. MIGRATION PREFLIGHT
// - stageMigrations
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
// CLOUDFLARE
import { d1Target, queryD1, runD1 } from '../cloud/d1'
import { planD1Export } from './export-d1'

const convertedWriters = new Map([
  ['0281_field_research_location_geometry.sql', '0281-accepted-geometry.sql'],
  ['0282_field_research_location_association.sql', '0282-accepted-location.sql'],
])

/**
 * Stage the pending files with the writers for the converted Feature schema.
 * @param stage Private preflight directory.
 * @param converted Whether the target uses the converted Feature schema.
 * @param migrations Ordered pending files from the target ledger.
 * @returns Private copies used for both preflight and apply.
 */
function stageMigrations(
  stage: string,
  converted: boolean,
  migrations: string[],
): string[] {
  const directory = join(stage, 'migrations')
  mkdirSync(directory)
  return migrations.map(source => {
    const name = basename(source)
    const destination = join(directory, name)
    const file = convertedWriters.get(name)
    if (converted && file) {
      const writer = readFileSync(
        join('migrations/pending/feature-lifecycle', file),
        'utf8',
      )
      writeFileSync(destination, writer + readFileSync(source, 'utf8'))
    } else copyFileSync(source, destination)
    return destination
  })
}

/**
 * Ask CF for pending filenames in the exact order it will apply them.
 * @param target Database identity and environment options.
 * @returns Absolute paths of pending migrations.
 * @remarks CF initializes its migration ledger if it does not exist yet.
 */
async function pendingMigrations(
  target: ReturnType<typeof d1Target>,
): Promise<string[]> {
  const list = await runD1(target, ['migrations', 'list'])
  if (!Array.isArray(list)) throw new Error('Invalid CF migration list')
  return list.map(row => {
    const name = row?.Name
    if (typeof name !== 'string' || !/^[^/\\]+\.sql$/.test(name))
      throw new Error('Unexpected D1 migration filename')
    return resolve('migrations', name)
  })
}

/********************
 *  1. MIGRATION PREFLIGHT
 ************/
// +++ Migration Preflight

/**
 * Check unapplied migrations against the target's current schema before CF applies them.
 * @returns Nothing when the preflight and migration command both succeed.
 * @remarks Refuses to apply any migrations when schema inspection or the cascade scan fails.
 */
async function main(): Promise<void> {
  const [environment] = process.argv.slice(2)
  if (!['local', 'preview', 'prod'].includes(environment))
    throw new Error('Usage: check-migration-cascades.ts <local|preview|prod>')

  const target = d1Target(environment)
  const migrations = await pendingMigrations(target)
  if (!migrations.length) {
    console.log('No pending D1 migrations.')
    return
  }
  const stage = mkdtempSync(join(tmpdir(), 'hype-d1-migration-check-'))
  const schema = join(stage, 'schema.sql')
  try {
    // D1 export rejects virtual tables. Read their definitions and recreate the FTS shadows locally.
    const results = await queryD1(
      target,
      'SELECT type,name,sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY type,name',
    )
    const plan = planD1Export([{ success: true, results }])
    writeFileSync(schema, plan.schemaOnlySql, { mode: 0o600 })
    const converted = plan.objects.some(
      object =>
        object.type === 'table' &&
        object.name === 'feature' &&
        /\bcurrentRevisionId\b/i.test(object.sql),
    )
    const prepared = stageMigrations(stage, converted, migrations)

    const check = Bun.spawn(
      [
        'python3',
        join(import.meta.dir, 'check-migration-cascades.py'),
        schema,
        ...prepared,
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

    // CF receives the original binding ID and ledger with only the migration directory changed.
    await runD1(target, ['migrations', 'apply'], ['--dir', join(stage, 'migrations')])
    if ((await pendingMigrations(target)).length)
      throw new Error('D1 migrations remain pending after apply')
    console.log(`Applied ${prepared.length} D1 migrations.`)
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
}

if (import.meta.main) await main()
