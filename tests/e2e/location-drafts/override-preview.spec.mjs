import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.route('**/identityCatalogue.remote.ts*', route =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
        const brand = { id: 'fixture-brand', kind: 'brand', version: 3,
          i18n: { en: { name: 'Catalogue Gallery' } }, logo: '/favicon.ico' }
        export const findIdentityCatalogue = async () => [brand]
        export const getIdentityCatalogue = async () => brand
        export const publishIdentityCatalogue = null, uploadIdentityCatalogueLogo = null,
          searchCatalogueLogos = null, importCatalogueLogo = null,
          findWikidataBrands = null, getWikidataBrand = null
      `,
    }),
  )
})

test('compare localized overrides, undo and reopen an isolated address and phone reset', async ({
  page,
}) => {
  test.setTimeout(180000)
  await page.route('**/__restore.html', route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><script>globalThis.__sveltekit_dev={env:{}}</script></head><body class="bits-theme"><div id="app"></div><script type="module" src="/src/tests/fixtures/locationRestoreCheck.ts"></script></body></html>',
    }),
  )
  await page.goto('/__restore.html')
  const panel = page.locator('[data-position-part=location]')
  await expect(panel).toBeVisible({ timeout: 45000 })
  const phone = page.locator('[data-inline-contact=phoneNumber]')
  await expect(phone).toContainText('No value')
  await expect(phone.locator('[data-original-field=phoneNumber]')).toHaveAccessibleName(
    /23456789/,
  )
  const sites = page.locator('[data-contact=websites]')
  await expect(page.locator('[data-original-field=websites]')).toHaveCount(0)
  const equal = page.locator('[data-original-field=buildingName]:visible').first()
  await equal.focus()
  await expect(page.locator('[data-provider-tooltip]:visible dd')).toHaveText([
    'Library',
    'Library',
  ])
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-provider-tooltip]:visible')).toHaveCount(0)
  const dot = page.locator('[data-original-field=streetName]:visible').first()
  await dot.focus()
  await expect(page.locator('[data-provider-value]:visible')).toHaveText(
    'Example Street',
  )
  await expect(page.locator('[data-provider-tooltip]:visible dd')).toHaveText([
    'Old Street',
    'Example Street',
  ])
  await expect(dot).toHaveAccessibleName(
    'Original value in the shared location · Example Street',
  )
  await page.keyboard.press('Escape')
  const reset = page
    .locator('[data-position-part=location] button[aria-pressed]')
    .first()
  const resetPhone = page.locator('[data-restore=phoneNumber]')
  // The destination stays visible while keyboard focus reveals a separate icon-only action.
  await page.locator('[data-propagate=location]').click()
  const staged = page.locator('[data-staged=location]')
  const undo = staged.getByRole('button', { name: /Undo sharing/ })
  const gap = await staged.evaluate(element => {
    const header = element.closest('[data-position-part]')
    return header.getBoundingClientRect().right - element.getBoundingClientRect().right
  })
  expect(Math.abs(gap)).toBeLessThan(1)

  await page
    .locator('[data-address-section]')
    .evaluate(el => el.scrollIntoView({ block: 'start' }))
  const street = await page
    .locator('[data-address-group=buildingNumberExpression]:visible')
    .first()
    .boundingBox()
  const button = await undo.boundingBox()
  const header = await panel.locator('h3').boundingBox()
  await page.mouse.move(street.x + 20, Math.min(street.y + 10, 900))
  await expect(undo).toHaveCSS('opacity', '1')
  await undo.evaluate(el => {
    window.flicker = []
    window.track = () => {
      if (getComputedStyle(el).opacity !== '1') window.flicker.push(1)
    }
    document.addEventListener('pointermove', window.track)
  })
  await page.mouse.move(header.x + 5, header.y + 3, { steps: 50 })
  await page.mouse.move(button.x + 8, button.y + 8, { steps: 22 })
  const misses = await page.evaluate(() => {
    document.removeEventListener('pointermove', window.track)
    return window.flicker.length
  })
  console.log('hover misses', misses)
  expect(misses).toBe(0)
  await expect(undo).toHaveCSS('opacity', '1')

  await undo.focus()
  await expect(undo).toHaveCSS('opacity', '1')
  await expect(undo).toHaveText('')
  await expect(undo.locator('svg')).toHaveCount(1)
  await expect(staged.getByText('Shared Location', { exact: true })).toBeVisible()
  await undo.press('Enter')
  await expect(staged).toHaveCount(0)
  await reset.click()
  await resetPhone.click()
  await expect(phone).toContainText('+85223456789')
  await expect(dot).toHaveCount(0)
  await expect(page.locator('[data-address-comparison]')).toHaveCount(0)
  await resetPhone.click()
  await reset.click()
  await expect(dot).toBeVisible()
  await expect(phone).toContainText('No value')
  await reset.click()
  await resetPhone.click()
  await page.getByRole('button', { name: 'Save fixture' }).click()
  await page.reload()
  await expect(sites).toBeVisible()
  await expect(reset).toHaveCount(0)
  await expect(phone).toHaveCount(0)
  await expect(page.locator('[data-contact=phoneNumber]')).toContainText(/2345\s*6789/)
  await expect(page.locator('[data-original-field=streetName]')).toHaveCount(0)
})

test('Brands keeps one section heading with reset, share and undo', async ({
  page,
}) => {
  await page.route('**/__brands.html', route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<html lang="en"><head><script>globalThis.__sveltekit_dev={env:{}}</script></head><body class="bits-theme"><div id="app"></div><script type="module" src="/src/tests/fixtures/locationRestoreCheck.ts"></script></body></html>',
    }),
  )
  await page.goto('/__brands.html')
  const brands = page.locator('section[aria-label="Brands"]').first()
  await expect(brands).toBeVisible({ timeout: 45000 })
  await expect(page.getByText('Brands', { exact: true })).toHaveCount(1)
  await expect(brands.getByRole('heading').locator('svg')).toBeVisible()
  await expect(brands).toHaveCSS('border-top-width', '1px')
  await expect(brands.locator('h3 [data-restore=brands]')).toHaveCount(0)
  const label = brands.locator('[data-locale-value]').first()
  const dot = label.locator('[data-original-field=brand]')
  const reset = brands.locator('[data-restore=brands]')
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(dot).toBeVisible()
    const indicator = await dot.boundingBox()
    const heading = await label.locator('[data-inline-locale-row]').boundingBox()
    for (const control of [dot, reset]) {
      const box = await control.boundingBox()
      expect(
        Math.abs(box.y + box.height / 2 - heading.y - heading.height / 2),
      ).toBeLessThan(2)
      expect(box.x).toBeGreaterThanOrEqual(heading.x + heading.width - 1)
    }
    expect(indicator.y + indicator.height).toBeLessThanOrEqual(
      heading.y + heading.height + 1,
    )
    expect(indicator.x + indicator.width).toBeLessThan(width)
  }
  await reset.click()
  await expect(brands).toContainText('Shared gallery')
  await expect(page.getByText('Brands', { exact: true })).toHaveCount(1)
  await reset.click()
  await brands.locator('[data-propagate=brands]').click()
  await brands.locator('[data-undo=brands]').click()
  await expect(reset).toBeVisible()

  await page.goto('/__brands.html#localized')
  await page.reload()
  await page.setViewportSize({ width: 390, height: 900 })
  await expect(reset).toHaveCount(2)
  const english = brands.locator('[data-locale-value=en]')
  const chinese = brands.locator('[data-locale-value="zh-Hant"]')
  const box = await english.locator('[data-inline-locale-row]').boundingBox()
  const clear = await english.locator('[data-value-action=clear]').boundingBox()
  expect(Math.abs(clear.y + clear.height / 2 - box.y - box.height / 2)).toBeLessThan(2)
  expect(clear.x + clear.width).toBeLessThanOrEqual(390)
  await english.locator('[data-restore=brands]').click()
  await expect(english).toContainText('Shared gallery')
  await expect(english.locator('[data-original-field=brand]')).toHaveCount(0)
  await expect(chinese).toContainText('我的畫廊')
  await chinese.locator('[data-restore=brands]').click()
  await expect(brands).toContainText('共享畫廊')
})

test('New selects a catalogue brand and links its logo and name', async ({ page }) => {
  await page.route('**/__catalogue-brand.html', route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<html lang="en"><head><script>globalThis.__sveltekit_dev={env:{}}</script></head><body class="bits-theme"><div id="app"></div><script type="module" src="/src/tests/fixtures/locationRestoreCheck.ts"></script></body></html>',
    }),
  )
  await page.goto('/__catalogue-brand.html#localized')
  const add = page.getByRole('button', { name: 'Add brand', exact: true })
  await expect(add).toHaveText('New', { timeout: 45000 })
  await add.click()
  const search = page.getByRole('combobox', { name: 'Brand', exact: true }).last()
  await search.fill('Gallery')
  await page.getByRole('option', { name: 'Catalogue Gallery' }).click()
  const link = page.getByRole('link', { name: 'Catalogue Gallery' })
  await expect(link).toHaveAttribute('href', '/admin/catalogue?id=fixture-brand')
  await expect(link.locator('img')).toHaveAttribute('src', '/favicon.ico')
})
