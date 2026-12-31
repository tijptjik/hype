// TYPES
import type { Database } from 'bun:sqlite'
import type { D1Database } from '@cloudflare/workers-types'

/**
 * @param sqlite - Open local Hype database with foreign keys enabled.
 * @returns The refresh worker's D1 subset with transactional batches.
 */
export function divisionDatabase(
  sqlite: Database,
): Pick<D1Database, 'prepare' | 'batch'> {
  /**
   * Implements the worker's prepared-statement subset on the explicit local database.
   * @param sql Parameterized SQL produced by the production worker.
   * @param values Bound values.
   * @returns D1-compatible methods and a synchronous batch operation.
   */
  const prepare = (sql: string, values: unknown[] = []) => {
    const runSync = () => ({
      success: true,
      meta: { changes: sqlite.query(sql).run(...(values as never[])).changes },
    })
    return {
      bind: (...args: unknown[]) => prepare(sql, args),
      first: async () => sqlite.query(sql).get(...(values as never[])) ?? null,
      all: async () => ({
        success: true,
        results: sqlite.query(sql).all(...(values as never[])),
      }),
      run: async () => runSync(),
      runSync,
    }
  }
  return {
    prepare,
    batch: async (statements: ReturnType<typeof prepare>[]) =>
      sqlite.transaction(() => statements.map(statement => statement.runSync()))(),
  } as unknown as D1Database
}
