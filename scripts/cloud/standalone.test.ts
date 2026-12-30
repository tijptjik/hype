// TESTS
import { describe, expect, it } from 'bun:test'
// NODE
import { readFileSync } from 'node:fs'
// CONFIGURATION
import { parse } from 'smol-toml'
import { parse as parseJsonc } from 'jsonc-parser'
import { services, standaloneConfig } from './standalone'
import { deployStandalone, verifyStandaloneBuild } from './deploy-standalone'

describe('standalone CF deployments', () => {
  for (const service of services) {
    const json = service.endsWith('-refresh') || service === 'asset-service'
    const text = readFileSync(
      service === 'asset-service'
        ? 'workers/asset-service/cloudflare.resources.jsonc'
        : `workers/${service}/wrangler.${json ? 'jsonc' : 'toml'}`,
      'utf8',
    )
    const root = json ? parseJsonc(text) : parse(text)
    for (const mode of ['preview', 'production']) {
      const target = root.env[mode]
      if (!target) continue
      it(`preserves ${service} ${mode} resources`, () => {
        const { worker } = standaloneConfig(service, mode)
        expect(worker.name).toBe(target.name)
        expect(worker.compatibilityDate).toBe(root.compatibility_date)
        expect(worker.compatibilityFlags).toEqual(root.compatibility_flags)
        expect(worker.workersDev).toBe(root.workers_dev)
        expect(worker.previewUrls).toBe(root.preview_urls ?? root.workers_dev)
        expect(worker.domains).toEqual(
          target.routes?.map((route: { pattern: string }) => route.pattern),
        )
        expect(worker.tailConsumers).toEqual(
          target.tail_consumers?.map((item: { service: string }) => ({
            worker: item.service,
          })),
        )
        const env: Record<string, unknown> = {}
        for (const [key, value] of Object.entries(target.vars ?? {}))
          env[key] = { type: 'text', value }
        for (const key of target.secrets?.required ?? []) env[key] = { type: 'secret' }
        for (const db of target.d1_databases ?? [])
          env[db.binding] = { type: 'd1', name: db.database_name, id: db.database_id }
        for (const item of target.services ?? [])
          env[item.binding] = { type: 'worker', worker: item.service }
        for (const bucket of target.r2_buckets ?? [])
          env[bucket.binding] = { type: 'r2', name: bucket.bucket_name }
        for (const item of target.analytics_engine_datasets ?? [])
          env[item.binding] = { type: 'analytics-engine-dataset', name: item.dataset }
        if (target.images) env[target.images.binding] = { type: 'images' }
        for (const item of target.durable_objects?.bindings ?? []) {
          env[item.name] = {
            type: 'durable-object',
            worker: target.name,
            exportName: item.class_name,
          }
          expect(worker.exports?.[item.class_name]).toMatchObject({ storage: 'sqlite' })
        }
        expect(Object.keys(worker.env ?? {}).sort()).toEqual(Object.keys(env).sort())
        expect(worker.env).toMatchObject(env)
        expect(worker.triggers ?? []).toEqual([
          ...(target.triggers?.crons ?? []).map((schedule: string) => ({
            type: 'scheduled',
            schedule,
          })),
          ...(target.queues?.consumers ?? []).map(
            (item: {
              queue: string
              max_batch_size: number
              max_batch_timeout: number
            }) => ({
              type: 'queue',
              name: item.queue,
              maxBatchSize: item.max_batch_size,
              maxBatchTimeout: item.max_batch_timeout,
            }),
          ),
        ])
      })
    }
  }
  it('keeps simulated asset buckets offline', () => {
    const { worker } = standaloneConfig('asset-service', 'simulated')
    const buckets = Object.values(worker.env ?? {}).filter(
      item => item && item.type === 'r2',
    )
    expect(buckets).toHaveLength(6)
    for (const bucket of buckets)
      expect(bucket).not.toMatchObject({ dev: { remote: true } })
  })
  it('rejects unsupported targets before building or uploading', async () => {
    for (const args of [
      ['asset-memory-repair', 'preview'],
      ['asset-service', 'development'],
      ['division-refresh', 'prod'],
      ['unknown', 'production'],
      ['location-refresh', 'preview', '--force'],
    ]) {
      await expect(deployStandalone(args)).rejects.toThrow()
    }
  })
  it('refuses a swapped target, changed bindings or missing asset codecs', () => {
    const expected = standaloneConfig('asset-service', 'preview')
    const root = {
      producer: { name: '@cloudflare/vite-plugin' },
      settings: { accountId: expected.accountId },
      buildContext: { mode: 'preview', isPreview: false },
    }
    const { entrypoint: _entrypoint, ...settings } = expected.worker
    const config = {
      ...JSON.parse(JSON.stringify(settings)),
      manifest: { mainModule: 'index.js', modules: { 'codec.wasm': { type: 'wasm' } } },
    }
    expect(() => verifyStandaloneBuild(expected, 'preview', root, config)).not.toThrow()
    expect(() => verifyStandaloneBuild(expected, 'production', root, config)).toThrow()
    expect(() =>
      verifyStandaloneBuild(expected, 'preview', root, { ...config, env: {} }),
    ).toThrow()
    expect(() =>
      verifyStandaloneBuild(expected, 'preview', root, {
        ...config,
        manifest: { mainModule: 'index.js' },
      }),
    ).toThrow('WebAssembly')
  })
})
