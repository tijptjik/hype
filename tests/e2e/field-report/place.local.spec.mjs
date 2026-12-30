// TESTING
import { expect, test } from '@playwright/test'

test('By search fills the draft from SaanSeoi and restores ordinary search on exit', async ({
  page,
}) => {
  test.setTimeout(150000)
  page.setDefaultTimeout(12000)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const session = await (await page.request.get('/api/auth/get-session')).json()
  expect(session.user.id).toBe('hype-local-agent-user')
  const input = page.locator('#omni-search-bar')
  await input.click({ timeout: 50000 })
  const search = page.getByRole('button', { name: 'By search' })
  await search.click({ timeout: 12000 })
  await expect(input).toBeFocused()
  await input.press('Escape')
  await expect(search).toBeVisible()
  await search.click()
  await page.getByRole('button', { name: 'Location settings' }).click()
  const establishments = page.getByRole('checkbox', { name: 'Establishments' })
  await expect(establishments).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Buildings' })).toBeChecked()
  await page.getByRole('checkbox', { name: 'Buildings' }).uncheck()
  await input.fill('Bookazine')
  await page
    .getByRole('button', { name: /Bookazine Festival Walk/i })
    .first()
    .click({ timeout: 20000 })
  await expect(page.locator('[data-draft-marker]')).toHaveCount(1, { timeout: 15000 })
  await page
    .getByRole('heading', { name: /active layers/i })
    .locator('..')
    .getByRole('button')
    .first()
    .click({ timeout: 10000 })
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await expect(page.locator('[data-feature-card-gallery]')).toBeVisible({
    timeout: 15000,
  })
  await expect(page.getByText(/Bookazine Festival Walk/i).first()).toBeVisible()
  await expect(page.getByText(/Tat Chee Avenue/i).first()).toBeVisible()
})
