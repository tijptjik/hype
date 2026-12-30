// NODE
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
// CLOUDFLARE
import { d1Target } from '../../cloud/d1'
import { exportDatabase, importDatabase } from '../../cloud/d1-files'
// BUN
import { Database } from 'bun:sqlite'

export type ImportTarget = 'local' | 'production'

/** A conversion stage owns deterministic, retry-safe SQL and reconciliation. */
export interface ConversionStage {
  name: string
  version: string
  /** Read only from the snapshot. Return idempotent SQL; never log row payloads. */
  convert: (snapshot: Database) => Promise<string[]>
}

/**
 * Resolve explicit CF routing for one Hype target.
 * @param target Destination selected by the operator.
 * @returns Validated database and CLI arguments which never infer a remote target from environment values.
 */
export function importTarget(target: ImportTarget): ReturnType<typeof d1Target> {
  if (target === 'local' || target === 'production')
    return d1Target(target === 'production' ? 'prod' : 'local')
  throw new Error('Target must be local or production')
}

/**
 * Convert a consistent local snapshot without opening the source or destination.
 * @param snapshotPath Immutable backup selected for conversion.
 * @param stages Reviewed, versioned conversion stages in dependency order.
 * @returns SQL statements ready for an explicit target apply.
 * @remarks Empty registries fail closed until mappings have been reviewed.
 */
export async function convertSnapshot(
  snapshotPath: string,
  stages: readonly ConversionStage[],
): Promise<string[]> {
  if (stages.length === 0)
    throw new Error('No reviewed conversion stages registered; import is disabled.')
  const snapshot = new Database(snapshotPath, { readonly: true })
  try {
    const statements: string[] = []
    for (const stage of stages) statements.push(...(await stage.convert(snapshot)))
    if (statements.length === 0)
      throw new Error('Conversion produced no statements; nothing to import.')
    return statements
  } finally {
    snapshot.close()
  }
}

/**
 * Persist conversion output privately for review before importing.
 * @param path Unique destination file (must not already exist).
 * @param statements Generated SQL statements.
 * @returns Absolute file path.
 */
export function writeImportPlan(path: string, statements: string[]): string {
  const output = resolve(path)
  mkdirSync(dirname(output), { recursive: true, mode: 0o700 })
  writeFileSync(output, statements.join('\n'), { mode: 0o600, flag: 'wx' })
  return output
}

/**
 * Back up the selected Hype database before executing a reviewed conversion.
 * @param target Explicit local or production destination.
 * @param sqlPath Private conversion output to apply.
 * @param backupPath Unique destination backup file.
 * @returns Nothing; failures abort without printing SQL or subprocess output.
 * @remarks Stages must be retry-safe: a failed multi-statement import may be partial.
 */
export async function applyImport(
  target: ImportTarget,
  sqlPath: string,
  backupPath: string,
): Promise<void> {
  mkdirSync(dirname(backupPath), { recursive: true, mode: 0o700 })
  const database = importTarget(target)
  await exportDatabase(database, backupPath)
  await importDatabase(database, sqlPath)
}
