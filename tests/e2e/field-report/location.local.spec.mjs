// TESTING
import { expect, test } from '@playwright/test'

test('ordinary user can select a map and location and reach the draft card', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const session = await (await page.request.get('/api/auth/get-session')).json()
  expect(session.user.id).toBe('hype-local-agent-user')
  await page.locator('#omni-search-bar').click({ timeout: 50000 })
  await page.getByRole('button', { name: 'By location' }).click({ timeout: 10000 })
  const select = page.getByRole('button', { name: 'Select Location' })
  const next = page.getByRole('button', { name: 'Continue', exact: true })
  await expect(next.or(select)).toBeVisible({ timeout: 60000 })
  if (await next.isVisible()) {
    await page
      .getByRole('heading', { name: /active layers/i })
      .locator('..')
      .getByRole('button')
      .first()
      .click({ timeout: 8000 })
    await next.click()
  }
  await select.click({ timeout: 15000 })
  const address = page.getByPlaceholder('Enter address...')
  await expect(address).toBeVisible({ timeout: 30000 })
  await page.getByRole('button', { name: 'Reacquire Location' }).click()
  await expect(address).toBeVisible({ timeout: 15000 })
  if (await address.isDisabled())
    await address.locator('..').getByRole('button').click()
  await address.fill('Disposable test location')
  await page.getByRole('button', { name: 'Use Location' }).click()
  await expect(page.locator('[data-feature-card-gallery]')).toBeVisible({
    timeout: 15000,
  })
  await expect(page.getByRole('button', { name: 'Upload' })).toBeVisible()
})
