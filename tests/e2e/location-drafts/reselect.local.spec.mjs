import { expect, test } from '@playwright/test'

test('Use restores the linked library on the first click and Cancel keeps the overrides', async ({
  page,
}) => {
  test.setTimeout(180000)
  await page.setViewportSize({ width: 1680, height: 1050 })
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/features/eln2025Book005#location', {
    waitUntil: 'domcontentloaded',
  })
  const header = page.getByRole('banner')
  const button = name => header.getByRole('button', { name, exact: true })
  const widget = page.locator('[data-location-widget]:visible').first()
  const address = page.locator('[data-restore=location]:visible').first()
  const phone = page.locator('[data-inline-contact=phoneNumber]')
  await expect(widget).toContainText('La Biblioteca', { timeout: 45000 })
  await button('Edit').click()
  await expect(phone).toContainText('No value')
  await widget.getByRole('button', { name: 'Change linked location' }).click()
  await page
    .locator('[data-location-association-picker]')
    .getByRole('button', { name: 'Use', exact: true })
    .first()
    .click({ timeout: 20000 })
  await expect(page.locator('[data-location-discovery]')).toHaveCount(0)
  await expect(page.getByText(/The selected address is ready/)).toHaveCount(0)
  await expect(address).toHaveAttribute('aria-pressed', 'true')
  await expect(phone).toContainText(/\d/)
  await expect(page.locator('[data-location-groups]:visible').first()).toContainText(
    'Aberdeen Street',
  )
  await expect(button('Save')).toBeEnabled()
  await button('Reset').click()
  await expect(address).toHaveAttribute('aria-pressed', 'false')
  await expect(phone).toContainText('No value')
  await button('Cancel').click()
  await expect(button('Edit')).toBeVisible()
})
