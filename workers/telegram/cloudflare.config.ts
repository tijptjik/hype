// CLOUDFLARE
import { bindings, defineConfig, exports as workerExports } from 'cf/config'
import * as entrypoint from './src/index.ts' with { type: 'cf-worker' }
// CONFIGURATION
import { messagingStage } from '../../scripts/messaging/cloudflare.ts'

export default defineConfig(({ mode }) => {
  const stage = messagingStage(mode)
  const name = `hype-telegram-${stage}`
  return {
    worker: {
      name,
      entrypoint,
      compatibilityDate: '2026-11-03',
      workersDev: false,
      previewUrls: false,
      compatibilityFlags: ['nodejs_compat'],
      observability: { enabled: true },
      exports: { TelegramAccount: workerExports.durableObject({ storage: 'sqlite' }) },
      env: {
        ACCOUNTS: bindings.durableObject({
          worker: name,
          exportName: 'TelegramAccount',
        }),
        TELEGRAM_API_ID: bindings.secret(),
        TELEGRAM_API_HASH: bindings.secret(),
      },
    },
  }
})
