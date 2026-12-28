// CLOUDFLARE
import { bindings, defineConfig } from 'cf/config'
// CONFIGURATION
import { messagingStage } from '../../scripts/messaging/cloudflare.ts'

export default defineConfig(({ mode }) => {
  const stage = messagingStage(mode)
  const name = `hype-telegram-calls-${stage}`
  return {
    worker: {
      name,
      entrypoint: './src/index.ts',
      compatibilityDate: '2026-11-03',
      workersDev: true,
      previewUrls: false,
      env: {
        CALLS: bindings.worker({
          worker: `hype-telegram-${stage}`,
          exportName: 'CallGateway',
        }),
      },
    },
  }
})
