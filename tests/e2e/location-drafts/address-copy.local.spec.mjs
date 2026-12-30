import { test, expect } from '@playwright/test'
test('Feature address copies the displayed text and restores its icon', async ({
  page,
}) => {
  test.setTimeout(150000)
  await page.setViewportSize({ width: 1680, height: 1020 })
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto(
    '/admin/features/elnBook00011?mapPrisms=1&prismProject=vGBvWfSZNELM#location',
    { waitUntil: 'domcontentloaded' },
  )
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  const row = page.locator('[data-address-toolbar-display]:visible')
  const button = row.locator('[data-address-display-text] button')
  await expect(button).toBeVisible({ timeout: 35000 })
  const text = await button
    .locator('.bits-scrollable-text__content')
    .first()
    .innerText()
  expect(text.trim()).toBeTruthy()
  const editingControls = row.locator(
    'textarea, input, [data-original-field], button[aria-pressed]',
  )
  await expect(editingControls).toHaveCount(0)
  const check = row.locator('[data-copied] svg').last()
  await expect(check).toHaveCSS('opacity', '0')
  // Finish CSS transitions explicitly when Chrome throttles background frames.
  const finishTransition = () =>
    check.evaluate(icon => {
      for (const animation of icon.getAnimations()) animation.finish()
    })
  await button.click()
  await expect(row.locator('[data-copied]')).toHaveAttribute('data-copied', 'true')
  await finishTransition()
  await expect(check).toHaveCSS('opacity', '1')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text)
  await page.waitForTimeout(1000)
  await button.press('Enter')
  await page.waitForTimeout(1200)
  await expect(check).toHaveCSS('opacity', '1')
  await expect(row.locator('[data-copied]')).toHaveAttribute('data-copied', 'false', {
    timeout: 1500,
  })
  await finishTransition()
  await expect(check).toHaveCSS('opacity', '0')
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(editingControls).toHaveCount(0)
  await expect(button).toBeVisible()
  const inline = page
    .locator('[data-location-groups] textarea[aria-label="Display address"]')
    .first()
  await expect(inline).toBeVisible()
  if ((await inline.getAttribute('readonly')) !== null)
    await page
      .getByRole('button', { name: 'Write a custom display address' })
      .first()
      .click()
  await inline.fill('Custom copy test')
  await expect(button).toContainText('Custom copy test')
  await expect(editingControls).toHaveCount(0)
  await button.press('Space')
  await expect(row.locator('[data-copied]')).toHaveAttribute('data-copied', 'true')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    'Custom copy test',
  )
  await page.getByRole('button', { name: 'Reset', exact: true }).click()
  await expect(button).toContainText(text)
})
