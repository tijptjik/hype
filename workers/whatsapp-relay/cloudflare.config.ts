// CLOUDFLARE
import {
  bindings,
  defineConfig,
  defineContainer,
  exports as workerExports,
} from 'cf/config'
// CONFIGURATION
import { messagingStage } from '../../scripts/messaging/cloudflare.ts'

export default defineConfig(({ mode }) => {
  const stage = messagingStage(mode)
  const name = `hype-whatsover-relay-${stage}`
  // Preserve the original application name derived from the top-level Worker and class.
  const relay = defineContainer({
    name:
      'hype-whatsover-relay-prod-whatsoverrelay' +
      (stage === 'prod' ? '' : '-' + stage),
    schedulingPolicy: 'durable-object',
    images: { base: { dockerfile: '../../packages/whatsapp-relay-native/Dockerfile' } },
  })
  return {
    containers: [relay],
    worker: {
      name,
      entrypoint: './src/index.ts',
      compatibilityDate: '2026-11-02',
      workersDev: false,
      previewUrls: false,
      compatibilityFlags: ['nodejs_compat'],
      observability: { enabled: true, headSamplingRate: 1 },
      exports: {
        WhatsoverRelay: workerExports.durableObject({
          storage: 'sqlite',
          container: relay,
        }),
      },
      env: {
        RELAYS: bindings.durableObject({ worker: name, exportName: 'WhatsoverRelay' }),
      },
    },
  }
})
