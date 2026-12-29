import { test, expect } from '@playwright/test'
test('align the compact location header and policy control', async ({ page }) => {
  test.setTimeout(85000)
  await page.setViewportSize({ width: 1680, height: 1020 })
  expect(
    (await page.goto('/admin', { waitUntil: 'domcontentloaded' })).ok(),
  ).toBeTruthy()
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/features/elnBook00011#location', {
    waitUntil: 'domcontentloaded',
  })
  const widget = page.locator('[data-location-widget]:visible').first()
  await expect(widget.locator('a').first()).toBeVisible({ timeout: 30000 })
  const row = widget.locator('xpath=ancestor::*[@data-compact][1]')
  await expect(row.getByText('Future update policy')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const dims = await widget.evaluate(w => {
    const mid = e => {
      const r = e.getBoundingClientRect()
      return r.top + r.height / 2
    }
    return [
      mid(w.querySelector('svg')) - mid(w.querySelector('a')),
      w.closest('[data-compact]').offsetHeight,
    ]
  })
  // biome-ignore lint/suspicious/noUndeclaredEnvVars: managed browser evidence.
  await row.screenshot({ path: process.env.DEV_RUNNER_ARTIFACTS + '/header.png' })
  expect(Math.abs(dims[0])).toBeLessThan(1)
  expect(dims[1]).toBeLessThan(55)
  for (const mode of ['view', 'edit']) {
    if (mode === 'edit')
      await page.getByRole('button', { name: 'Edit', exact: true }).click()
    await page.waitForTimeout(1800)
    for (const field of ['websites', 'socials']) {
      const c = page.locator('[data-contact=' + field + ']:visible').first()
    }
  }
})
