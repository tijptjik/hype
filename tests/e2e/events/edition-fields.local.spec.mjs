// PLAYWRIGHT
import { test, expect } from '@playwright/test'

// Disposable ELN fixture only. This exercises a real accepted title edit.
test('ELN edition fields and title-only reading names', async ({ page }) => {
  test.setTimeout(110000)
  page.setDefaultTimeout(18000)
  expect((await page.goto('/admin')).ok()).toBeTruthy()
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  const button = name => page.getByRole('button', { name, exact: true })
  const input = name => page.getByRole('textbox', { name, exact: true }).first()
  for (const [id, title] of [
    ['eln2024Spot001', 'Kairos'],
    ['eln2025Book001', 'Glorious People'],
    ['elnBook00001', 'Add cyanide to taste'],
    ['eln2027Slot02', 'Jacaranda'],
  ]) {
    await page.goto('/admin/features/' + id)
    await button('Fields').click()
    await button('Edit').click()
    await expect(input('Book title')).toHaveValue(title)
    await expect(input('Publisher')).toBeVisible()
    await expect(input('Translator')).toBeVisible()
  }
  await expect(input('Translator')).toHaveValue('Sarah Ardizzone')
  await expect(
    page.getByText('Alliance Française', { exact: true }).first(),
  ).toBeVisible()
  await input('Book title').fill('Jacaranda revised')
  await button('Save').click()
  for (let i = 0; i < 5; i++) {
    await page.waitForTimeout(1000)
    if (await button('Edit').isVisible()) break
    const skip = page.getByRole('button', { name: 'Continue without translation' })
    if (await skip.isVisible()) await skip.click()
  }
  await expect(button('Edit')).toBeVisible({ timeout: 10000 })
  await page.reload()
  await expect(
    page.getByText('Jacaranda revised', { exact: true }).first(),
  ).toBeVisible({ timeout: 10000 })
})

test('published book destinations distinguish product links from searches', async ({
  page,
}) => {
  await page.goto('/event-preview/eln/2027/czechia')
  await expect(page.getByRole('link', { name: 'View on Hardcover' })).toHaveAttribute(
    'href',
    'https://hardcover.app/books/ceilings/editions/32365006',
  )
  await expect(
    page.getByRole('link', { name: 'Bookazine', exact: true }),
  ).toHaveAttribute('href', 'https://bookazine.com.hk/products/ceilings')
  await page.goto('/event-preview/eln/2024/germany')
  await expect(page.getByRole('link', { name: 'Search Hardcover' })).toHaveAttribute(
    'href',
    /search\?q=Kairos/,
  )
  await expect(
    page.getByRole('link', { name: 'Bookazine — other edition' }),
  ).toBeVisible()
  await page.goto('/event-preview/eln/2027/france')
  await expect(page.locator('a[href*="bookazine.com.hk"]')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'View on Hardcover' })).toBeVisible()
})
