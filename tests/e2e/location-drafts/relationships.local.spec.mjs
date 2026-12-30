// TESTS
import { test, expect } from '@playwright/test'
test.use({ hasTouch: true })
test('relationships show compact sections, help, history and populated building controls', async ({
  page,
}) => {
  test.setTimeout(240000)
  page.setDefaultTimeout(30000)
  const errors = []
  page.on('pageerror', e => errors.push(e.name))
  await page.setViewportSize({ width: 1600, height: 1000 })
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 40000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/locations/e8xTZSdCl_4C#relationships', {
    waitUntil: 'domcontentloaded',
  })
  const panel = page.getByRole('region', { name: 'Location relationships' })
  await expect(panel.getByRole('heading')).toHaveCount(5, { timeout: 90000 })
  await expect(panel.getByText('No recorded relationships.').first()).toBeVisible({
    timeout: 30000,
  })
  await expect(panel.getByText('Saves immediately', { exact: false })).toHaveCount(0)
  const history = panel.locator('button[aria-pressed]')
  await expect(history).toHaveCount(4)
  const edges = await history.evaluateAll(nodes =>
    nodes.map(node => node.getBoundingClientRect().right),
  )
  expect(Math.max(...edges) - Math.min(...edges)).toBeLessThan(2)
  await expect(panel.locator('[role=status]')).toHaveCount(0, { timeout: 30000 })
  // biome-ignore lint/suspicious/noUndeclaredEnvVars: managed Chrome artifact directory
  const output = process.env.DEV_RUNNER_ARTIFACTS
  await page.screenshot({ path: output + '/relationships.png' })
  const intro = panel.getByRole('button', {
    name: 'Help with Relationships',
    exact: true,
  })
  const guide = page.getByText(/Manage where this place belongs/)
  await intro.hover()
  await expect(guide).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(guide).toBeHidden()
  await page.mouse.move(1, 1)
  await intro.focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Shift+Tab')
  await expect(guide).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(guide).toBeHidden()
  const address = panel.getByRole('button', { name: 'Help with Address choices' })
  await address.tap()
  await expect(page.getByText(/Addresses belong to a place/)).toBeVisible()
  await address.tap()
  await expect(page.getByText(/Addresses belong to a place/)).toBeHidden()
  await history.nth(1).click()
  await expect(history.nth(1)).toHaveAttribute('aria-pressed', 'true')
  await history.nth(1).click()
  await page
    .getByRole('banner')
    .getByRole('button', { name: 'Edit', exact: true })
    .click()
  const add = panel.getByRole('button', { name: 'Record an operating period' })
  await expect(add).toBeVisible({ timeout: 30000 })
  await add.click()
  await expect(panel.getByText('Record relationship', { exact: true })).toBeVisible()
  await panel.getByRole('button', { name: 'Cancel', exact: true }).first().click()
  await expect(add).toBeVisible()
  for (const width of [1440, 1200]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(panel).toBeVisible()
    await expect
      .poll(() => panel.evaluate(n => n.scrollWidth - n.clientWidth))
      .toBeLessThan(2)
    await page.screenshot({ path: output + '/relationships-' + width + '.png' })
  }
  await page.setViewportSize({ width: 1600, height: 1000 })
  await page.goto(
    '/admin/locations/building:64b6bf79777a8eca00646a058d7286120ce2714e1e21805306468a59f97a1409?organisation=oDucgyH4H4Bm&edit=true#relationships',
    { waitUntil: 'domcontentloaded' },
  )
  await expect(
    panel.locator('[data-address-order] [data-address-id]').first(),
  ).toBeVisible({
    timeout: 90000,
  })
  await page.screenshot({ path: output + '/relationships-building.png' })
  expect(errors).toEqual([])
})
