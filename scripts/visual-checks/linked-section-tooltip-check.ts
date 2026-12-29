import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
const base = process.env.PLAYWRIGHT_BASE_URL
const output = process.env.DEV_RUNNER_ARTIFACTS
if (!base || !output) throw Error('Run through dev-remote chrome')
const browser = await chromium.launch({
  channel: 'chrome',
  headless: false,
  args: ['--ozone-platform=x11', `--class=${process.env.DEV_RUNNER_CHROME_CLASS}`],
})
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  await page.goto(base)
  const session = await (await page.request.get(`${base}/api/auth/get-session`)).json()
  assert.equal(session?.user?.id, 'hype-local-agent-admin')
  const response = await page.goto(`${base}/admin/features/vg0uryG54sIM#location`)
  assert(response?.ok())
  assert(new URL(page.url()).pathname.startsWith('/admin/'))
  const submits: string[] = []
  await page.route('**/*', async route => {
    if (
      route.request().method() === 'POST' &&
      route.request().url().includes('featureForm')
    ) {
      submits.push(route.request().url())
      await route.abort()
    } else await route.continue()
  })
  await page.getByRole('button', { name: 'Location', exact: true }).click()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  const section = page.locator('[data-linked-field="names"]')
  await section.waitFor()
  const original = await section.getAttribute('data-linked-mode')
  const address = page.locator('[data-linked-field="location"]')
  const addressMode = await address.getAttribute('data-linked-mode')
  for (const mode of ['community', 'internal', original]) {
    await section.locator(`[data-destination="${mode}"]`).click()
    assert.equal(await section.getAttribute('data-linked-mode'), mode)
    assert.equal(await address.getAttribute('data-linked-mode'), addressMode)
    await section.getByRole('switch').hover()
    const help = page.getByRole('tooltip')
    await help.waitFor()
    assert(
      (await help.innerText()).includes(
        mode === 'community' ? 'immediately' : 'organisation',
      ),
    )
    await page.screenshot({ path: `${output}/linked-section-${mode}.png` })
  }
  assert.deepEqual(submits, [])
} finally {
  await browser.close()
}
