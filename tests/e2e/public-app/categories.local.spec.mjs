import { expect, test } from '@playwright/test'

test('ELN category choices and visible markers follow the selected editions', async ({
  page,
}) => {
  test.setTimeout(120000)
  page.setDefaultTimeout(15000)
  await page.setViewportSize({ width: 1701, height: 1411 })
  await page.goto(
    '/?prismProject=vGBvWfSZNELM&prismLayer=0bf1RYWdpaAt&prismLayer=zJJawV9ay56p',
  )
  await page.waitForURL(url => !url.searchParams.has('prismLayer'), { timeout: 45000 })
  const button = name => page.getByRole('button', { name, exact: true }).first()
  await button('Maps').click()
  await button('Filters').click()
  const panel = page.locator('#right-panel')
  const country = panel.getByRole('button', { name: /^Country/i }).first()
  await country.click()
  const option = name => panel.getByRole('button', { name, exact: true })
  const markers = page.locator('.maplibregl-marker[data-feature-id]')
  const count = async size => expect(markers).toHaveCount(size, { timeout: 15000 })
  await count(22)
  await expect(option('Belgium & Slovenia')).toHaveCount(0)
  await option('Czechia').click()
  await count(2)
  await option('Belgium').click()
  await count(3)
  await option('Czechia').click()
  await count(1)
  await option('Belgium').click()
  await count(22)

  // This choice belongs to the third edition; it should appear only after adding it.
  await button('Activate 2026 - 3rd Edition').click()
  await expect(page.getByRole('button', { name: 'Share 3 maps' })).toBeVisible()
  await expect(country).toBeVisible()
  // Layer hydration replaces the old section, including its expansion state.
  await expect(async () => {
    if ((await country.getAttribute('aria-expanded')) === 'false') await country.click()
    await expect(option('Belgium & Slovenia')).toBeVisible({ timeout: 800 })
  }).toPass({ timeout: 15000 })
  await option('Belgium & Slovenia').click()
  await count(1)
  await button('Deactivate 2026 - 3rd Edition').click()
  await count(22)
})
