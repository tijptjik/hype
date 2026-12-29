// PLAYWRIGHT
import { expect, test } from '@playwright/test'

test('ELN title search and visible category and freeform indicators across editions', async ({
  page,
}) => {
  test.setTimeout(110000)
  await page.setViewportSize({ width: 1840, height: 960 })
  expect((await page.goto('/admin')).ok()).toBeTruthy()
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/features')
  const search = page.getByPlaceholder('Filter resources').first()
  const category = page.locator('.bits-resource-row-stats__category').first()
  const fields = page.locator('.bits-resource-row-stats__specifier').first()
  for (const title of ['Kairos', 'Sad Tiger', 'Add Cyanide to Taste', 'Jacaranda']) {
    await search.fill(title)
    await expect(
      fields.locator('[data-tooltip^="Book title : ' + title + '"]'),
    ).toBeVisible({ timeout: 18000 })
    await expect(category.locator('[data-tooltip="Categories"]')).toBeVisible()
    await expect(category.locator('.bits-feature-stat__pip')).toHaveCount(3)
    await expect(fields.locator('.bits-feature-stat__pip')).toHaveCount(8)
    await expect(fields.locator('[data-tooltip^="ISBN"]')).toHaveCount(0)
    await expect(
      fields.locator('[data-tooltip^="Hardcover : "].bits-feature-stat__pip--ok'),
    ).toHaveCount(1)
    if (title === 'Sad Tiger')
      await expect(
        fields.locator('[data-tooltip^="Awards : "].bits-feature-stat__pip--ok'),
      ).toHaveCount(1)
  }
  await page.setViewportSize({ width: 840, height: 800 })
  await expect(category).toBeHidden()
  await expect(fields).toBeHidden()
})
