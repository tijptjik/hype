import { test, expect } from '@playwright/test'
test('Location directory, profile section alignment, New and lifecycle help', async ({
  page,
}) => {
  test.setTimeout(210000)
  page.setDefaultTimeout(30000)
  await page.setViewportSize({ width: 1800, height: 1050 })
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  const go = async path => {
    await page.goto('/admin/locations' + path, { waitUntil: 'domcontentloaded' })
  }
  await go('/fH_D5BSkcrYj')
  const areas = page.locator('[data-venue-areas]:visible')
  await expect(areas.getByRole('article')).toHaveCount(3, { timeout: 45000 })
  const boxes = async locators => Promise.all(locators.map(l => l.boundingBox()))
  const headings = [
    '[data-location-panel] h2',
    '[data-address-details] h2',
    '[data-address-divisions] h2',
    '[data-venue-areas] h3',
    '[aria-label="Communications"] h2',
  ].map(s => page.locator(s + ':visible').first())
  for (const h of headings)
    await expect(h.locator('svg')).toHaveCSS('width', '20px', { timeout: 10000 })
  const [side, address, divisions, area, comm, parts, section] = await boxes([
    ...headings,
    page.locator('[data-address-parts]:visible').first(),
    areas,
  ])
  console.log({ side, address, divisions, area, comm, parts, section })
  for (const h of [side, divisions])
    expect.soft(Math.abs(h.y - address.y)).toBeLessThan(2)
  for (const h of [area, comm]) expect.soft(h.x).toBe(address.x)
  expect
    .soft(
      Math.abs(area.y - parts.y - parts.height - (comm.y - section.y - section.height)),
    )
    .toBeLessThan(2)
  await page.setViewportSize({ width: 1200, height: 900 })
  await expect(areas).toBeVisible()
  expect(await areas.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await page.setViewportSize({ width: 1800, height: 1050 })
  await go('/ieZZ3mHVqTKd?edit=true')
  const add = areas.getByRole('button', { name: 'New', exact: true })
  await expect(add).toBeVisible({ timeout: 45000 })
  await expect(areas.getByRole('article')).toHaveCount(0)
  await add.click()
  await expect(page.getByLabel('Area name · en')).toBeFocused()
  await areas.getByRole('button', { name: 'Cancel' }).click()
  await expect(add).toBeEnabled()
  await go('/e8xTZSdCl_4C?edit=true')
  const panel = page.locator('[data-location-view=fields]:visible')
  await expect(panel).toBeVisible({ timeout: 45000 })
  const compare = async (name, selector, input) => {
    const field = panel.getByRole('button', { name, exact: true })
    if (await field.isVisible()) await field.click()
    const group = page.locator(selector + ':visible')
    const action = group
      .getByRole('button', { name: new RegExp(': ' + name + '$') })
      .first()
    await action.focus()
    const [a, b] = await boxes([action, group.locator(input).first()])
    console.log(name, a, b)
    expect.soft(Math.abs(a.y + a.height / 2 - b.y - b.height / 2)).toBeLessThan(1)
  }
  await compare('Brand', '[data-identity-field=brandId]', 'input:visible')
  await compare('Status', '[data-location-section=statuses]', '[role=combobox]:visible')
  const help = page.getByRole('button', { name: 'Help with Status' })
  const text = page.getByText(/Operations have paused/)
  await help.hover()
  await expect(text).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(text).toBeHidden()
  await page.mouse.move(1, 1)
  await help.focus()
  await help.press('Tab')
  await page.keyboard.press('Shift+Tab')
  await expect(text).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(text).toBeHidden()
  await go(
    '/building:64b6bf79777a8eca00646a058d7286120ce2714e1e21805306468a59f97a1409?organisation=oDucgyH4H4Bm&edit=true',
  )
  await expect(panel).toBeVisible({ timeout: 45000 })
  const status = panel.getByRole('button', { name: 'Status', exact: true })
  if (await status.isVisible()) await status.click()
  await help.hover({ timeout: 15000 })
  await expect(page.getByText(/building still exists/)).toBeVisible()
  await expect(text).toHaveCount(0)
  await page.keyboard.press('Escape')
  await go('/e8xTZSdCl_4C#relationships')
  const rel = page.getByRole('region', { name: 'Location relationships' })
  await expect(rel.getByRole('heading')).toHaveCount(5, { timeout: 45000 })
  await rel
    .getByRole('button', { name: 'Help with Relationships', exact: true })
    .hover()
  await expect(page.getByText(/Manage where this place belongs/)).toBeVisible()
  await go('')
  await expect(
    page.locator('a[href^="/admin/locations/"]:visible').first(),
  ).toBeVisible({ timeout: 30000 })
})
