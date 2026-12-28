// CLOUDFLARE
import { bindings, defineConfig } from 'cf/config'
// CONFIGURATION
import { messagingStage } from '../../scripts/messaging/cloudflare.ts'

export default defineConfig(({ mode }) => {
  const stage = messagingStage(mode)
  const name = `hype-whatsover-voice-${stage}`
  return {
    worker: {
      name,
      entrypoint: './src/index.ts',
      compatibilityDate: '2026-11-02',
      workersDev: true,
      previewUrls: false,
      compatibilityFlags: ['nodejs_compat'],
      observability: { enabled: true, headSamplingRate: 1 },
      env: {
        VOICE: bindings.worker({
          worker: `hype-whatsover-${stage}`,
          exportName: 'VoiceGateway',
        }),
      },
    },
  }
})
