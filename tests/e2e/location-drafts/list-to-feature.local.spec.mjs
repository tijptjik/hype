import { test, expect } from '@playwright/test'
test('location listing opens feature and returns', async ({ page }) => {
  test.setTimeout(140000)
  const errors = []
  page.on('pageerror', e => errors.push(e.name))
  await page.setViewportSize({ width: 1836, height: 980 })
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto(
    '/admin/locations/e8xTZSdCl_4C?mapPrisms=1&prismProject=vGBvWfSZNELM#features',
    { waitUntil: 'domcontentloaded' },
  )
  const group = page.getByRole('group', {
    name: 'Feature relationship to this Location',
  })
  await expect(group).toBeVisible({ timeout: 40000 })

  const book = page.getByText(/\(IN\)Visible/i).first()
  await book.click({ timeout: 30000 })
  await expect(page).toHaveURL(/features\/elnBook00011/)
  await expect(
    page.locator('[data-route-live]:not([inert]) [data-title-source]').first(),
  ).toBeVisible({ timeout: 22000 })
  await page.goBack()
  await expect(group).toBeVisible({ timeout: 30000 })
  await expect(book).toBeVisible()
  expect(errors).toEqual([])
})
