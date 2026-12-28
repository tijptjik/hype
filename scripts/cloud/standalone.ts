// CLOUDFLARE
import {
  bindings,
  defineConfig,
  exports as workerExports,
  triggers,
  type WorkerConfig,
} from 'cf/config'
// CONFIGURATION
import { readResources } from './resources.ts'
import { z } from 'zod'

export const services = [
  'division-refresh',
  'location-refresh',
  'mtr-refresh',
  'maintenance-scheduler',
  'map-render-service',
  'asset-service',
  'asset-memory-repair',
] as const
type Service = (typeof services)[number]
type Stage = 'preview' | 'production'

const database = z.object({
  binding: z.literal('DB'),
  database_id: z.string().uuid(),
  database_name: z.string(),
})
const inventory = z.object({
  account_id: z.string().min(1),
  env: z.record(z.string(), z.object({ d1_databases: z.tuple([database]) })),
})
const assetStage = z.object({
  name: z.string(),
  vars: z.record(z.string(), z.string()),
  analytics_engine_datasets: z.array(
    z.object({ binding: z.string(), dataset: z.string() }),
  ),
  r2_buckets: z.array(
    z.object({
      binding: z.string(),
      bucket_name: z.string(),
      remote: z.boolean().optional(),
    }),
  ),
  queues: z.object({
    consumers: z.tuple([
      z.object({
        queue: z.string(),
        max_batch_size: z.number(),
        max_batch_timeout: z.number(),
      }),
    ]),
  }),
  routes: z
    .array(z.object({ pattern: z.string(), custom_domain: z.literal(true) }))
    .optional(),
  tail_consumers: z.array(z.object({ service: z.string() })).optional(),
})

/** Keep the asset operator scripts and CF on the same bucket inventory. */
function assets(stage: Stage | 'development' | 'simulated'): WorkerConfig {
  const file =
    stage === 'simulated'
      ? 'cloudflare.resources.local.jsonc'
      : 'cloudflare.resources.jsonc'
  const root = readResources(
    new URL('../../workers/asset-service/' + file, import.meta.url),
  )
  const local = stage === 'development' || stage === 'simulated'
  const selected = assetStage.parse(
    local
      ? root
      : z.object({ env: z.record(z.string(), z.unknown()) }).parse(root).env[stage],
  )
  const env: NonNullable<WorkerConfig['env']> = {}
  for (const [key, value] of Object.entries(selected.vars))
    env[key] = bindings.text(value)
  for (const item of selected.analytics_engine_datasets)
    env[item.binding] = bindings.analyticsEngineDataset({ name: item.dataset })
  for (const item of selected.r2_buckets)
    env[item.binding] = bindings.r2({
      name: item.bucket_name,
      dev: { remote: item.remote },
    })
  const [queue] = selected.queues.consumers
  if (
    selected.vars.ENVIRONMENT !== (local ? 'local' : stage) ||
    (stage === 'simulated' && selected.r2_buckets.some(item => item.remote))
  )
    throw new Error('Unexpected asset environment')
  return {
    name: selected.name,
    compatibilityDate: '2026-03-24',
    workersDev: true,
    previewUrls: true,
    env,
    triggers: [
      triggers.queue({
        name: queue.queue,
        maxBatchSize: queue.max_batch_size,
        maxBatchTimeout: queue.max_batch_timeout,
      }),
    ],
    domains: selected.routes?.map(route => route.pattern),
    tailConsumers: selected.tail_consumers?.map(item => ({ worker: item.service })),
  }
}

/**
 * Resolve one standalone service without defaulting an unknown mode to production.
 * @param service Worker directory name.
 * @param mode Explicit Vite mode.
 * @returns CF settings scoped to this service and account.
 */
export function standaloneConfig(
  service: Service,
  mode: string | undefined,
): { accountId: string; worker: WorkerConfig } {
  const root = inventory.parse(
    readResources(new URL('../../cloudflare.resources.jsonc', import.meta.url)),
  )
  const base = {
    entrypoint: './src/index.ts',
    compatibilityFlags: ['nodejs_compat'],
    workersDev: false,
    previewUrls: false,
    observability: { enabled: true },
  }
  if (service === 'asset-service' && (mode === 'development' || mode === 'simulated')) {
    return { accountId: root.account_id, worker: { ...base, ...assets(mode) } }
  }
  if (mode !== 'preview' && mode !== 'production')
    throw new Error('Specify preview or production')
  const suffix = mode === 'preview' ? 'preview' : 'prod'
  const env: NonNullable<WorkerConfig['env']> = {}
  let worker: WorkerConfig
  switch (service) {
    case 'division-refresh':
    case 'location-refresh':
    case 'mtr-refresh': {
      worker = {
        ...base,
        env,
        name: `hype-${service}-${mode}`,
        compatibilityDate: service === 'division-refresh' ? '2026-09-13' : '2026-10-19',
      }
      worker.triggers = [triggers.scheduled({ schedule: '*/5 * * * *' })]
      const [db] = root.env[mode].d1_databases
      if (db.database_name !== `hype-db-${suffix}`)
        throw new Error('Unexpected D1 target')
      env.DB = bindings.d1({ name: db.database_name, id: db.database_id })
      if (service !== 'mtr-refresh') {
        env.SAANSEOI_API_KEY = bindings.secret()
        env.SAANSEOI_BASE_URL = bindings.text(
          mode === 'preview'
            ? 'https://preview.api.saanseoi.hk'
            : 'https://api.saanseoi.hk',
        )
      }
      if (service !== 'division-refresh') {
        env.ROUTING_TOKEN = bindings.secret()
        env.ROUTING_SERVICE = bindings.worker({ worker: `ss-routing-${suffix}` })
      }
      break
    }
    case 'maintenance-scheduler':
      worker = {
        ...base,
        env,
        name: `hype-scheduler-${mode}`,
        compatibilityDate: '2026-03-22',
      }
      worker.triggers = ['0 * * * *', '15 3 * * *'].map(schedule =>
        triggers.scheduled({ schedule }),
      )
      env.APP_BASE_URL = bindings.text(
        mode === 'preview' ? 'https://preview.hype.hk' : 'https://hype.hk',
      )
      env.RENDER_REFRESH_KINDS = bindings.text('layers,projects')
      env.RENDER_REFRESH_SINCE_HOURS = bindings.text('24')
      for (const key of [
        'ANONYMOUS_CLEANUP_TOKEN',
        'MAP_REFRESH_TOKEN',
        'SCHEDULER_SECRET',
      ])
        env[key] = bindings.secret()
      break
    case 'map-render-service':
      worker = {
        ...base,
        env,
        name: `hype-render-service-${suffix}`,
        compatibilityDate: '2026-03-19',
      }
      worker.triggers = [
        triggers.queue({
          name: `hype-map-render-jobs-${suffix}`,
          maxBatchSize: 1,
          maxBatchTimeout: 5,
        }),
      ]
      env.ENVIRONMENT = bindings.text(mode)
      env.RENDER_PUBLIC_BASE_URL = bindings.text(
        mode === 'preview'
          ? 'https://assets.preview.hype.hk'
          : 'https://assets.hype.hk',
      )
      env.RENDER_ASSETS = bindings.r2({ name: `hype-assets-${suffix}` })
      break
    case 'asset-service':
      worker = { ...base, ...assets(mode) }
      break
    case 'asset-memory-repair':
      if (mode !== 'production') throw new Error('Repair is production only')
      worker = {
        ...base,
        env,
        name: 'hype-asset-memory-repair-prod',
        compatibilityDate: '2026-03-24',
      }
      worker.exports = {
        AssetMemoryRepairLock: workerExports.durableObject({ storage: 'sqlite' }),
      }
      env.REPAIR_LOCK = bindings.durableObject({
        worker: worker.name,
        exportName: 'AssetMemoryRepairLock',
      })
      env.IMAGES = bindings.images()
      env.ASSET_RAW_PRODUCTION = bindings.r2({ name: 'hype-assets-raw-prod' })
      env.ASSET_PUBLIC_PRODUCTION = bindings.r2({ name: 'hype-assets-prod' })
      break
    default:
      throw new Error('Unknown Worker')
  }
  return { accountId: root.account_id, worker }
}

/**
 * @param service Worker directory name.
 * @returns The mode-aware CF configuration for this Worker.
 */
export function standalone(service: Service) {
  return defineConfig(({ mode }) => standaloneConfig(service, mode))
}
