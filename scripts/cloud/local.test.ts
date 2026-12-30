import { expect, it } from 'bun:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openLocal } from './local'
import type { D1Database, R2Bucket } from '@cloudflare/workers-types'

it('reopens only the selected local D1 and R2 state and preserves session reads', async () => {
  const state = mkdtempSync(join(tmpdir(), 'hype-binding-'))
  type Env = { DB: D1Database; ASSET_RAW_DEV: R2Bucket }
  try {
    const first = await openLocal<Env>({ state })
    try {
      await first.env.DB.prepare('CREATE TABLE test(id INTEGER PRIMARY KEY)').run()
      await first.env.DB.prepare('INSERT INTO test VALUES (?)').bind(7).run()
      await first.env.ASSET_RAW_DEV.put('sample', 'body')
    } finally {
      await first.dispose()
    }
    const second = await openLocal<Env>({ state })
    try {
      expect(
        await second.env.DB.withSession('first-primary')
          .prepare('SELECT id FROM test')
          .first('id'),
      ).toBe(7)
      expect(await (await second.env.ASSET_RAW_DEV.get('sample'))?.text()).toBe('body')
    } finally {
      await second.dispose()
    }
    const isolated = await openLocal<Env>({ state: false })
    try {
      expect(await isolated.env.ASSET_RAW_DEV.get('sample')).toBeNull()
    } finally {
      await isolated.dispose()
    }
  } finally {
    rmSync(state, { recursive: true, force: true })
  }
}, 30000)
