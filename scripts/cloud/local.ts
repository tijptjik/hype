// NODE
import { resolve } from 'node:path'
// CLOUDFLARE
import { Miniflare } from 'miniflare'
import { bindings } from 'cf/config'
// CONFIGURATION
import { hypeConfig } from './config.ts'
import { standaloneConfig } from './standalone.ts'

export type LocalPlatform<Env> = { env: Env; dispose: () => Promise<void> }

/**
 * Open only local D1 and R2 bindings from the CF inventory.
 * @param options Final state directory (including v3), false for temporary storage, or the asset service.
 * @returns The script bindings and a disposer for the workerd process.
 * @remarks No dev secrets, remote services or application code are loaded.
 */
export async function openLocal<Env = Record<string, unknown>>(
  options: { state?: string | false; assets?: boolean } = {},
): Promise<LocalPlatform<Env>> {
  const { worker } = options.assets
    ? standaloneConfig('asset-service', 'simulated')
    : hypeConfig('development', { HYPE_LOCAL_R2: '1' })
  const env: Record<
    string,
    ReturnType<typeof bindings.d1> | ReturnType<typeof bindings.r2>
  > = {}
  for (const [key, binding] of Object.entries(worker.env ?? {})) {
    if (!binding) continue
    if (binding.type !== 'd1' && binding.type !== 'r2') continue
    if (binding.dev?.remote) throw new Error(`Refusing remote binding: ${key}`)
    if (binding.type === 'd1')
      env[key] = bindings.d1({ name: binding.name, id: binding.id })
    else env[key] = bindings.r2({ name: binding.name })
  }
  const state =
    options.state ??
    (options.assets ? '.wrangler/state/asset-service/v3' : '.wrangler/state/v3')
  if (state === '') throw new Error('Empty Cloudflare state directory')
  const runtime = new Miniflare({
    cf: false,
    host: '127.0.0.1',
    enableDevRegistry: false,
    resourcePersistencePath: state === false ? undefined : resolve(state),
    workers: [
      {
        config: {
          name: 'hype-local-tools',
          compatibilityDate: worker.compatibilityDate,
          env,
          manifest: {
            mainModule: 'index.js',
            modules: {
              'index.js': {
                type: 'esm',
                contents:
                  'export default { fetch() { return new Response(null,{status:404}) } }',
              },
            },
          },
        },
      },
    ],
  })
  try {
    return { env: await runtime.getBindings<Env>(), dispose: () => runtime.dispose() }
  } catch (error) {
    await runtime.dispose()
    throw error
  }
}
