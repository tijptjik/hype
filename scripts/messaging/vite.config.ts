// NODE
import { basename } from 'node:path'
// VITE
import { defineConfig } from 'vite'
import { cloudflare } from '@cloudflare/vite-plugin'
// LOCAL DEVELOPMENT
import { workerPlan } from './dev-worker.ts'

export default defineConfig(({ command, mode }) => {
  if (command === 'serve' && mode !== 'development')
    throw new Error('Messaging development requires local bindings')
  const plan =
    command === 'serve' ? workerPlan(basename(process.cwd()), process.env) : undefined
  return {
    server: {
      fs: {
        deny: [
          '.env',
          '.env.*',
          '**/.dev.vars*',
          '**/.cloudflare/**',
          '**/.wrangler/**',
          '*.{crt,pem,key,pfx,p12,p8,jks}',
          '**/.git/**',
        ],
      },
    },
    plugins: [
      cloudflare({
        remoteBindings: false,
        types: { generate: false },
        inspectorPort: plan?.inspectorPort,
        persistState: plan?.persistTo ? { path: plan.persistTo } : false,
      }),
    ],
  }
})
