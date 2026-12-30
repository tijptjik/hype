import { test, expect } from '@playwright/test'
test('Location keeps uppercase building and complex titles', async ({ page }) => {
  test.setTimeout(150000)
  await page.setViewportSize({ width: 1680, height: 1020 })
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/locations/e8xTZSdCl_4C?edit=true', {
    waitUntil: 'domcontentloaded',
  })
  await page
    .locator('[data-location-panel] [id$="-open-fields"]')
    .click({ timeout: 35000 })
  await page.getByRole('button', { name: 'Complex name', exact: true }).first().click()
  await page.getByRole('button', { name: 'Building name', exact: true }).first().click({
    timeout: 30000,
  })
  const building = page.getByRole('combobox', { name: 'Building name', exact: true })
  await building.first().fill('ABC WEST')
  await page.getByRole('button', { name: 'Use “ABC WEST” as a custom name' }).click()
  await expect(page.getByRole('button', { name: 'Replace: ABC WEST' })).toBeVisible()
  const complex = page
    .locator('[data-address-editor=premisesName]:visible input')
    .first()
  await complex.fill('PMQ')
  await complex.blur()
  await expect(complex).toHaveValue('PMQ')
})
