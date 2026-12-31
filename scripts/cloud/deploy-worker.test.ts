import { describe, expect, it } from 'bun:test'
import { hypeConfig } from './config'
import { deployDatabaseConsumers } from './deploy-worker'

describe('database consumer deployment boundary (Refs #194)', () => {
  it('deploys both consumers to the same explicit environment', async () => {
    const commands: string[][] = []
    expect(
      await deployDatabaseConsumers('production', async command => {
        commands.push(command)
        return 0
      }),
    ).toBe(0)
    expect(commands.map(command => command[3])).toEqual([
      'division-refresh',
      'location-refresh',
    ])
    expect(commands.every(command => command[4] === 'production')).toBe(true)
  })
  it('stops after the first failure and returns failure if the second consumer fails', async () => {
    let count = 0
    expect(
      await deployDatabaseConsumers('preview', async () => {
        count++
        return 7
      }),
    ).toBe(7)
    expect(count).toBe(1)
    count = 0
    expect(
      await deployDatabaseConsumers('preview', async () => (++count === 2 ? 9 : 0)),
    ).toBe(9)
    expect(count).toBe(2)
  })
})

describe('Places request compatibility', () => {
  for (const target of ['preview', 'production']) {
    it(`supports redirect rejection on ${target}`, () => {
      const { worker } = hypeConfig(target, { CLOUDFLARE_ENV: target })
      expect(worker.compatibilityFlags).toContain('fetch_redirect_error')
      expect(worker.compatibilityFlags).toContain('nodejs_compat_v2')
    })
  }
})
