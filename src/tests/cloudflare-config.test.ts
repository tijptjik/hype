// TESTS
import { describe, expect, it } from 'vitest'
// CONFIGURATION
import { hypeConfig } from '../../scripts/cloud/config'

describe('Cloudflare application inventory', () => {
  it('keeps the default build on the local database even in Vite production mode', () => {
    const { worker } = hypeConfig('production', {})
    expect(worker.name).toBe('hype')
    expect(worker.env?.DB).toMatchObject({ type: 'd1', name: 'hype-db-local' })
    expect(worker.env?.ASSET_RAW_DEV).toMatchObject({ dev: { remote: true } })
    expect(worker.domains).toBeUndefined()
  })

  it('keeps persona storage local and retains the local messaging services', () => {
    const { worker } = hypeConfig('development', {
      HYPE_DEV_PERSONA: 'admin',
      HYPE_LOCAL_R2: '1',
    })
    expect(worker.env?.DB).toMatchObject({ name: 'hype-db-local' })
    expect(worker.env?.ENVIRONMENT).toMatchObject({ value: 'local' })
    expect(worker.env?.MESSAGING_NOTIFICATIONS).toMatchObject({
      worker: 'hype-messaging-notifications-local',
    })
    for (const item of Object.values(worker.env ?? {})) {
      if (item && item.type === 'r2') expect(item.dev?.remote).not.toBe(true)
    }
  })

  it.each(['preview', 'production'])('preserves %s resources', target => {
    const { worker } = hypeConfig(target, { CLOUDFLARE_ENV: target })
    const suffix = target === 'production' ? 'prod' : target
    expect(worker.name).toBe(`hype-${suffix}`)
    expect(worker.env?.DB).toMatchObject({ name: `hype-db-${suffix}` })
    expect(worker.env?.ASSET_TRANSFORMER).toMatchObject({
      worker: `hype-asset-service-${suffix}`,
      exportName: 'ImageRevisionTransformer',
    })
    expect(worker.env?.MAP_RENDER_QUEUE).toMatchObject({
      name: `hype-map-render-jobs-${suffix}`,
    })
    expect(worker.env?.EMAIL).toBeDefined()
    expect(worker.env?.ROUTING_LIMITER).toMatchObject({
      simple: { limit: 30, period: 60 },
    })
    expect(worker.domains).toHaveLength(target === 'production' ? 6 : 5)
    expect(worker.domains?.includes('events.hype.hk')).toBe(target === 'production')
    expect(Boolean(worker.env?.PRODUCT_USAGE)).toBe(target === 'production')
    expect(Boolean(worker.env?.REVISION_IMAGES)).toBe(target === 'production')
    expect(worker.workersDev).toBe(false)
    expect(worker.previewUrls).toBe(false)
  })

  it('rejects unknown, mixed and persona deployment targets', () => {
    expect(() => hypeConfig('development', { CLOUDFLARE_ENV: 'typo' })).toThrow()
    expect(() => hypeConfig('preview', { CLOUDFLARE_ENV: 'production' })).toThrow()
    expect(() =>
      hypeConfig('development', { CLOUDFLARE_ENV: 'preview', HYPE_LOCAL_R2: '1' }),
    ).toThrow()
    expect(() => hypeConfig('production', { HYPE_DEV_PERSONA: 'admin' })).toThrow()
  })
})
