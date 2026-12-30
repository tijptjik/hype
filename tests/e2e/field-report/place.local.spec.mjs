// TESTING
import { expect, test } from '@playwright/test'

test.describe('mobile touch', () => {
  test.use({ hasTouch: true })

  test('By search fills the draft from SaanSeoi and restores ordinary search on exit', async ({
    page,
  }) => {
    test.setTimeout(150000)
    page.setDefaultTimeout(12000)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const session = await (await page.request.get('/api/auth/get-session')).json()
    expect(session.user.id).toBe('hype-local-agent-user')
    const input = page.locator('#omni-search-bar')
    await input.click({ timeout: 50000 })
    const search = page.getByRole('button', { name: 'By search' })
    await search.click({ timeout: 12000 })
    await expect(input).toBeFocused()
    const prefix = page.getByText('New place', { exact: true }).first()
    await expect(prefix).toBeVisible()
    const cancel = page.getByRole('button', { name: 'Cancel', exact: true }).first()
    await expect(page.locator('[data-omni-tray]:visible')).toHaveCount(0, {
      timeout: 5000,
    })
    await cancel.click()
    await expect(search).toBeVisible()
    await search.click()
    await input.press('Escape')
    await expect(search).toBeVisible()
    await search.click()
    await page.getByRole('button', { name: 'Location settings' }).click()
    const establishments = page.getByRole('checkbox', { name: 'Establishments' })
    await expect(establishments).toBeChecked()
    await expect(page.getByRole('checkbox', { name: 'Buildings' })).toBeChecked()
    await page.getByRole('checkbox', { name: 'Buildings' }).uncheck()
    await input.fill('Bookazine')
    const rows = page.locator('[data-place-result]')
    await expect(rows.first().locator('svg')).toBeVisible({ timeout: 20000 })
    expect(await rows.count()).toBeLessThanOrEqual(6)
    await page.screenshot({ path: process.env.DEV_RUNNER_ARTIFACTS + '/new-place.png' })
    await expect(rows.first().locator('[data-place-category]')).toBeVisible()
    const firstTitle = await rows.first().innerText()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    expect(await rows.first().innerText()).not.toBe(firstTitle)
    await page.getByRole('button', { name: 'Previous', exact: true }).click()
    await rows.first().tap()
    const nav = page.locator('[data-place-candidate]')
    await expect(nav).toBeVisible()
    await expect(page.locator('[data-place-preview]')).toHaveCount(1)
    await expect(page.locator('[data-draft-marker]')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: /active layers/i })).toHaveCount(0)
    const initial = await nav.innerText()
    await nav.getByRole('button', { name: 'Next' }).click()
    expect(await nav.innerText()).not.toBe(initial)
    await nav.getByRole('button', { name: 'Previous' }).click()
    expect(await nav.innerText()).toBe(initial)
    await nav.getByRole('button', { name: 'Back' }).click()
    await expect(input).toHaveValue('Bookazine')
    await expect(page.getByRole('checkbox', { name: 'Buildings' })).not.toBeChecked()
    const result = page
      .getByRole('button', { name: /Bookazine Festival Walk/i })
      .first()
    for (let i = 0; i < 3 && !(await result.isVisible()); i++)
      await page.getByRole('button', { name: 'Next', exact: true }).click()
    await result.tap()
    await expect(nav).toContainText('Bookazine Festival Walk')
    await page.screenshot({ path: process.env.DEV_RUNNER_ARTIFACTS + '/candidate.png' })
    await page.getByRole('button', { name: 'Accept', exact: true }).click()
    await expect(page.locator('[data-draft-marker]')).toHaveCount(1, { timeout: 15000 })
    await page
      .getByRole('heading', { name: /active layers/i })
      .locator('..')
      .getByRole('button')
      .first()
      .click({ timeout: 10000 })
    await page.getByRole('button', { name: 'Continue', exact: true }).click()
    await expect(page.locator('[data-feature-card-gallery]')).toBeVisible({
      timeout: 15000,
    })
    await expect(page.getByText(/Bookazine Festival Walk/i).first()).toBeVisible()
    await expect(page.getByText(/Tat Chee Avenue/i).first()).toBeVisible()
  })
})

test('desktop Tab previews a place without starting a draft', async ({ page }) => {
  test.setTimeout(100000)
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const session = await (await page.request.get('/api/auth/get-session')).json()
  expect(session.user.id).toBe('hype-local-agent-user')
  const input = page.locator('#omni-search-bar')
  await input.click({ timeout: 50000 })
  await page.getByRole('button', { name: 'By search' }).click()
  await input.fill('Bookazine')
  const rows = page.locator('[data-place-result]')
  await expect(rows.first()).toBeVisible({ timeout: 20000 })
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab')
  await expect(rows.first()).toBeFocused()
  const marker = page.locator('[data-place-preview]')
  await expect(marker).toBeVisible()
  await expect
    .poll(async () =>
      marker.evaluate(node => {
        const rect = node.getBoundingClientRect()
        const map = document.querySelector('.maplibregl-canvas').getBoundingClientRect()
        return Math.hypot(
          rect.x + rect.width / 2 - map.x - map.width / 2,
          rect.y + rect.height / 2 - map.y - map.height / 2,
        )
      }),
    )
    .toBeLessThan(2)
  await expect(page.locator('[data-draft-marker]')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(marker).toHaveCount(0)
})
