// PLAYWRIGHT
import { expect, test } from '@playwright/test'

// This test writes to a disposable Project with incomplete Profile translations.
// biome-ignore lint/suspicious/noUndeclaredEnvVars: opt-in fixture for direct Playwright runs outside Turbo.
const projectId = process.env.HYPE_DISPOSABLE_PROJECT_ID
test('Project ID links preserve Fields and translation review retains new properties', async ({
  page,
}) => {
  test.skip(!projectId, 'Requires a disposable Project ID')
  test.setTimeout(90000)
  page.setDefaultTimeout(7000)
  await page.setViewportSize({ width: 1800, height: 1080 })
  expect((await page.goto('/admin')).ok()).toBeTruthy()
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await expect(
    page.getByText('Local development: Admin', { exact: true }),
  ).toBeVisible()
  const button = name => page.getByRole('button', { name, exact: true })
  const alias = `/admin/projects/${encodeURIComponent(projectId)}?probe=1#fields`
  await page.goto(alias)
  await page.waitForURL(url => url.pathname !== alias.split('?')[0])
  await expect(button('Edit')).toBeVisible()
  const canonical = new URL(page.url())
  expect(canonical.pathname).not.toBe(alias.split('?')[0])
  expect(canonical.search + canonical.hash).toBe('?probe=1#fields')
  await button('Edit').click()
  await button('New').click()
  const key = page.locator('input[name^="data.properties[0].key"]').first()
  const suffix = Date.now()
  const label = `Project field ${suffix}`
  await key.fill(`field_${suffix}`)
  await page
    .locator('article')
    .filter({ has: key })
    .last()
    .getByText('—', { exact: true })
    .first()
    .click()
  await page
    .locator('input[name^="data.properties[0].i18n.en.label"]:visible')
    .fill(label)
  await page.keyboard.press('Tab')
  await button('Multilingual').click()
  for (const locale of ['en', 'zh-Hant', 'zh-Hans']) {
    const option = page.locator(`[aria-label="Option 1 ${locale}"]`).first()
    await option.fill('One')
    await option.blur()
  }
  await button('Save').click()
  const tabs = page.getByRole('navigation', { name: 'Tabs with missing translations' })
  await expect(tabs.getByRole('button', { name: /^Profile/ })).toBeVisible()
  await expect(tabs.getByRole('button', { name: /^Fields/ })).toBeVisible()
  // Each missing tab requires its own decision before the original save resumes.
  await button('Continue without translation').click()
  await button('Continue without translation').click()
  await expect(button('Edit')).toBeVisible({ timeout: 20000 })
  for (const url of [canonical.href, alias]) {
    await page.goto(url)
    await expect(page).toHaveURL(canonical.href)
    await expect(page.getByText(label, { exact: true }).first()).toBeVisible()
  }
})
