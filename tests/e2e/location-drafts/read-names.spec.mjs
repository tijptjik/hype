import { test, expect } from '@playwright/test'
test('linked Feature shows stored translations as first address section', async ({
  page,
}) => {
  test.setTimeout(90000)
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/features/elnBook00011#location', {
    waitUntil: 'domcontentloaded',
  })
  const header = page
    .locator('[data-location-widget]:visible a[href^="/admin/locations/"]')
    .first()
  await expect(header).toHaveText('10 Chancery Lane Gallery', { timeout: 30000 })
  const card = page.locator('[data-address-parts]:visible').first()
  const names = card.locator('[data-location-name-summary]')
  const toggle = page.getByRole('button', { name: 'Multilingual', exact: true }).first()
  await expect(names).toHaveCount(0)
  await toggle.click()
  await expect(card.locator('section').first().locator('h3')).toHaveText(
    'Establishment',
  )
  await expect(names.locator('svg')).toBeVisible()
  await expect(names.locator('bdi[lang=en]')).toHaveCount(0)
  for (const tag of ['zh-Hant', 'zh-Hans'])
    await expect(names.locator('bdi[lang="' + tag + '"]')).toHaveText(
      '10 Chancery Lane Gallery',
    )
  await toggle.click()
  await expect(names).toHaveCount(0)
})
