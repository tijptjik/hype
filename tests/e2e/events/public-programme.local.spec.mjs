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
  await expect(page.getByText('Free admission')).toBeVisible()
  await expect(page.locator('body')).not.toContainText(/Asia\/Hong_Kong|HKT|UTC/)
  await expect(page.locator('.book > img')).toHaveCount(9)
  await expect(page.locator('.book p img')).toHaveCount(7)
  for (const [country, flag] of [
    ['Czechia', 'cz'],
    ['The Netherlands', 'nl'],
  ]) {
    const card = page.locator('.book').filter({ hasText: country })
    await expect(card.locator('small img')).toHaveAttribute(
      'src',
      '/flags/' + flag + '.svg',
    )
  }
  await page
    .locator('img')
    .evaluateAll(images => Promise.all(images.map(i => i.decode())))
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390)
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
  await expect(page.getByRole('img', { name: 'Cover of The Family' })).toBeVisible()
  await expect(
    page.getByRole('img', { name: 'Portrait of Kelleigh W.Y.Poon' }),
  ).toBeVisible()
  await page
    .locator('img')
    .evaluateAll(images => Promise.all(images.map(i => i.decode())))
  await expect(page.getByText('Free admission')).toBeVisible()
  const map = await page.getByText('Open on Hype').getAttribute('href')
  expect(map).toBe(
    'https://hype.hk/features/eln2027Slot08?mapPrisms=1&prismProject=eln&prismLayer=zJJawV9ay56p',
  )
  await page.getByText('Copy listing').click()
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain('The Family')
  const copy = await page.evaluate(() => navigator.clipboard.readText())
  expect(copy).toContain('Free admission')
  expect(copy).not.toContain('Spanish World')
  await expect(page.getByText('Venue to be confirmed')).toBeVisible()
  expect(copy).toContain(map)
  expect(copy).not.toMatch(/google|HKT|UTC|Asia\/Hong_Kong/i)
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
  await expect(page.getByText(/Taste Library, H503/)).toBeVisible()
  await expect(page.locator('article div > img')).toHaveCount(1)
  await expect(page.locator('article h3 img')).toHaveCount(0)
  await expect(page.getByText('Free admission')).toHaveCount(0)
  await expect(page.getByText('Open on Hype')).toHaveAttribute(
    'href',
    /features\/eln2025Book008.*prismLayer=0bf1RYWdpaAt/,
  )
  await page.goto('/event-preview/eln/2026/belgium-slovenia')
  await expect(page.locator('article small img')).toHaveCount(2)
  expect((await page.request.get('/event-preview/eln/2024/spain')).status()).toBe(404)
})
