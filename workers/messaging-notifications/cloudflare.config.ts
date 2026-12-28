// CLOUDFLARE
import { bindings, defineConfig, exports as workerExports } from 'cf/config'
// CONFIGURATION
import { messagingStage } from '../../scripts/messaging/cloudflare.ts'

export default defineConfig(({ mode }) => {
  const stage = messagingStage(mode)
  if (stage !== 'local') throw new Error('Notifications are local only')
  const name = `hype-messaging-notifications-${stage}`
  return {
    worker: {
      name,
      entrypoint: './index.ts',
      compatibilityDate: '2026-11-03',
      workersDev: false,
      previewUrls: false,
      compatibilityFlags: ['nodejs_compat'],
      exports: {
        NotificationDelivery: workerExports.durableObject({ storage: 'sqlite' }),
      },
      env: {
        DELIVERY: bindings.durableObject({
          worker: name,
          exportName: 'NotificationDelivery',
        }),
        WHATSOVER: bindings.worker({ worker: `hype-whatsover-${stage}` }),
        TELEGRAM: bindings.worker({ worker: `hype-telegram-${stage}` }),
        DB: bindings.d1({
          name: 'hype-db-local',
          id: '6757bbf2-ac2c-4323-b73a-0a48f0c41d62',
        }),
      },
    },
  }
})
