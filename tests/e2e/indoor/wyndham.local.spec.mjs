// TESTS
import { expect, test } from '@playwright/test'

test('Wyndham Social keeps its selected Area across views and reloads', async ({
  page,
}) => {
  await page.goto('/indoor/33-wyndham-street', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main:not([inert])')).toBeVisible()
  const button = name => page.getByRole('button', { name, exact: true })
  const selected = page.locator('[data-location]')
  await expect(selected).toHaveAttribute('data-location', 'YSM4aASqPdc4')
  await button('Select Social Hall').click()
  await expect(selected).toHaveAttribute('data-location', 'mdzxC4X2iyEJ')
  await button('27/F').click()
  await expect(selected).toHaveAttribute('data-location', 'dqc3kXTI1Fxg')
  await button('Both floors').click()
  await expect(page.locator('[data-floor]')).toHaveCount(2)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.locator('main:not([inert])')).toBeVisible()
  await expect(page.locator('[data-floor]')).toHaveCount(2)
  await expect(selected).toHaveAttribute('data-location', 'dqc3kXTI1Fxg')
  await button('Select Social Gallery').press('Enter')
  await button('Site').click()
  await expect(selected).toHaveAttribute('data-location', 'YSM4aASqPdc4')
  await expect(page.getByText('North up')).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await button('Plan').click()
  await expect(page.locator('[data-floor="G"]')).toBeVisible()
  await expect(page.locator('main')).toHaveJSProperty('scrollWidth', 390)
})
