import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  test.setTimeout(90000)
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
})

test('The Siberian shows one street number and all street names', async ({ page }) => {
  await page.goto('/admin/features/elnBook00001#location', {
    waitUntil: 'domcontentloaded',
  })
  const header = page
    .locator('[data-location-widget]:visible a[href^="/admin/locations/"]')
    .first()
  await expect(header).toContainText('Siberian', { timeout: 30000 })
  const card = page.locator('[data-address-parts]:visible').first()
  const toggle = page.getByRole('button', { name: 'Multilingual', exact: true }).first()
  await toggle.click()
  await expect(
    card.locator('[data-address-part=buildingNumberExpression] dd'),
  ).toHaveText(['29'])
  for (const [tag, label, street] of [
    ['en', '', 'Des Voeux Road Central'],
    ['zh-Hant', '繁中', '德輔道中'],
    ['zh-Hans', '简中', '德辅道中'],
  ]) {
    const row = field =>
      card.locator(`[data-address-part="${field}"] dd[lang="${tag}"]`)
    await expect(row('floorExpression')).toHaveText(
      `${label} ${tag === 'en' ? 'G/F' : '地下'}`.trim(),
    )
    await expect(row('streetName')).toHaveText(`${label} ${street}`.trim())
  }
  await toggle.click()
  await expect(card.locator('dd[lang="zh-Hans"]')).toHaveCount(0)
})

test('The Lake retains the former Novalis address in all three languages', async ({
  page,
}) => {
  await page.goto('/admin/features/eln2024Spot002#location', {
    waitUntil: 'domcontentloaded',
  })
  const card = page.locator('[data-address-parts]:visible').first()
  await expect(card).toContainText('Hollywood Road', { timeout: 30000 })
  await expect(
    page.locator('[data-location-widget]:visible a[href^="/admin/locations/"]').first(),
  ).toContainText(/Novalis/i)
  await expect(page.locator('[data-location-widget]:visible').first()).toContainText(
    'Former location',
  )
  await expect(
    page.getByRole('region', { name: 'Operating period', exact: true }),
  ).toHaveCount(0)
  const toggle = page.getByRole('button', { name: 'Multilingual', exact: true }).first()
  await expect(card.locator('[lang="zh-Hans"]')).toHaveCount(0)
  await toggle.click()
  await expect(
    card.locator('[data-address-part=buildingNumberExpression] dd'),
  ).toHaveText(['197'])
  for (const [tag, label, address, street] of [
    ['en', '', 'G/F, 197 Hollywood Road, Tai Ping Shan', 'Hollywood Road'],
    ['zh-Hant', '繁中', '太平山荷李活道197號地下', '荷李活道'],
    ['zh-Hans', '简中', '太平山荷李活道197号地下', '荷李活道'],
  ]) {
    const row = field =>
      card.locator(`[data-address-part="${field}"] dd[lang="${tag}"]`)
    await expect(
      card.locator(`[data-address-display-values] p[lang="${tag}"]`),
    ).toHaveText(`${label} ${address}`.trim())
    await expect(row('floorExpression')).toHaveText(
      `${label} ${tag === 'en' ? 'G/F' : '地下'}`.trim(),
    )
    await expect(row('streetName')).toHaveText(`${label} ${street}`.trim())
  }
  await toggle.click()
  await expect(card.locator('[lang="zh-Hans"]')).toHaveCount(0)
})

test('Traditional Chinese leads the multilingual address viewer', async ({ page }) => {
  await page
    .context()
    .addCookies([{ url: page.url(), name: 'PARAGLIDE_LOCALE', value: 'zh-hant' }])
  await page.goto('/admin/features/eln2024Spot002#location', {
    waitUntil: 'domcontentloaded',
  })
  const details = page.locator('[data-address-details]:visible').first()
  await details
    .getByRole('button', { name: /多語言/ })
    .first()
    .click()
  const card = details.locator('[data-address-parts]')
  for (const [selector, primary, english, simplified] of [
    [
      '[data-address-display-values] p',
      '太平山荷李活道197號地下',
      'G/F, 197 Hollywood Road, Tai Ping Shan',
      '太平山荷李活道197号地下',
    ],
    ['[data-address-part=streetName] dd', '荷李活道', 'Hollywood Road', '荷李活道'],
    ['[data-address-part=floorExpression] dd', '地下', 'G/F', '地下'],
  ]) {
    const rows = card.locator(selector)
    await expect(rows.first()).toHaveAttribute('lang', 'zh-Hant')
    await expect(rows.first()).toHaveText(primary)
    await expect(card.locator(selector + '[lang=en]')).toHaveText('EN ' + english)
    await expect(card.locator(selector + '[lang=zh-Hans]')).toHaveText(
      '简中 ' + simplified,
    )
  }
  await expect(
    card.locator('[data-address-part=buildingNumberExpression] dd'),
  ).toHaveText(['197'])
})
