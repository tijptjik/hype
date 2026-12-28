// NODE
import { join } from 'node:path'
// TYPES
import type { Page } from '@playwright/test'

/**
 * Serve the packaged Recorder on the forwarded Hype origin.
 * @param page Isolated managed Chrome page.
 * @returns Once the Recorder entry page has loaded.
 */
export async function openBundle(page: Page): Promise<void> {
  const build = join(process.cwd(), 'apps/recorder/build')
  await page.route('**/preferences.js', route =>
    route.fulfill({
      path: join(build, 'preferences.js'),
      contentType: 'text/javascript',
    }),
  )
  await page.route('**/icon.png', route =>
    route.fulfill({ path: join(build, 'icon.png') }),
  )
  await page.route('**/_app/immutable/**', route =>
    route.fulfill({ path: join(build, new URL(route.request().url()).pathname) }),
  )
  await page.route(
    url => url.pathname === '/',
    route =>
      route.fulfill({ path: join(build, 'index.html'), contentType: 'text/html' }),
  )
  await page.goto('/')
}
