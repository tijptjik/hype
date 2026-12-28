// NODE
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { exit, stderr, stdout } from 'node:process'
// DOMAIN
import { hypeConfig } from './config'
import { preserveHubDomainRoutes } from './hub-domain-deploy'

type DeployTarget = 'preview' | 'production'

const DEPLOY_TARGETS: Record<
  DeployTarget,
  { name: string; env: string; toleratedHostnames: string[] }
> = {
  preview: {
    name: 'hype-preview',
    env: 'preview',
    toleratedHostnames: [],
  },
  production: {
    name: 'hype-prod',
    env: 'production',
    toleratedHostnames: [],
  },
}

/**
 * Determines whether a Wrangler deploy failure is safe to tolerate because the
 * worker upload completed and only custom-domain DNS attachment failed.
 *
 * @param output Combined Wrangler stdout and stderr output.
 * @param target Deployment target being executed.
 * @returns True when the failure matches the known externally managed DNS case.
 */
export const shouldTreatDeployErrorAsSuccess = (
  output: string,
  target: DeployTarget,
): boolean => {
  const { name, toleratedHostnames } = DEPLOY_TARGETS[target]

  if (!output.includes(`Uploaded ${name}`)) {
    return false
  }

  if (!output.includes('[code: 100117]')) {
    return false
  }

  if (!output.includes('already has externally managed DNS records')) {
    return false
  }

  return toleratedHostnames.some(hostname => output.includes(`Hostname '${hostname}'`))
}

/** Deploy both database consumers before the application can enqueue new work.
 * @param target Explicit deployment environment.
 * @param run Command executor, injectable for fail-closed orchestration tests.
 * @returns First failing exit code, or zero when both consumers deployed.
 * @remarks The deployment command applies pending D1 migrations before starting Workers.
 */
export async function deployDatabaseConsumers(
  target: DeployTarget,
  run: (command: string[]) => Promise<number> = async command => {
    const child = Bun.spawn(command, { stdout: 'inherit', stderr: 'inherit' })
    return child.exited
  },
): Promise<number> {
  for (const consumer of ['division-refresh', 'location-refresh']) {
    const status = await run([
      'bun',
      'wrangler',
      'deploy',
      '--config',
      `workers/${consumer}/wrangler.jsonc`,
      '--env',
      target,
    ])
    if (status !== 0) return status
  }
  return 0
}

/**
 * Deploys a prebuilt CF Worker for the requested environment.
 *
 * @param target Deployment target being executed.
 * @returns Process exit code.
 */
export const deployWorker = async (target: DeployTarget): Promise<number> => {
  const { name, env } = DEPLOY_TARGETS[target]

  // CF replaces domain registrations. Snapshot the build before validating it so
  // another build cannot swap targets while we inventory the live assignments.
  const directory = await mkdtemp(join(tmpdir(), 'hype-deploy-'))
  try {
    const outputDir = join(directory, '.cloudflare/output/v1')
    await cp('.cloudflare/output/v1', outputDir, { recursive: true })
    const configPath = join(outputDir, 'workers/default/worker.config.json')
    const root = await Bun.file(join(outputDir, 'config.json')).json()
    const config = await Bun.file(configPath).json()
    const expected = hypeConfig(target, { CLOUDFLARE_ENV: target })
    const database = expected.worker.env?.DB
    if (
      root.producer?.name !== '@sveltejs/adapter-cloudflare' ||
      root.buildContext?.mode !== env ||
      root.buildContext.isPreview !== false ||
      root.settings?.accountId !== expected.accountId ||
      (process.env.CLOUDFLARE_ACCOUNT_ID &&
        process.env.CLOUDFLARE_ACCOUNT_ID !== expected.accountId) ||
      config.name !== name ||
      config.env?.ENVIRONMENT?.value !== env ||
      config.env.DB?.type !== 'd1' ||
      !database ||
      database.type !== 'd1' ||
      config.env.DB.name !== database.name ||
      config.env.DB.id !== database.id ||
      config.manifest?.mainModule !== 'index.js' ||
      config.env.ASSETS?.type !== 'assets' ||
      JSON.stringify(config.domains) !== JSON.stringify(expected.worker.domains)
    )
      throw new Error('Cloudflare build does not match the deployment target')

    const routes = await preserveHubDomainRoutes(
      {
        CLOUDFLARE_ACCOUNT_ID: expected.accountId,
        HUB_DOMAINS_API_TOKEN:
          process.env.HUB_DOMAINS_API_TOKEN ?? process.env.CLOUDFLARE_API_TOKEN,
      },
      name,
      config.domains,
    )
    // Only the private copy receives live domains. Leave the build reproducible.
    config.domains = routes.map(route =>
      typeof route === 'string' ? route : route.pattern,
    )
    await writeFile(configPath, JSON.stringify(config), { mode: 0o600 })
    // Keep both database consumers compatible with the application release.
    const refreshExitCode = await deployDatabaseConsumers(target)
    if (refreshExitCode !== 0) return refreshExitCode

    const command = [
      resolve('node_modules/.bin/cf'),
      'deploy',
      '--prebuilt',
      '--mode',
      target,
    ]
    const child = Bun.spawn(command, {
      cwd: directory,
      stdout: 'pipe',
      stderr: 'pipe',
    })

    const [stdoutText, stderrText, exitCode] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ])

    stdout.write(stdoutText)
    stderr.write(stderrText)

    const output = [stdoutText, stderrText].filter(Boolean).join('\n')

    if (exitCode === 0) {
      return exitCode
    }

    // Allow deploy success when the CLI only failed while re-attaching a known
    // future domain that still has external DNS in place.
    if (shouldTreatDeployErrorAsSuccess(output, target)) {
      console.warn(
        `CF deployed ${name} but could not attach a tolerated custom domain. Continuing with success.`,
      )
      return 0
    }

    return exitCode
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

if (typeof Bun !== 'undefined' && import.meta.main) {
  const targetArg = Bun.argv[2]

  if (targetArg !== 'preview' && targetArg !== 'production') {
    console.error('Usage: bun run scripts/cloud/deploy-worker.ts <preview|production>')
    exit(1)
  }

  exit(await deployWorker(targetArg))
}
