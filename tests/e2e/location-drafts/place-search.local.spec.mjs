// TESTS
import { test, expect } from '@playwright/test'
test('linked feature picker returns Atlas establishments in both languages without selecting one', async ({
  page,
}) => {
  test.setTimeout(145000)
  page.setDefaultTimeout(35000)
  await page.setViewportSize({ width: 1800, height: 1000 })
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 40000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/features/elnBook00011#location', {
    waitUntil: 'domcontentloaded',
  })
  const phones = page.locator('[data-contact=phoneNumber]:visible')
  await expect(phones.locator('a[href^="tel:"]')).toHaveCount(1, { timeout: 30000 })
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(phones.locator('[data-contact-reset]')).toHaveCount(0)
  await phones.getByRole('button', { name: 'Add number' }).click()
  const next = phones.locator('input[type=tel]').last()
  await next.fill('+85221234567')
  await next.blur()
  await expect(page.locator('[data-linked-field=phoneNumber]:visible')).toHaveAttribute(
    'data-linked-mode',
    'community',
  )
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(phones.locator('a[href^="tel:"]')).toHaveCount(1, { timeout: 30000 })
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByRole('button', { name: 'Change linked location' }).first().click()
  const picker = page.locator('[data-location-association-picker]:visible')
  await picker
    .getByRole('button', { name: 'Change selection', exact: true })
    .first()
    .click()
  const box = picker.locator('[data-association-search] input')
  for (const query of ['Gallery', '贊善里']) {
    await box.fill(query)
    await expect(picker.locator('[data-association-results]')).toContainText(
      query === 'Gallery' ? /Gallery/i : /家作館|Home As Space/i,
      { timeout: 30000 },
    )
    await expect(box).toHaveAttribute('aria-busy', 'false', { timeout: 30000 })
    await expect(picker.locator('[data-association-result]').first()).toBeVisible()
    await expect(picker).not.toContainText(/Places search is unavailable/i)
  }
})
