// CLOUDFLARE
import { defineConfig } from 'cf/config'
// CONFIGURATION
import { hypeConfig } from './scripts/cloud/config.ts'

// During the transition D1 tooling and the adapter share one resource inventory.
export default defineConfig(({ mode }) => hypeConfig(mode, process.env))
