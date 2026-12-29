// PLAYWRIGHT
import { expect, test } from '@playwright/test'
test('shared URLs and localized reference labels survive a Fields round trip', async ({
  page,
}) => {
  test.setTimeout(90000)
  expect((await page.goto('/admin')).ok()).toBeTruthy()
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.route('**/__feature-links.html*', route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<html><head><script>globalThis.__sveltekit_dev={env:{}}</script></head><body><script type="module" src="/src/tests/fixtures/featureLinkSections.ts"></script></body></html>',
    }),
  )
  await page.goto('/__feature-links.html')
  const urls = page.locator('input[type=url]')
  const button = name => page.getByRole('button', { name, exact: true })
  const text = (n, locale) =>
    page.getByRole('textbox', {
      name: 'Sources · Link ' + n + ' · Link text — ' + locale,
      exact: true,
    })
  await expect(urls).toHaveCount(2, { timeout: 18000 })
  await expect(page.locator('.bits-feature-field input:not([type=url])')).toHaveCount(0)
  const awards = page.getByRole('textbox', { name: 'Awards', exact: true })
  await expect(awards).toHaveValue('')
  await awards.fill('First prize\nSecond prize')
  await button('Multilingual').click()
  await expect(urls).toHaveCount(2)
  await expect(text(1, '繁體中文')).toHaveValue('一')
  await text(2, '繁體中文').fill('第二')
  await button('Reorder link 2').press('Alt+ArrowUp')
  await expect(urls.first()).toHaveValue('https://example.org/two')
  await expect(text(1, '繁體中文')).toHaveValue('第二')
  await button('Add link').click()
  await expect(urls).toHaveCount(3)
  await text(3, 'English').fill('Third')
  await urls.last().fill('javascript:alert(1)')
  await button('Save fixture').click()
  await expect(page.locator('output')).toHaveText('Invalid')
  await urls.last().fill('https://example.org/three')
  await button('Remove link 2').click()
  await button('Save fixture').click()
  await expect(page.locator('output')).toHaveText('Second / Third')
  await page.reload()
  await expect(awards).toHaveValue('First prize\nSecond prize')
  await expect(urls).toHaveCount(2)
  await button('Multilingual').click()
  await expect(text(1, '繁體中文')).toHaveValue('第二')
  await expect(text(2, 'English')).toHaveValue('Third')
  await expect(urls.last()).toHaveValue('https://example.org/three')

  // The active language leads even when the saved locale order starts with English.
  await page.goto('/__feature-links.html?zh')
  await expect(text(1, '繁體中文')).toHaveValue('第二')
  await expect(text(1, 'English')).toHaveCount(0)
  await expect(page.locator('[data-link-locale]')).toHaveCount(0)
  await button('Multilingual').click()
  const link = page.getByRole('region', { name: 'Sources · Link 1', exact: true })
  await expect(link.locator('[data-link-locale]')).toHaveText(['En', '简中'])
  await expect(text(1, '繁體中文')).toHaveCount(1)
  const rows = link.locator('article[data-locale]')
  await expect(rows).toHaveCount(3)
  for (let index = 1; index < 3; index++) {
    const prev = await rows.nth(index - 1).boundingBox()
    expect((await rows.nth(index).boundingBox()).y).toBeGreaterThanOrEqual(
      prev.y + prev.height,
    )
  }
  await button('Multilingual').click()
  await expect(rows).toHaveCount(1)
  await expect(text(1, '繁體中文')).toHaveValue('第二')
})
