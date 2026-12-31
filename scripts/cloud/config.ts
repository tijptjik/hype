// CLOUDFLARE
import { bindings, type WorkerConfig } from 'cf/config'
// CONFIGURATION
import { readResources } from './resources.ts'
import { z } from 'zod'

const resource = z.object({ binding: z.string(), remote: z.boolean().optional() })
const stage = z.object({
  name: z.string(),
  vars: z.record(z.string(), z.union([z.string(), z.boolean()])),
  d1_databases: z
    .array(resource.extend({ database_name: z.string(), database_id: z.string() }))
    .length(1),
  services: z.array(
    resource.extend({ service: z.string(), entrypoint: z.string().optional() }),
  ),
  queues: z.object({ producers: z.array(resource.extend({ queue: z.string() })) }),
  r2_buckets: z.array(resource.extend({ bucket_name: z.string() })),
  ratelimits: z.array(
    z.object({
      name: z.string(),
      namespace_id: z.string(),
      simple: z.object({ limit: z.number(), period: z.literal(60) }),
    }),
  ),
  send_email: z.array(z.object({ name: z.string(), remote: z.boolean().optional() })),
  images: resource.optional(),
  analytics_engine_datasets: z
    .array(resource.extend({ dataset: z.string() }))
    .optional(),
  secrets: z.object({ required: z.array(z.string()) }).optional(),
  routes: z
    .array(z.object({ pattern: z.string(), custom_domain: z.literal(true) }))
    .optional(),
  placement: z
    .union([z.object({ region: z.string() }), z.object({ mode: z.literal('smart') })])
    .optional(),
})
const inventory = stage.extend({
  account_id: z.string(),
  compatibility_date: z.string(),
  compatibility_flags: z.array(z.string()),
  workers_dev: z.literal(false),
  preview_urls: z.literal(false),
  keep_vars: z.literal(false),
  observability: z.object({ enabled: z.boolean() }),
  assets: z.object({ binding: z.literal('ASSETS') }),
  env: z.object({ preview: stage, production: stage }).optional(),
})

/**
 * Translate the shared resource inventory to CF bindings until the remaining
 * Wrangler consumers have migrated. SvelteKit supplies the entrypoint and assets.
 * @param mode - Vite mode. A plain Vite build defaults to production mode even locally.
 * @param env - Explicit stage and local simulation controls from the launcher.
 * @returns The Worker configuration for exactly one environment.
 */
export function hypeConfig(
  mode: string | undefined,
  env: NodeJS.ProcessEnv,
): { accountId: string; worker: WorkerConfig } {
  const target = env.CLOUDFLARE_ENV
  const local = env.HYPE_LOCAL_R2 === '1'
  if (
    target &&
    (local ||
      !['preview', 'production'].includes(target) ||
      (mode !== 'development' && mode !== target))
  ) {
    throw new Error('Cloudflare environment and Vite mode disagree')
  }
  if (
    env.HYPE_DEV_PERSONA &&
    (!local || target || mode === 'preview' || mode === 'production')
  ) {
    throw new Error('Development personas require local bindings')
  }
  const path = local ? 'cloudflare.resources.local.jsonc' : 'cloudflare.resources.jsonc'
  const root = inventory.parse(readResources(path))
  const selected =
    target === 'preview' || target === 'production' ? root.env?.[target] : root
  if (!selected || selected.vars.ENVIRONMENT !== (target || 'local')) {
    throw new Error('Unexpected Worker environment')
  }
  const db = selected.d1_databases[0]
  const suffix = target === 'production' ? 'prod' : target || 'local'
  if (
    db.binding !== 'DB' ||
    db.database_name !== `hype-db-${suffix}` ||
    (!target && db.remote)
  ) {
    throw new Error('Unexpected Cloudflare database binding')
  }

  const bindingsByName: NonNullable<WorkerConfig['env']> = {}
  for (const [key, value] of Object.entries(selected.vars)) {
    bindingsByName[key] =
      typeof value === 'string' ? bindings.text(value) : bindings.json(value)
  }
  for (const key of selected.secrets?.required ?? [])
    bindingsByName[key] = bindings.secret()
  bindingsByName.DB = bindings.d1({
    id: db.database_id,
    name: db.database_name,
    dev: { remote: db.remote },
  })
  for (const bucket of selected.r2_buckets) {
    bindingsByName[bucket.binding] = bindings.r2({
      name: bucket.bucket_name,
      dev: { remote: bucket.remote },
    })
  }
  for (const service of selected.services) {
    bindingsByName[service.binding] = bindings.worker({
      worker: service.service,
      exportName: service.entrypoint,
      dev: { remote: service.remote },
    })
  }
  for (const item of selected.queues.producers) {
    bindingsByName[item.binding] = bindings.queue({ name: item.queue })
  }
  for (const item of selected.ratelimits) {
    bindingsByName[item.name] = bindings.rateLimit({
      namespace: item.namespace_id,
      simple: item.simple,
    })
  }
  for (const item of selected.send_email) {
    bindingsByName[item.name] = bindings.sendEmail({ dev: { remote: item.remote } })
  }
  for (const item of selected.analytics_engine_datasets ?? []) {
    bindingsByName[item.binding] = bindings.analyticsEngineDataset({
      name: item.dataset,
    })
  }
  if (selected.images) bindingsByName[selected.images.binding] = bindings.images()

  return {
    accountId: root.account_id,
    worker: {
      name: selected.name,
      compatibilityDate: root.compatibility_date,
      // Hosted Places requests must reject redirects before forwarding credentials.
      // The pinned local workerd predates this opt-in flag.
      compatibilityFlags: target
        ? [...new Set([...root.compatibility_flags, 'fetch_redirect_error'])]
        : root.compatibility_flags,
      workersDev: root.workers_dev,
      previewUrls: root.preview_urls,
      observability: root.observability,
      placement: selected.placement,
      domains: selected.routes?.map(route => route.pattern),
      env: bindingsByName,
    },
  }
}
