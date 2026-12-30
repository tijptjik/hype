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
  await expect
    .poll(() =>
      summaries
        .locator('img')
        .evaluateAll(
          images =>
            images.filter(img => (img as HTMLImageElement).naturalWidth > 0).length,
        ),
    )
    .toBe(9)
  await page.screenshot({ path: output + '/events-rows.png' })
  await page.getByRole('button', { name: 'Filters', exact: true }).click()
  await expect(events.getByRole('group', { name: 'Event filters' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Filters', exact: true }).click()
  await expect(events.getByLabel('Results: 82')).toBeVisible()
  const checkIndent = async () => {
    const heading = await cz
      .getByRole('heading', { name: '20 February 2027' })
      .first()
      .evaluate(
        el =>
          el.getBoundingClientRect().left +
          parseFloat(getComputedStyle(el).paddingLeft),
      )
    // Measure the leading edge of the outlined time control.
    const leading = await cz
      .getByRole('link')
      .first()

      .evaluate(el => el.getBoundingClientRect().left)
    expect(leading - heading).toBeGreaterThanOrEqual(12)
    expect(leading - heading).toBeLessThanOrEqual(20)
  }
  await cz.locator('[aria-expanded]').click()
  await expect(cz.getByRole('link')).toHaveCount(9)
  await expect(cz.getByRole('heading', { name: '20 February 2027' })).toHaveCount(1)
  await expect(cz.getByRole('link').first()).not.toContainText('February')
  await expect(cz.getByRole('link').first()).toContainText('18:00 - 18:10')
  await checkIndent()
  await page.getByRole('button', { name: 'Card', exact: true }).click()
  await expect(cz.locator('article')).toBeVisible()
  await checkIndent()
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
  await expect(from).toContainText('20 February 2027')
  await to.click()
  await grid.locator('[data-value="2027-02-20"]').first().click()
  await expect(to).toContainText('20 February 2027')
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
  await expect(to).toHaveAccessibleName('To Any date')
})
test('Feature shows linked times only where associations exist', async ({ page }) => {
  test.setTimeout(130000)
  await openAdmin(page, '/admin/features/eln2027BookCZ')
  const tab = page.getByRole('button', { name: 'Events', exact: true })
  await expect(tab).toBeVisible({ timeout: 30000 })
  await tab.click({ timeout: 30000 })
  const section = page.getByRole('region', { name: 'Linked events' })
  await expect(section.getByRole('link')).toHaveCount(9)
  await expect(section.getByRole('link').first()).toContainText('18:00')
  await section.getByRole('link').first().click({ timeout: 30000 })
  await expect(page).toHaveURL(/admin\/events\/eln2027BookCZ/)
  await openAdmin(page, '/admin/features/eln2024Spot001')
  await expect(
    page.getByRole('button', { name: 'History', exact: true }).first(),
  ).toBeVisible({ timeout: 20000 })
  await expect(tab).toHaveCount(0)
})

test('date bounds reserve the populated width in both views', async ({ page }) => {
  await openAdmin(page, '/admin/events')
  const search = page.getByRole('textbox', { name: 'Filter', exact: true })
  const bounds = ['From', 'To'].map(name =>
    page.getByRole('button', { name: new RegExp('^' + name + ' ') }),
  )
  const geometry = () =>
    Promise.all(
      [...bounds, search].map(control =>
        control.evaluate(el =>
          [el.getBoundingClientRect().x, el.getBoundingClientRect().width].map(
            Math.round,
          ),
        ),
      ),
    )
  await expect(bounds[0]).toBeVisible({ timeout: 30000 })
  await page.evaluate(() => document.fonts.ready.then(() => true))
  for (const view of ['Table', 'Card']) {
    if (view === 'Card')
      await page.getByRole('button', { name: view, exact: true }).click()
    const filters = page.getByRole('group', { name: 'Event filters' })
    const actions = await Promise.all(
      [
        filters.getByRole('button', { name: 'Sort', exact: true }),
        filters.getByLabel('Results: 82'),
        filters.getByRole('button', { name: 'Reset filters' }),
      ].map(control => control.evaluate(el => el.getBoundingClientRect().x)),
    )
    expect(actions[0]).toBeLessThan(actions[1])
    expect(actions[1]).toBeLessThan(actions[2])
    expect(actions[2]).toBeGreaterThan(1350)
    const initial = await geometry()
    for (const bound of bounds) {
      await expect(bound).toHaveAccessibleName(/ Any date$/)
      await bound.click()
      await page.getByLabel('Year', { exact: true }).selectOption({ label: '2027' })
      await page
        .getByLabel('Month', { exact: true })
        .selectOption({ label: 'September' })
      await page.getByRole('grid').locator('[data-value="2027-09-28"]').first().click()
      await expect(bound).toHaveAccessibleName(/28 September 2027$/)
      expect(await geometry()).toEqual(initial)
      await bound.click()
      await page.getByRole('button', { name: 'Clear date' }).click()
      await expect(bound).toHaveAccessibleName(/ Any date$/)
      expect(await geometry()).toEqual(initial)
    }
  }
})

test('Events sorts matching entries without exposing the retired purpose filter', async ({
  page,
}) => {
  await openAdmin(page, '/admin/events')
  const events = page.getByRole('region', { name: 'Events', exact: true })
  await expect(events.getByText('Purpose', { exact: true })).toHaveCount(0)
  const first = events.locator('[data-event-item]').first()
  await expect(first).toBeVisible({ timeout: 30000 })
  await events.getByRole('button', { name: 'Sort', exact: true }).click()
  // The ELN fixture uses book titles for Features, independently of country names.
  const groups = events.locator('[data-event-item^="feature:"] [data-index-action]')
  await expect(groups).toHaveCount(9)
  const titles = await groups.evaluateAll(nodes =>
    nodes.map(node => node.getAttribute('aria-label')!.split(' · ')[0]),
  )
  const sorted = [...titles].sort((a, b) => a.localeCompare(b, 'en'))
  let previous = 'Start time'
  for (const field of ['Title', 'End time', 'Age', 'Updated', 'Start time']) {
    await events.getByText(previous, { exact: true }).first().click()
    await page.getByRole('option', { name: field, exact: true }).click()
    await expect(first).toBeVisible()
    if (field === 'Title')
      await expect(groups.first()).toHaveAccessibleName(sorted[0] + ' · 9 events')
    await events.locator('[data-tooltip="asc"]').click()
    if (field === 'Title')
      await expect(groups.first()).toHaveAccessibleName(sorted[8] + ' · 9 events')
    await events.locator('[data-tooltip="desc"]').click()
    previous = field
  }
})

test('shared index indicators describe icons and states and dismiss on scroll', async ({
  page,
}) => {
  await openAdmin(page, '/admin/events')
  for (const resource of ['events', 'features']) {
    if (resource === 'features') await page.goto('/admin/features')
    const stats = page.locator('[data-index-stats]').first()
    await expect(stats).toBeVisible({ timeout: 30000 })
    // Wait for the admin shell entrance to settle before hovering an eight-pixel dot.
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.allSettled(
        document
          .getAnimations()
          .filter(
            a =>
              a.effect?.getComputedTiming().iterations === 1 &&
              Number(a.effect?.getComputedTiming().endTime) < 1200,
          )
          .map(a => a.finished),
      )
    })
    const tip = page.getByRole('tooltip')
    for (const target of [
      stats.locator('[data-tooltip]').first(),
      stats.locator('[role=img]').first(),
    ]) {
      const label = await target.getAttribute('data-tooltip')
      await target.hover()
      await expect(tip).toHaveText(label ?? '', { timeout: 1000 })
      await page.keyboard.press('Escape')
      await expect(tip).toHaveCount(0)
    }
    await stats.locator('[data-tooltip]').first().hover()
    await expect(tip).toBeVisible({ timeout: 1000 })
    await page.mouse.wheel(0, 500)
    await expect(tip).toHaveCount(0)
  }
})

test('Events separates title and description coverage from the timing cluster', async ({
  page,
}) => {
  await openAdmin(page, '/admin/events')
  const group = page.locator('[data-event-item="feature:eln2027BookCZ"]')
  await expect(group).toBeVisible({ timeout: 30000 })
  const title = group.locator('[data-tooltip="Title translations"]')
  const description = group.locator('[data-tooltip="Description translations"]')
  await expect(title).toBeVisible()
  await expect(description).toBeVisible()
  for (const width of [1200, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    const columns = await group
      .locator('[data-entity-index]')
      .evaluate(el => Array.from(el.children, c => c.getBoundingClientRect()))
    expect(columns).toHaveLength(4)
    expect(columns.every((rect, i) => !i || rect.left >= columns[i - 1].right)).toBe(
      true,
    )
    const clock = await group.getByText('18:00 - 22:10', { exact: true }).boundingBox()
    const stats = await group.locator('[data-index-stats]').first().boundingBox()
    expect(clock && stats && stats.x - clock.x - clock.width).toBeGreaterThan(24)
  }
  await expect(
    group.getByRole('img', { name: /Title · English · 9 of 9 · Yes/ }),
  ).toBeVisible()
  await expect(
    group.getByRole('img', { name: /Description · English · 0 of 9 · No/ }),
  ).toBeVisible()
})
test('Felix Austria shares one heading and opens each reading separately', async ({
  page,
}) => {
  await openAdmin(page, '/admin/events')
  const toggle = page.getByRole('button', { name: /Felix Austria.*9 events/ })
  await expect(toggle).toBeVisible({ timeout: 30000 })
  await toggle.click()
  const group = page.locator('[data-event-item]').filter({ has: toggle })
  const links = group.getByRole('link', { name: /Felix Austria/ })
  await expect(links).toHaveCount(9)
  await expect(group.getByText(/Ukraine: Felix Austria/)).toHaveCount(1)
  await expect(group.getByRole('heading', { name: '20 February 2027' })).toHaveCount(1)
  const hrefs = await links.evaluateAll(nodes =>
    nodes.map(node => node.getAttribute('href')),
  )
  expect(new Set(hrefs).size).toBe(9)
  await expect(links.last()).toHaveText('22:00 - 22:10')
  await links.last().click()
  await expect(page).toHaveURL(new RegExp(hrefs[8] + '$'))
})
