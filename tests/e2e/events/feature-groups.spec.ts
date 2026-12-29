// TESTS
import { test, expect, type Page } from '@playwright/test'

/** Check the isolated ELN persona before exercising admin navigation.
 * @param page Managed Chrome page.
 * @returns Nothing.
 */
async function openAdmin(page: Page, path: string): Promise<void> {
  page.setDefaultTimeout(10000)
  await page.setViewportSize({ width: 1440, height: 960 })
  expect((await page.goto(path))?.ok()).toBe(true)
  expect(new URL(page.url()).pathname).toBe(path)
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
}
test.setTimeout(90000)
test('ELN groups all 81 readings and keeps programme and individual links', async ({
  page,
}) => {
  await openAdmin(page, '/admin/events')
  const events = page.getByRole('region', { name: 'Events', exact: true })
  const summaries = events.locator('[data-event-item^="feature:"]')
  await expect(summaries).toHaveCount(9, { timeout: 30000 })
  await expect(events.getByRole('link')).toHaveCount(1)
  await expect(events.getByLabel('Results: 82')).toBeVisible()
  const cz = events.locator('[data-event-item="feature:eln2027BookCZ"]')
  await expect(cz.getByRole('button', { name: /Ceilings.*9 events/ })).toBeVisible()
  await expect(cz.locator('img').first()).toBeVisible()
  await expect
    .poll(() =>
      cz
        .locator('img')
        .first()
        .evaluate(el => (el as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0)
  // biome-ignore lint/suspicious/noUndeclaredEnvVars: managed browser evidence.
  const output = process.env.DEV_RUNNER_ARTIFACTS
  await page.screenshot({ path: output + '/events-rows.png' })
  await page.getByRole('button', { name: 'Filters', exact: true }).click()
  await expect(events.getByRole('group', { name: 'Event filters' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Filters', exact: true }).click()
  await expect(events.getByLabel('Results: 82')).toBeVisible()
  await cz.locator('[aria-expanded]').click()
  await expect(cz.getByRole('link')).toHaveCount(9)
  await expect(cz.getByRole('link').first()).toContainText('18:00')
  await page.getByRole('button', { name: 'Card', exact: true }).click()
  await expect(cz.locator('article')).toBeVisible()
  await cz.getByRole('link').last().click({ trial: true })
  await expect(cz.getByRole('link')).toHaveCount(9)
  await cz.locator('[aria-expanded]').click()
  await expect(cz.getByRole('link')).toHaveCount(0)
  await page.screenshot({ path: output + '/events-cards.png' })
  await page.getByRole('textbox', { name: 'Filter', exact: true }).fill('Ceilings')
  await expect(summaries).toHaveCount(1)
  await expect(events.getByLabel('Results: 9')).toBeVisible()
  await page.getByRole('button', { name: 'Table', exact: true }).click()
  await expect(cz.locator('article')).toHaveCount(0)
  await cz.locator('[aria-expanded]').click()
  await cz.getByRole('link').first().click()
  await expect(page).toHaveURL(/admin\/events\/eln2027BookCZ/)
})
test('top bar date controls support keyboard, calendar, themes, overlap and clearing', async ({
  page,
}) => {
  await openAdmin(page, '/admin/events')
  const search = page.getByRole('textbox', { name: 'Filter', exact: true })
  const from = page.getByRole('button', { name: /^From( |$)/ })
  const to = page.getByRole('button', { name: /^To( |$)/ })
  await expect(from).toBeVisible({ timeout: 20000 })
  await search.focus()
  await search.press('Shift+Tab')
  await expect(to).toBeFocused()
  await to.press('Shift+Tab')
  await expect(from).toBeFocused()
  await from.press('Enter')
  const grid = page.getByRole('grid')
  await expect(grid).toBeVisible()
  const colors = []
  for (const theme of ['hype-dark', 'hype-light']) {
    await page.evaluate(
      t => document.documentElement.setAttribute('data-theme', t),
      theme,
    )
    await expect
      .poll(() =>
        grid.evaluate(
          el =>
            getComputedStyle(el.closest('[role=dialog]') ?? el).getPropertyValue(
              '--theme-panel',
            ) ===
            getComputedStyle(document.documentElement).getPropertyValue(
              '--theme-panel',
            ),
        ),
      )
      .toBe(true)
    colors.push(
      await grid.evaluate(
        el => getComputedStyle(el.closest('[role=dialog]') ?? el).backgroundColor,
      ),
    )
  }
  expect(colors[0]).not.toBe(colors[1])
  await page.getByLabel('Year', { exact: true }).selectOption({ label: '2027' })
  await page.getByLabel('Month', { exact: true }).selectOption({ label: 'February' })
  await grid.locator('[data-value="2027-02-20"]').first().click()
  await expect(from).toContainText('2027-02-20')
  await to.click()
  await grid.locator('[data-value="2027-02-20"]').first().click()
  await expect(to).toContainText('2027-02-20')
  await expect(page.getByLabel('Results: 82')).toBeVisible()
  for (const mode of ['Card', 'Table']) {
    await page.getByRole('button', { name: mode, exact: true }).click()
    for (const width of [1200, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      const boxes = await Promise.all([from, to, search].map(l => l.boundingBox()))
      expect(
        boxes.every(b => b && b.width > 90 && b.x + b.width <= width && b.y < 65),
      ).toBe(true)
      expect(
        boxes[0] &&
          boxes[1] &&
          boxes[2] &&
          boxes[0].x + boxes[0].width <= boxes[1].x &&
          boxes[1].x + boxes[1].width <= boxes[2].x,
      ).toBe(true)
    }
  }
  await from.click()
  await page.getByRole('button', { name: 'Clear date' }).click()
  await to.click()
  await grid.locator('[data-value="2027-02-19"]').first().click()
  await expect(page.getByText('No events match your selection.')).toBeVisible()
  await page.getByRole('button', { name: 'Reset filters' }).click()
  await expect(page.getByLabel('Results: 82')).toBeVisible()
  await expect(to).toHaveText('To')
})
test('Feature shows linked times only where associations exist', async ({ page }) => {
  await openAdmin(page, '/admin/features/eln2027BookCZ')
  const tab = page.getByRole('button', { name: 'Events', exact: true })
  await expect(tab).toBeVisible({ timeout: 30000 })
  await tab.click()
  const section = page.getByRole('region', { name: 'Linked events' })
  await expect(section.getByRole('link')).toHaveCount(9)
  await expect(section.getByRole('link').first()).toContainText('18:00')
  await section.getByRole('link').first().click()
  await expect(page).toHaveURL(/admin\/events\/eln2027BookCZ/)
  await openAdmin(page, '/admin/features/eln2024Spot001')
  await expect(
    page.getByRole('button', { name: 'History', exact: true }).first(),
  ).toBeVisible({ timeout: 20000 })
  await expect(tab).toHaveCount(0)
})
