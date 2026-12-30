import { test, expect } from '@playwright/test'

test('linked controls stay visible until the next Feature resolves', async ({
  page,
}) => {
  test.setTimeout(290000)
  page.setDefaultNavigationTimeout(100000)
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
  const policy = page.getByRole('button', { name: 'Future update policy', exact: true })
  const info = page.getByRole('button', {
    name: 'About sync, visibility and multilingual editing',
  })
  await expect(policy).toBeEnabled({ timeout: 100000 })
  await expect(info).toBeVisible()
  await page.evaluate(() => {
    window.gaps = []
    const inspect = () => {
      if (
        !document.querySelector(
          '[data-location-options] button[aria-label="Future update policy"]',
        ) ||
        !document.querySelector(
          '[aria-label="About sync, visibility and multilingual editing"]',
        )
      )
        window.gaps.push(location.pathname)
    }
    window.controlsObserver = new MutationObserver(inspect)
    window.controlsObserver.observe(document.body, { childList: true, subtree: true })
  })
  // Delay only the association read. The server supplies both the linked and unlinked results.
  for (const id of ['elnBook00009', 'eln2027Slot09']) {
    const linked = id === 'elnBook00009'
    const pending = Promise.withResolvers()
    const release = Promise.withResolvers()
    await page.route(
      /\/_app\/remote\/[^/]+\/getFeatureLocation\?/,
      async route => {
        pending.resolve()
        await release.promise
        await route.continue()
      },
      { times: 1 },
    )
    await page.evaluate(id => {
      const link = document.createElement('a')
      link.href =
        '/admin/features/' + id + '?mapPrisms=1&prismProject=vGBvWfSZNELM#location'
      document.body.append(link)
      link.click()
      link.remove()
    }, id)
    await expect(page).toHaveURL(new RegExp(id + '.*#location'), { timeout: 30000 })
    await expect(page.locator('[data-pending-policy]')).toBeVisible({ timeout: 30000 })
    await expect(policy).toBeDisabled()
    await expect(info).toBeVisible()
    await expect(page.locator('[data-sync-policy-content]')).toHaveCount(0)
    await pending.promise
    if (!linked) await page.evaluate(() => window.controlsObserver.disconnect())
    release.resolve()
    if (linked) {
      await expect(policy).toBeEnabled({ timeout: 30000 })
      await expect(info).toBeVisible()
    }
  }
  expect(await page.evaluate(() => window.gaps)).toEqual([])
  await expect(policy).toHaveCount(0)
  await expect(info).toHaveCount(0)
})
test('Location navigation keeps the facet, map and marker locality chain', async ({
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
  const nav = page.locator('[data-location-options] [data-feature-stepper]:visible')
  const button = name => nav.getByRole('button', { name, exact: true })
  await expect(button('Next')).toBeEnabled({ timeout: 35000 })
  for (const width of [1200, 1680]) {
    await page.setViewportSize({ width, height: 1020 })
    await page.waitForTimeout(600)
    const box = await nav.boundingBox()
    const display = await page
      .locator('[data-address-toolbar-display]:visible')
      .boundingBox()
    expect(box.x + 1).toBeGreaterThanOrEqual(display.x + display.width)
    expect(box.x + box.width).toBeLessThan(width)
  }
  const map = page.locator('.bits-feature-visual canvas').first()
  await expect(map).toBeVisible({ timeout: 30000 })
  const node = await map.elementHandle()
  const y = (await map.boundingBox()).y
  await button('Next').click()
  await expect(page).toHaveURL(/features\/(?!elnBook00011)[^?]+.*#location/, {
    timeout: 25000,
  })
  const chain = page
    .locator('[data-division-group=locality]:visible ol')
    .filter({ hasText: 'Thirty Houses' })
    .first()
  async function check() {
    await expect(chain).toContainText(/Sheung Wan.*Thirty Houses/s, { timeout: 25000 })
    const rows = chain.locator(':scope > li:not([data-locality-child-slot])')
    await expect(rows).toHaveCount(2)
    expect((await rows.last().boundingBox()).x).toBeGreaterThan(
      (await rows.first().boundingBox()).x,
    )
    await expect(page.getByText(/The marker moved/)).toHaveCount(0)
  }
  await expect(button('Previous')).toBeEnabled({ timeout: 25000 })
  await button('Previous').click()
  await expect(page).toHaveURL(/elnBook00011.*#location/, { timeout: 25000 })
  await expect(button('Next')).toBeEnabled({ timeout: 25000 })
  expect(await node.evaluate(el => el.isConnected)).toBeTruthy()
  expect((await map.boundingBox()).y).toBe(y)
  await page.goto('/admin/features/elnBook00010#location', {
    waitUntil: 'domcontentloaded',
  })
  await check()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await check()
})
