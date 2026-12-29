// PLAYWRIGHT
import { expect, test } from '@playwright/test'

// Requires the published annual import and the three historical ELN layers.
test('public archive, book links and copy controls @mobile', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.setViewportSize({ width: 390, height: 844 })
  const response = await page.goto('/event-preview/eln')
  expect(response.status()).toBe(200)
  expect(response.headers()['set-cookie']).toBeUndefined()
  await expect(page.locator('option')).toHaveText(['2027', '2026', '2025', '2024'])
  await expect(page.locator('[data-starts]')).toHaveCount(9)
  await page.getByRole('button', { name: '18:30' }).click()
  await expect(page.getByRole('button', { name: '18:30' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.getByRole('navigation').getByText('Spain').click()
  await expect(page.locator('time')).toHaveCount(9)
  await expect(page.getByRole('heading', { name: 'The Family' })).toBeVisible()
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390)
  await page.getByText('Copy listing').click()
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain('Spanish World')
  await page.getByText('Copy permanent link').click()
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain('/event-preview/eln/2027/spain')
  await page.getByLabel('Edition').selectOption('2025')
  await expect(page).toHaveURL(/\/eln\/2025$/)
  await page.setViewportSize({ width: 1280, height: 900 })
  await expect(page.locator('[data-starts]')).toHaveCount(13)
  await page.getByRole('navigation').getByText('Spain').click()
  await expect(page.getByRole('heading', { name: 'The City of Mist' })).toBeVisible()
  await expect(page.locator('time')).toHaveCount(9)
  await expect(page.locator('img')).toHaveCount(0)
  expect((await page.request.get('/event-preview/eln/2024/spain')).status()).toBe(404)
})
