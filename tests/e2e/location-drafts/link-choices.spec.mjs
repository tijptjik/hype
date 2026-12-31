import { test, expect } from '@playwright/test'

test('Feature linking keeps six connected choices and filters built classes', async ({
  page,
}) => {
  test.setTimeout(100000)
  page.setDefaultTimeout(15000)
  expect(
    (await page.goto('/admin', { waitUntil: 'domcontentloaded', timeout: 45000 })).ok(),
  ).toBeTruthy()
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.route('**/__link.html?all', route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<html lang="en"><head><script>globalThis.__sveltekit_dev={env:{}}</script></head><body class="bits-theme"><div id="app"></div><script type="module" src="/src/tests/fixtures/locationStartingPointCheck.ts"></script></body></html>',
    }),
  )
  await page.goto('/__link.html?all', { waitUntil: 'domcontentloaded', timeout: 45000 })
  const picker = page.locator('[data-location-association-picker]')
  await expect(picker.getByRole('radio')).toHaveCount(6, { timeout: 30000 })
  await expect(picker.locator('[data-association-kind=service_point]')).toBeVisible()
  await expect(picker).not.toContainText(
    /Water feature|Coastal feature|Landform|Other structure|Thoroughfare/i,
  )
  await picker.locator('[data-association-kind=building]').click()
  await picker.getByRole('combobox').filter({ hasText: 'Building' }).click()
  await expect(
    page.getByRole('option', { name: 'Building', exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('option', { name: /Other structure|Thoroughfare/i }),
  ).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 390, height: 850 })
  const positions = await picker
    .locator('[data-association-notch]')
    .evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().top))
  expect(new Set(positions).size).toBe(1)
  await picker.locator('[data-association-kind=service_point]').click()
  await expect(picker.locator('[data-association-kind=service_point]')).toHaveAttribute(
    'aria-checked',
    'true',
  )
})
