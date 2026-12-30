// PLAYWRIGHT
import { expect, test } from '@playwright/test'

// Requires the published annual import and the three historical ELN layers.
test('public archive, book links and copy controls @mobile', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.setViewportSize({ width: 390, height: 844 })
  const response = await page.goto('/event-preview/eln')
  expect(response.status()).toBe(200)
  expect(response.headers()['set-cookie']).toBeUndefined()
  await expect(page.locator('select[data-root] option')).toHaveText([
    '2027',
    '2026',
    '2025',
    '2024',
  ])
  await expect(page.locator('[data-starts]')).toHaveCount(9)
  await expect(page.getByText('Free admission')).toBeVisible()
  await expect(page.locator('body')).not.toContainText(/Asia\/Hong_Kong|HKT|UTC/)
  await expect(page.locator('.book > img')).toHaveCount(9)
  await expect(page.locator('.book p img')).toHaveCount(7)
  for (const [country, flag] of [
    ['Czechia', 'cz'],
    ['The Netherlands', 'nl'],
  ]) {
    const card = page.locator('.book').filter({ hasText: country })
    await expect(card.locator('small img')).toHaveAttribute(
      'src',
      '/flags/' + flag + '.svg',
    )
  }
  await page
    .locator('img')
    .evaluateAll(images => Promise.all(images.map(i => i.decode())))
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390)
  await page.getByRole('button', { name: '18:30' }).click()
  await expect(page.getByRole('button', { name: '18:30' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.getByRole('navigation').getByText('Spain').click()
  await expect(page.locator('time')).toHaveCount(9)
  await expect(page.getByRole('heading', { name: 'The Family' })).toBeVisible()
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390)
  await expect(page.getByRole('img', { name: 'Cover of The Family' })).toBeVisible()
  await expect(
    page.getByRole('img', { name: 'Portrait of Kelleigh W.Y.Poon' }),
  ).toBeVisible()
  await page
    .locator('img')
    .evaluateAll(images => Promise.all(images.map(i => i.decode())))
  await expect(page.getByText('Free admission')).toBeVisible()
  const map = await page.getByText('Open on Hype').getAttribute('href')
  expect(map).toBe(
    'https://hype.hk/features/eln2027Slot08?mapPrisms=1&prismProject=eln&prismLayer=zJJawV9ay56p',
  )
  await page.getByText('Copy listing').click()
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain('The Family')
  const copy = await page.evaluate(() => navigator.clipboard.readText())
  expect(copy).toContain('Free admission')
  expect(copy).not.toContain('Spanish World')
  await expect(page.getByText('Venue to be confirmed')).toBeVisible()
  expect(copy).toContain(map)
  expect(copy).not.toMatch(/google|HKT|UTC|Asia\/Hong_Kong/i)
  await page.getByText('Copy permanent link').click()
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain('/event-preview/eln/2027/spain')
  await page.getByLabel('Edition').selectOption('2025')
  await expect(page).toHaveURL(/\/eln\/2025$/)
  await page.setViewportSize({ width: 1280, height: 900 })
  await expect(page.locator('[data-starts]')).toHaveCount(13)
  await page.getByRole('navigation').getByText('Spain').click()
  await expect(page.getByRole('heading', { name: 'The City of Mist' })).toBeVisible()
  await expect(page.locator('time')).toHaveCount(9)
  await expect(page.getByText(/Taste Library, H503/)).toBeVisible()
  await expect(page.locator('article div > img')).toHaveCount(1)
  await expect(page.locator('article h3 img')).toHaveCount(0)
  await expect(page.getByText('Free admission')).toHaveCount(0)
  await expect(page.getByText('Open on Hype')).toHaveAttribute(
    'href',
    /features\/eln2025Book008.*prismLayer=0bf1RYWdpaAt/,
  )
  await page.goto('/event-preview/eln/2026/belgium-slovenia')
  await expect(page.locator('article small img')).toHaveCount(2)
  expect((await page.request.get('/event-preview/eln/2024/spain')).status()).toBe(404)
})

test('programme width and system or explicit colour scheme', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/event-preview/eln/2027')
  const toggle = page.locator('[data-theme-toggle]')
  const menu = page.locator('header summary')
  const check = async (dark, width) => {
    await expect(toggle).toHaveAttribute('aria-pressed', String(dark))
    await expect(page.locator('body')).toHaveCSS(
      'background-color',
      dark ? 'rgb(20, 20, 41)' : 'rgb(255, 248, 233)',
    )
    expect(
      await page.locator('main').evaluate(el => el.getBoundingClientRect().width),
    ).toBeCloseTo(
      Math.min(
        width,
        await page.evaluate(() => document.documentElement.clientWidth * 0.9),
      ),
      1,
    )
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBe(true)
  }
  await check(true, 1200)
  await page.emulateMedia({ colorScheme: 'light' })
  await check(false, 1200)
  await menu.press('Enter')
  await toggle.press('Space')
  await page.keyboard.press('Escape')
  await expect(menu).toBeFocused()
  await check(true, 1200)
  await page.getByRole('navigation').getByText('Spain').click()
  await expect(page.locator('article')).toBeVisible()
  await check(true, 1200)
  await page.setViewportSize({ width: 390, height: 844 })
  await check(true, 351)
  await menu.click()
  await toggle.click()
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.reload()
  await check(false, 351)
  await page.getByText('Full programme', { exact: false }).click()
  await check(false, 351)
})

test('guest preferences inherit Hype defaults without changing them @mobile', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/event-preview/eln/2027')
  await page.evaluate(() => {
    localStorage.setItem('hype-theme', 'hype-black')
    localStorage.setItem('PARAGLIDE_LOCALE', 'zh-hant')
  })
  await page.emulateMedia({ colorScheme: 'light' })
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-hant')
  await expect(page.getByText('免費入場')).toBeVisible()
  await expect(page.locator('[data-theme-toggle]')).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.getByRole('navigation').getByText('西班牙').click()
  await expect(page).toHaveURL(/2027\/spain\?lang=zh-hant/)
  await expect(page.getByRole('heading', { name: 'The Family' })).toBeVisible()
  await page.getByText('複製節目資料').click()
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain('2027年2月20日')
  await expect(page.getByText('已複製')).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  const menu = page.locator('header summary')
  await menu.click()
  await page.getByRole('button', { name: '深色模式' }).click()
  await page.getByLabel('語言').selectOption('zh-hans')
  await expect(page.getByText('免费入场')).toBeVisible()
  await page.reload()
  await expect(page.locator('[data-theme-toggle]')).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  await page.getByLabel('年份').selectOption('2025')
  await expect(page).toHaveURL(/eln\/2025\?lang=zh-hans/)
  await expect(page.getByRole('heading', { name: '欧洲文学之夜' })).toBeVisible()
  await menu.click()
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true)
  await page.getByLabel('语言').selectOption('en')
  await expect(page.getByLabel('Edition')).toBeVisible()
  expect(
    await page.evaluate(() => [
      localStorage.getItem('hype-theme'),
      localStorage.getItem('PARAGLIDE_LOCALE'),
    ]),
  ).toEqual(['hype-black', 'zh-hant'])
})

test('brand returns from details or index to one site per series', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const path of ['eln/2025/spain', 'eln/2027']) {
    await page.goto('/event-preview/' + path + '?lang=zh-hant')
    await page.locator('header a').click()
    await expect(page).toHaveURL(/event-preview\/\?lang=zh-hant$/)
    const site = page.locator('[data-site][href="/event-preview/eln?lang=zh-hant"]')
    await expect(site).toHaveCount(1)
    await expect(site).toContainText('2027')
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBe(true)
    await expect(page.locator('[data-site][href*="Slot"]')).toHaveCount(0)
    await site.click()
    await expect(page.locator('main')).toHaveAttribute('data-template', 'books')
    await expect(page.locator('[data-starts]')).toHaveCount(9)
  }
})
