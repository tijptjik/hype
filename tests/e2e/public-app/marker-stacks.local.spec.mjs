import { expect, test } from '@playwright/test'
test.use({ hasTouch: true })
test('grouped markers open a keyboard and touch picker', async ({ page }) => {
  test.setTimeout(150000)
  await page.setViewportSize({ width: 1500, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/?prismLayer=zJJawV9ay56p&prismLayer=0bf1RYWdpaAt', {
    waitUntil: 'domcontentloaded',
  })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-user',
  )
  await expect
    .poll(() => new URL(page.url()).searchParams.has('prismLayer'), { timeout: 60000 })
    .toBe(false)
  const toggle = async name =>
    page.getByRole('button', { name, exact: true }).first().click({ timeout: 12000 })
  await toggle('Filters')
  const panel = page.locator('#right-panel')
  await panel
    .getByRole('button', { name: /District Central and Western/ })
    .click({ timeout: 15000 })
  await toggle('Filters')
  const marker = id => page.locator(`#map .maplibregl-marker[data-feature-id="${id}"]`)
  const first = marker('eln2025Book004')
  const second = marker('eln2025Book008')
  await expect(first).toBeVisible()
  const single = marker('eln2025Book001')
  await expect(single).toBeVisible()
  expect(await single.evaluate(n => n.style.translate)).toBe('')
  const artifact = name =>
    // biome-ignore lint/suspicious/noUndeclaredEnvVars: managed Chrome evidence directory.
    page.screenshot({ path: `${process.env.DEV_RUNNER_ARTIFACTS}/stack-${name}.png` })
  // biome-ignore lint/suspicious/noUndeclaredEnvVars: optional isolated project fixture override.
  const spacing = Number(process.env.HYPE_TEST_MARKER_SPACING ?? 12)
  await expect
    .poll(async () => {
      const a = await first.boundingBox(),
        b = await second.boundingBox()
      if (!a || !b) return 0
      return Math.round((100 * (b.x - a.x)) / a.width)
    })
    .toBe(2 * spacing)

  const group = page.getByRole('dialog', { name: 'Choose a feature' })
  // Wait for the district fit to settle before measuring pointer hit targets.
  await expect
    .poll(async () => (await first.boundingBox())?.x ?? 0)
    .toBeGreaterThan(750)
  await artifact('desktop')
  const large = marker('eln2027Slot08')
  await large.focus()
  await page.keyboard.press('Space')
  await expect(group.getByRole('button')).toHaveCount(9)
  await artifact('large')
  await group.getByRole('button', { name: 'Close marker group' }).click()
  await expect(group).toBeHidden()
  await first.focus()
  await expect(first).toBeFocused()
  await first.press('Enter')
  await expect(group).toBeVisible({ timeout: 3500 })
  await expect(group.getByRole('button')).toHaveCount(3)
  await expect(group).toContainText('Perfection')
  await artifact('picker')
  await page.keyboard.press('Escape')
  await expect(group).toBeHidden()
  await expect(first).toBeFocused()
  await first.click({ position: { x: 14, y: 40 }, timeout: 8000 })
  await expect(group).toBeVisible({ timeout: 3500 })
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(1000)
  await expect(second).toBeInViewport()
  const b = await second.boundingBox()
  await artifact('mobile')
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2)
  await expect(group).toBeVisible({ timeout: 3500 })
  await artifact('touch')
  await group.getByRole('button').nth(2).tap()
  await expect(page.locator('#feature-card-portal')).toBeVisible()
  await expect
    .poll(async () => {
      const b = await second.boundingBox(),
        p = await page.locator('#feature-card-portal').boundingBox()
      if (!b || !p) return Infinity
      return Math.hypot(
        b.x + b.width / 2 - p.x - p.width / 2,
        b.y + b.height / 2 - p.y - p.height / 2,
      )
    })
    .toBeLessThan(2)
  await artifact('selected')
})
