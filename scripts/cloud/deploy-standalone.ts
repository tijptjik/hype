// NODE
import { cp, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
// CONFIGURATION
import { services, standaloneConfig } from './standalone'

/**
 * Reject stale, cross-environment or incomplete Worker outputs before upload.
 * @param expected Selected account and service settings.
 * @param mode Requested release target.
 * @param root Build metadata from the isolated CF output.
 * @param config Serialized Worker configuration and module manifest.
 * @returns Nothing when the bundle matches.
 */
export function verifyStandaloneBuild(
  expected: ReturnType<typeof standaloneConfig>,
  mode: 'preview' | 'production',
  root: {
    producer?: { name?: string }
    settings?: { accountId?: string }
    buildContext?: { mode?: string; isPreview?: boolean }
  },
  config: {
    manifest?: { mainModule?: string; modules?: Record<string, { type: string }> }
    [key: string]: unknown
  },
): void {
  // CF replaces the source entrypoint with a module manifest and drops undefined fields.
  const { entrypoint: _entrypoint, ...settings } = expected.worker
  const { manifest, ...built } = config
  if (
    root.producer?.name !== '@cloudflare/vite-plugin' ||
    root.settings?.accountId !== expected.accountId ||
    root.buildContext?.mode !== mode ||
    root.buildContext.isPreview !== false ||
    manifest?.mainModule !== 'index.js' ||
    !isDeepStrictEqual(built, JSON.parse(JSON.stringify(settings)))
  )
    throw new Error('Standalone build does not match the deployment target')
  if (
    settings.name.startsWith('hype-asset-service-') &&
    !Object.values(manifest.modules ?? {}).some(module => module.type === 'wasm')
  )
    throw new Error('Asset Worker is missing its WebAssembly codecs')
}

/**
 * Build a fresh standalone bundle and verify the isolated copy before CF receives it.
 * @param args Service, target and optional explicit upload flag.
 * @returns Build or CF exit status.
 * @remarks No arguments may be forwarded to override the target or provision resources.
 */
export async function deployStandalone(args: string[]): Promise<number> {
  const [name, mode, action] = args
  const service = services.find(item => item === name)
  if (
    !service ||
    (mode !== 'preview' && mode !== 'production') ||
    args.length > 3 ||
    (action !== undefined && action !== '--deploy' && action !== '--dry-run')
  ) {
    throw new Error('Expected <service> <preview|production> [--dry-run|--deploy]')
  }
  const expected = standaloneConfig(service, mode)
  if (
    process.env.CLOUDFLARE_ACCOUNT_ID &&
    process.env.CLOUDFLARE_ACCOUNT_ID !== expected.accountId
  )
    throw new Error('Cloudflare account mismatch')
  // Location validation imports generated translations even in a clean Worker checkout.
  if (service === 'location-refresh') {
    const messages = await Bun.spawn(['bun', 'run', 'i18n:build'], {
      stdout: 'inherit',
      stderr: 'inherit',
    }).exited
    if (messages !== 0) return messages
  }
  const cwd = resolve('workers', service)
  const build = Bun.spawn(
    [
      resolve('node_modules/.bin/vite'),
      'build',
      '--config',
      resolve('scripts/cloud/standalone.vite.ts'),
      '--mode',
      mode,
    ],
    { cwd, stdout: 'inherit', stderr: 'inherit' },
  )
  const code = await build.exited
  if (code !== 0) return code

  // Never let another build change the target between inspection and upload.
  const directory = await mkdtemp(join(tmpdir(), 'hype-standalone-'))
  try {
    const output = '.cloudflare/output/v1'
    await cp(join(cwd, output), join(directory, output), { recursive: true })
    const root = await Bun.file(join(directory, output, 'config.json')).json()
    const config = await Bun.file(
      join(directory, output, 'workers/default/worker.config.json'),
    ).json()
    verifyStandaloneBuild(expected, mode, root, config)
    const command = [
      resolve('node_modules/.bin/cf'),
      'deploy',
      '--prebuilt',
      '--mode',
      mode,
      '--no-provision',
    ]
    if (action !== '--deploy') command.push('--dry-run')
    return await Bun.spawn(command, {
      cwd: directory,
      stdout: 'inherit',
      stderr: 'inherit',
    }).exited
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}
if (import.meta.main) process.exit(await deployStandalone(process.argv.slice(2)))
