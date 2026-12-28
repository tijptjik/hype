// CLOUDFLARE
import { bindings, defineConfig, exports as workerExports } from 'cf/config'
import * as entrypoint from './src/index.ts' with { type: 'cf-worker' }
// CONFIGURATION
import { messagingStage } from '../../scripts/messaging/cloudflare.ts'

export default defineConfig(({ mode }) => {
  const stage = messagingStage(mode)
  const name = `hype-whatsover-${stage}`
  return {
    worker: {
      name,
      entrypoint,
      compatibilityDate: '2026-11-02',
      workersDev: false,
      previewUrls: false,
      compatibilityFlags: ['nodejs_compat'],
      observability: { enabled: true, headSamplingRate: 1 },
      exports: { WhatsoverAccount: workerExports.durableObject({ storage: 'sqlite' }) },
      env: {
        ACCOUNTS: bindings.durableObject({
          worker: name,
          exportName: 'WhatsoverAccount',
        }),
        RELAY: bindings.worker({ worker: `hype-whatsover-relay-${stage}` }),
      },
    },
  }
})
