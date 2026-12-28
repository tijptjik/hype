import { resolve } from 'node:path'
import { hypeConfig } from '../../scripts/cloud/config'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  deployWorker,
  shouldTreatDeployErrorAsSuccess,
} from '../../scripts/cloud/deploy-worker'

const mocks = vi.hoisted(() => ({
  preserveRoutes: vi.fn(),
  writeFile: vi.fn(),
  rm: vi.fn(),
  cp: vi.fn(),
  mkdtemp: vi.fn(async () => '/tmp/hype-deploy-test'),
}))
vi.mock('../../scripts/cloud/hub-domain-deploy', () => ({
  preserveHubDomainRoutes: mocks.preserveRoutes,
}))
vi.mock('node:fs/promises', () => ({
  writeFile: mocks.writeFile,
  rm: mocks.rm,
  cp: mocks.cp,
  mkdtemp: mocks.mkdtemp,
}))

/**
 * Supplies only local configuration and an injected process executor for deployment tests.
 * @param spawn Mock process executor; never starts a real deployment.
 * @param target Environment of the simulated build.
 * @returns Nothing.
 */
function mockRuntime(spawn: ReturnType<typeof vi.fn>, target = 'preview'): void {
  const expected = hypeConfig(target, { CLOUDFLARE_ENV: target })
  vi.stubEnv('CLOUDFLARE_ACCOUNT_ID', expected.accountId)
  vi.stubGlobal('Bun', {
    spawn,
    file: (path: string) => ({
      json: async () =>
        path.endsWith('/config.json')
          ? {
              producer: { name: '@sveltejs/adapter-cloudflare' },
              buildContext: { mode: target, isPreview: false },
              settings: { accountId: expected.accountId },
            }
          : {
              ...expected.worker,
              manifest: { mainModule: 'index.js' },
              env: { ...expected.worker.env, ASSETS: { type: 'assets' } },
            },
    }),
  })
}

describe('shouldTreatDeployErrorAsSuccess', () => {
  it('rejects the old breadline.hk DNS collision after upload', () => {
    const output = `
Uploaded hype-prod (20.60 sec)

✘ [ERROR] A request to the Cloudflare API (/accounts/***/workers/scripts/hype-prod/domains/records) failed.

  Hostname 'breadline.hk' already has externally managed DNS records (A, CNAME, etc). Either delete them, try a different hostname, or use the option 'override_existing_dns_record' to override. [code: 100117]
`

    expect(shouldTreatDeployErrorAsSuccess(output, 'production')).toBe(false)
  })

  it('rejects the same DNS collision before the worker upload completes', () => {
    const output = `
✘ [ERROR] A request to the Cloudflare API (/accounts/***/workers/scripts/hype-prod/domains/records) failed.

  Hostname 'breadline.hk' already has externally managed DNS records (A, CNAME, etc). Either delete them, try a different hostname, or use the option 'override_existing_dns_record' to override. [code: 100117]
`

    expect(shouldTreatDeployErrorAsSuccess(output, 'production')).toBe(false)
  })

  it('rejects unrelated domain failures', () => {
    const output = `
Uploaded hype-prod (20.60 sec)

✘ [ERROR] A request to the Cloudflare API (/accounts/***/workers/scripts/hype-prod/domains/records) failed.

  Hostname 'hype.hk' already has externally managed DNS records (A, CNAME, etc). Either delete them, try a different hostname, or use the option 'override_existing_dns_record' to override. [code: 100117]
`

    expect(shouldTreatDeployErrorAsSuccess(output, 'production')).toBe(false)
  })

  it('rejects generic production domain trigger failures after upload', () => {
    const output = `
✘ [ERROR] Some triggers failed to deploy for hype-prod:
    - A request to the Cloudflare API (/accounts/***/workers/scripts/hype-prod/domains/records) failed.

Uploaded hype-prod (11.93 sec)
Deployed hype-prod triggers (1.96 sec)
  Producer for hype-map-render-jobs-prod
  Producer for hype-asset-render-jobs-prod
`

    expect(shouldTreatDeployErrorAsSuccess(output, 'production')).toBe(false)
  })

  it('rejects generic preview domain trigger failures', () => {
    const output = `
✘ [ERROR] Some triggers failed to deploy for hype-preview:
    - A request to the Cloudflare API (/accounts/***/workers/scripts/hype-preview/domains/records) failed.

Uploaded hype-preview (11.93 sec)
`

    expect(shouldTreatDeployErrorAsSuccess(output, 'preview')).toBe(false)
  })
})

describe('database worker deployment', () => {
  beforeEach(() => {
    mocks.preserveRoutes
      .mockReset()
      .mockResolvedValue([{ pattern: 'retained.example.test', custom_domain: true }])
    mocks.writeFile.mockReset().mockResolvedValue(undefined)
    mocks.rm.mockReset().mockResolvedValue(undefined)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('stops before deploying the app when the division worker fails', async () => {
    const spawn = vi.fn().mockReturnValue({ exited: Promise.resolve(1) })
    mockRuntime(spawn, 'production')
    expect(await deployWorker('production')).toBe(1)
    expect(spawn).toHaveBeenCalledTimes(1)
    expect(spawn.mock.calls[0][0]).toEqual([
      'bun',
      'wrangler',
      'deploy',
      '--config',
      'workers/division-refresh/wrangler.jsonc',
      '--env',
      'production',
    ])
  })

  it('deploys both matching database workers before the preview app', async () => {
    const spawn = vi
      .fn()
      .mockReturnValueOnce({ exited: Promise.resolve(0) })
      .mockReturnValueOnce({ exited: Promise.resolve(0) })
      .mockReturnValueOnce({
        exited: Promise.resolve(0),
        stdout: new ReadableStream({
          start(controller) {
            controller.close()
          },
        }),
        stderr: new ReadableStream({
          start(controller) {
            controller.close()
          },
        }),
      })
    mockRuntime(spawn)
    expect(await deployWorker('preview')).toBe(0)
    expect(spawn.mock.calls.map(call => call[0])).toEqual([
      [
        'bun',
        'wrangler',
        'deploy',
        '--config',
        'workers/division-refresh/wrangler.jsonc',
        '--env',
        'preview',
      ],
      [
        'bun',
        'wrangler',
        'deploy',
        '--config',
        'workers/location-refresh/wrangler.jsonc',
        '--env',
        'preview',
      ],
      [resolve('node_modules/.bin/cf'), 'deploy', '--prebuilt', '--mode', 'preview'],
    ])
    expect(spawn.mock.calls[2][1].cwd).toBe('/tmp/hype-deploy-test')
    expect(JSON.parse(mocks.writeFile.mock.calls[0][1]).domains).toEqual([
      'retained.example.test',
    ])
    expect(mocks.rm).toHaveBeenCalledExactlyOnceWith('/tmp/hype-deploy-test', {
      recursive: true,
      force: true,
    })
  })

  it('rejects a preview build selected for production before any Worker is deployed', async () => {
    const spawn = vi.fn()
    mockRuntime(spawn, 'preview')
    await expect(deployWorker('production')).rejects.toThrow('deployment target')
    expect(spawn).not.toHaveBeenCalled()
  })

  it('does not start deployment when domain inventory cannot be preserved', async () => {
    const spawn = vi.fn()
    mockRuntime(spawn)
    mocks.preserveRoutes.mockRejectedValue(new Error('Inventory unavailable'))
    await expect(deployWorker('preview')).rejects.toThrow('Inventory unavailable')
    expect(spawn).not.toHaveBeenCalled()
    expect(mocks.writeFile).not.toHaveBeenCalled()
  })
})
