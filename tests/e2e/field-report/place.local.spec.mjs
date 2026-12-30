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
    await expect(page.getByRole('checkbox')).toHaveCount(0)
    await expect(
      page.getByRole('button', { name: 'Open', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true')
    await input.fill('Bookazine')
    const rows = page.locator('[data-place-result]')
    await expect(rows.first().locator('svg')).toBeVisible({ timeout: 20000 })
    expect(await rows.count()).toBeGreaterThan(6)
    const list = page.locator('[data-place-list]')
    await expect(page.locator('[data-place-count]')).toHaveText(
      String(await rows.count()),
    )
    expect(await list.evaluate(node => node.clientHeight)).toBeLessThanOrEqual(384)
    await page.screenshot({ path: process.env.DEV_RUNNER_ARTIFACTS + '/new-place.png' })
    await expect(rows.first().locator('[data-place-category]')).toBeVisible()
    await rows.nth(7).scrollIntoViewIfNeeded()
    const top = await list.evaluate(node => node.scrollTop)
    expect(top).toBeGreaterThan(0)
    await rows.nth(7).tap()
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
    expect(await list.evaluate(node => node.scrollTop)).toBe(top)
    await expect(rows.nth(7)).toHaveAttribute('aria-current', 'true')
    const result = page
      .getByRole('button', { name: /Bookazine Festival Walk/i })
      .first()
    await result.tap()
    await expect(nav).toContainText('Bookazine Festival Walk')
    await page.screenshot({ path: process.env.DEV_RUNNER_ARTIFACTS + '/candidate.png' })
    await page.getByRole('button', { name: 'Accept', exact: true }).click()
    await expect(page.locator('[data-draft-marker]')).toHaveCount(1, { timeout: 15000 })
    const chooser = page.getByRole('dialog').filter({ hasText: /active layers/i })
    await expect(chooser).toBeVisible()
    await expect(
      chooser.getByRole('button', { name: /Historic\b|Dismantled/i }),
    ).toHaveCount(0)
    await chooser.getByRole('button', { name: 'Find Other' }).click()
    const resources = page.getByPlaceholder(
      'Search organisations, projects, and layers',
    )
    await resources.fill('Current')
    await expect(
      page
        .getByRole('dialog')
        .getByRole('button', { name: /Current/i })
        .first(),
    ).toBeVisible()
    for (const name of ['Historic', 'Dismantled']) {
      await resources.fill(name)
      await expect(
        page
          .getByRole('dialog')
          .getByRole('button', { name: new RegExp(name + '\\b', 'i') }),
      ).toHaveCount(0)
    }
    await page.getByRole('button', { name: /Select Active/i }).click()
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
  await input.press('Shift+Tab')
  await expect(
    page.getByRole('button', { name: 'Cancel', exact: true }).first(),
  ).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(page.getByRole('button', { name: 'Location settings' })).toBeFocused()
  await input.focus()
  await input.press('Tab')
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
  for (let i = 0; i < 7; i++) await page.keyboard.press('Tab')
  await expect(rows.nth(7)).toBeFocused()
  await expect(page.locator('[data-place-result][aria-current=true]')).toHaveCount(1)
  await expect(rows.nth(7)).toHaveAttribute('aria-current', 'true')
  expect(
    await page.locator('[data-place-list]').evaluate(node => node.scrollTop),
  ).toBeGreaterThan(0)
  const title = await rows.nth(7).locator('span').nth(1).innerText()
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-place-candidate]')).toContainText(title)
  await page.keyboard.press('Escape')
  await input.press('Escape')
  await expect(marker).toHaveCount(0)
})

test('candidate address scrolls only on overflow at desktop and mobile widths', async ({
  page,
}) => {
  test.setTimeout(145000)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-user',
  )
  const input = page.locator('#omni-search-bar')
  await input.click({ timeout: 50000 })
  await page.getByRole('button', { name: 'By search' }).click()
  await input.fill('Bookazine')
  const candidate = page.locator('[data-place-candidate]')
  const line = candidate.locator('[data-place-address]')
  const track = line.locator('.bits-scrollable-text__track')
  const transform = () => track.evaluate(node => getComputedStyle(node).transform)
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 844 })
    for (const [label, overflow] of [
      ['Oriental Crystal Commercial Building', true],
      ['G.F, 46 Lyndhurst Terrace', false],
    ]) {
      await page
        .getByRole('button', { name: new RegExp(label, 'i') })
        .first()
        .click({ timeout: 20000 })
      await page.mouse.move(5, 500)
      await expect(line.locator('[data-overflow]')).toHaveAttribute(
        'data-overflow',
        String(overflow),
      )
      expect(await line.evaluate(node => node.clientHeight)).toBe(16)
      const initial = await transform()
      const controls = () =>
        candidate.evaluate(node =>
          [...node.querySelectorAll('strong,button')].map(el => {
            const r = el.getBoundingClientRect()
            const bar = node.getBoundingClientRect()
            return [r.x - bar.x, r.y - bar.y, r.width, r.height]
          }),
        )
      const before = await controls()
      if (overflow) {
        await expect.poll(transform, { timeout: 6500 }).not.toBe(initial)
        await page.screenshot({
          path: process.env.DEV_RUNNER_ARTIFACTS + '/address-' + width + '.png',
        })
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await expect(track).toHaveCount(0)
        await expect(line).toHaveText(await line.getAttribute('title'))
        await page.emulateMedia({ reducedMotion: 'no-preference' })
      } else {
        await page.waitForTimeout(3050)
        expect(await transform()).toBe(initial)
      }
      expect(await controls()).toEqual(before)
      await candidate.getByRole('button', { name: 'Back' }).click()
    }
  }
})

test('interrupted establishment searches recover without retyping', async ({
  page,
}) => {
  test.setTimeout(120000)
  let attempts = 0
  await page.route(/searchDraftLocations/, route => {
    attempts++
    return attempts <= 2 ? route.abort('failed') : route.continue()
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const session = await (await page.request.get('/api/auth/get-session')).json()
  expect(session.user.id).toBe('hype-local-agent-user')
  const input = page.locator('#omni-search-bar')
  await input.click({ timeout: 50000 })
  await page.getByRole('button', { name: 'By search' }).click()
  await input.fill('bookaz')
  await page.getByRole('button', { name: 'Retry search' }).click({ timeout: 15000 })
  await expect(
    page.getByRole('button', { name: /Bookazine Festival Walk/i }).first(),
  ).toBeVisible({ timeout: 20000 })
  await expect(input).toHaveValue('bookaz')
  expect(attempts).toBe(3)
})
