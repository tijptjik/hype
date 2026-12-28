// VITE
import { defineConfig } from 'vite'
import { cloudflare } from '@cloudflare/vite-plugin'

export default defineConfig(({ mode }) => ({
  tsconfig: '../../scripts/cloud/tsconfig.standalone.json',
  plugins: [
    cloudflare({
      types: { generate: false },
      persistState: { path: '../../.wrangler/state/asset-service' },
      remoteBindings: mode === 'development',
    }),
  ],
}))
