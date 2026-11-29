// +++ Table Of Contents
// ═══════════════════════
// TABLE OF CONTENTS
// ═══════════════════════
//
// 1. MIGRATION PREFLIGHT
// - main
// ---

// NODE
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

/********************
 *  1. MIGRATION PREFLIGHT
 ************/
// +++ Migration Preflight

/**
 * Check unapplied migrations against the target's current schema before Wrangler applies them.
 * @returns Nothing when the preflight and migration command both succeed.
 * @remarks Refuses to apply any migrations when the schema export or cascade scan fails.
 */
async function main(): Promise<void> {
  const [environment] = process.argv.slice(2)
  if (!['local', 'preview', 'prod'].includes(environment))
    throw new Error('Usage: check-migration-cascades.ts <local|preview|prod>')

  const remote = environment !== 'local'
  const database = `hype-db-${environment === 'prod' ? 'prod' : environment}`
  const target = [
    database,
    ...(remote ? ['--remote'] : []),
    '--config',
    remote ? 'wrangler.toml' : 'wrangler.local.toml',
    ...(remote ? ['--env', environment === 'prod' ? 'production' : 'preview'] : []),
  ]
  const migrationDir = resolve('migrations')
  const stage = mkdtempSync(join(tmpdir(), 'hype-d1-migration-check-'))
  const schema = join(stage, 'schema.sql')
  const checkerInput = join(stage, 'migration.sql')
  try {
    const exportResult = Bun.spawn(
      ['bun', 'wrangler', 'd1', 'export', ...target, '--no-data', '--output', schema],
      { stdin: 'inherit', stdout: 'inherit', stderr: 'inherit' },
    )
    if ((await exportResult.exited) !== 0)
      throw new Error('Could not export target D1 schema; refusing to apply migrations')

    const migrations = readdirSync(migrationDir)
      .filter(name => /^\d+.*\.sql$/.test(name))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    const schemaSql = readFileSync(schema, 'utf8')
    for (const migration of migrations) {
      const migrationSql = readFileSync(join(migrationDir, migration), 'utf8')
      writeFileSync(
        checkerInput,
        `${schemaSql}\nPRAGMA foreign_keys = ON;\nBEGIN;\n${migrationSql}\nCOMMIT;\n`,
      )
      const result = Bun.spawn(['npx', '--yes', 'sqlite-doctor', '-'], {
        stdin: Bun.file(checkerInput),
        stdout: 'inherit',
        stderr: 'inherit',
      })
      if ((await result.exited) !== 0)
        throw new Error(
          `Cascade preflight failed for ${migration}; refusing to apply migrations`,
        )
    }

    const apply = Bun.spawn(
      ['bun', 'wrangler', 'd1', 'migrations', 'apply', ...target],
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
