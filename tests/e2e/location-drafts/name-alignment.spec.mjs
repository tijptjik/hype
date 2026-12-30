import { test, expect } from '@playwright/test'
test('localized reset aligns with the name and dot', async ({ page }) => {
  test.setTimeout(85000)
  await page.route('**/__names.html', route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><script>globalThis.__sveltekit_dev={env:{}}</script></head><body class="bits-theme"><div id="app"></div><script type="module" src="/src/tests/fixtures/nameAlignmentCheck.ts"></script></body></html>',
    }),
  )
  await page.goto('/__names.html')
  const rows = page.locator('[data-name-locale]:visible')
  await expect(rows).toHaveCount(3, { timeout: 30000 })
  await page.evaluate(() => document.fonts.ready)
  for (const row of await rows.all()) {
    const name = row.getByRole('button', { name: 'Add Cyanide to Taste', exact: true })
    await checkAlignment(row, name)
    await name.click()
    const input = row.locator('input')
    await expect(input).toBeFocused()
    await checkAlignment(row, input)
  }
})

async function center(locator) {
  const box = await locator.boundingBox()
  return box.y + box.height / 2
}

async function checkAlignment(row, name) {
  const y = await center(name)
  for (const control of ['[data-restore=names]', '[data-original-field=name]']) {
    const item = row.locator(control)
    await expect(item).toBeVisible()
    expect(Math.abs((await center(item)) - y)).toBeLessThanOrEqual(1)
  }
}
