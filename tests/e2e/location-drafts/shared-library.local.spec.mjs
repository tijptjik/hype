import { expect, test } from '@playwright/test'

test('shared library selection previews the community address without saving', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.setViewportSize({ width: 1600, height: 1050 })
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/features/eln2025Book001#location', {
    waitUntil: 'domcontentloaded',
  })
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await page
    .getByRole('button', { name: /^Match (address to )?location$/i })
    .first()
    .click()
  const box = page.getByRole('textbox', {
    name: 'Search for a Business, Venue, Building, or Address',
  })
  await box.fill('Bibli')
  const row = page.locator('[data-search-result]').filter({ hasText: 'La Biblioteca' })
  await expect(row).toHaveCount(1, { timeout: 30000 })
  await expect(row).toContainText('PMQ')
  await expect(row).toContainText('Education › Library')
  await expect(row.locator('[data-result-source=hype]')).toHaveCount(1)
  await row.locator('[data-result-id]').click()
  await row.getByRole('button', { name: 'Use this location' }).click()
  await expect(page.locator('[data-location-groups]:visible').first()).toContainText(
    'PMQ',
    { timeout: 30000 },
  )
  await expect(page.locator('[data-location-groups]:visible').first()).toContainText(
    'Aberdeen Street',
  )
  await expect(page.locator('[data-location-discovery]')).toHaveCount(0)
  await expect(page.getByText(/The selected address is ready/)).toHaveCount(0)
  await expect(
    page.getByRole('banner').getByRole('button', { name: 'Save', exact: true }),
  ).toBeEnabled()
  const complex = page
    .getByRole('button', { name: 'Replace: PMQ', exact: true })
    .first()
  await complex.click()
  const picker = page.getByRole('combobox', { name: 'Complex name' }).first()
  await picker.fill('PMQ')
  await page.getByRole('option', { name: 'PMQ', exact: true }).click()
  await expect(complex.locator('svg').first()).toHaveClass(/size-7/)
  await expect(
    page.getByRole('button', { name: 'Replace: Hollywood', exact: true }).first(),
  ).toBeVisible()
  await expect(page.locator('[data-location-groups]:visible').first()).toContainText(
    'Aberdeen Street',
  )
  const details = page.locator('[data-address-details]:visible').first()
  await details
    .getByRole('button', { name: /Multilingual/ })
    .first()
    .click()
  for (const name of ['元創方', '元创方']) {
    await expect(
      details.getByRole('button', { name: 'Replace: ' + name, exact: true }),
    ).toBeVisible()
  }
})

test('About People inherits the shared PMQ translations after reload', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/features/elnBook00003#location', {
    waitUntil: 'domcontentloaded',
  })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  const details = page.locator('[data-address-details]:visible').first()
  await details
    .getByRole('button', { name: /Multilingual/ })
    .first()
    .click()
  for (const name of ['元創方', '元创方']) {
    await expect(
      details.getByRole('button', { name: 'Replace: ' + name, exact: true }),
    ).toBeVisible({ timeout: 15000 })
  }
  await expect(
    details.locator('[data-original-field="premisesName"]:visible'),
  ).toHaveCount(0)
})
