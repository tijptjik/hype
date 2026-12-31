// TESTS
import { test, expect } from '@playwright/test'

const selected = 'prismLayer=zJJawV9ay56p&prismLayer=0bf1RYWdpaAt'
const wyndham = 'mapTracking=true&lng=114.15513&lat=22.28044&zoom=18&pitch=0&bearing=0'
for (const width of [1250, 390]) {
  test(`ELN discovers Wyndham on the outdoor map and returns at ${width}px`, async ({
    page,
  }, info) => {
    test.setTimeout(90000)
    page.setDefaultTimeout(12000)
    await page.setViewportSize({ width, height: 820 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(`/?${selected}&${wyndham}`, { waitUntil: 'domcontentloaded' })
    expect(
      (await (await page.request.get('/api/auth/get-session')).json()).user.id,
    ).toBe('hype-local-agent-user')
    const entry = page.getByRole('link', { name: 'Open Wyndham Social indoor map' })
    const button = name => page.getByRole('button', { name, exact: true }).first()
    await expect(entry).toBeAttached({ timeout: 30000 })
    await expect(page.getByTestId('map')).toHaveAttribute(
      'data-map-visual-ready',
      'true',
      { timeout: 30000 },
    )
    await page.waitForURL(url => !url.searchParams.has('prismLayer'))
    await expect(entry).toHaveCount(1)
    const links = page.getByRole('navigation', { name: 'Nearby indoor maps' })
    await expect(links).toHaveCount(0)
    await expect(entry).toHaveCSS('clip-path', 'inset(50%)')
    // Wait for the final edition markers before capturing the overlapping entrance.
    await expect(page.locator('#map [data-feature-id]').first()).toBeVisible({
      timeout: 15000,
    })
    await page.screenshot({ path: info.outputPath('outdoor.png') })
    await page.mouse.move(width / 2, 340)
    await expect(page.locator('#map canvas.maplibregl-canvas')).toHaveCSS(
      'cursor',
      'pointer',
    )
    await page.mouse.click(width / 2, 340)
    await expect(page.locator('[data-station-scene]')).toBeVisible({ timeout: 15000 })
    if (width === 390)
      await page.locator('[data-station-legend=levels] summary').first().click()
    await button('27/F').click()
    await expect(page.locator('[data-station-level="27"]')).toBeVisible()
    await page.screenshot({ path: info.outputPath('studio.png') })
    await button('Surroundings').click()
    await expect(entry).toBeAttached({ timeout: 15000 })
    await expect(page).toHaveURL(/lng=114.15513&lat=22.28044/)
    if (width === 390) return
    await button('Maps').click()
    await button('Unpin 2027 - 4th Edition').click()
    await expect(button('Share 1 map')).toBeVisible()
    await expect(entry).toBeAttached()
    await button('Unpin 2025 - 2nd Edition').click()
    await expect(entry).toHaveCount(0)
    await button('Expand Layers').click()
    await button('Activate 2027 - 4th Edition').click()
    await expect(entry).toBeAttached()
  })
}
test('ELN retains published station entry on the general map', async ({ page }) => {
  test.setTimeout(90000)
  page.setDefaultTimeout(12000)
  await page.setViewportSize({ width: 1200, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(
    `/?${selected}&mapTracking=true&lng=114.1581&lat=22.2847&zoom=18&bearing=0&pitch=0`,
    { waitUntil: 'domcontentloaded' },
  )
  const entry = page.getByRole('link', { name: 'Open Hong Kong indoor map' })
  await expect(entry).toBeAttached({ timeout: 30000 })
  await expect(page.getByTestId('map')).toHaveAttribute(
    'data-map-visual-ready',
    'true',
    { timeout: 30000 },
  )
  await page.waitForURL(url => !url.searchParams.has('prismLayer'))
  await expect(
    page.getByRole('navigation', { name: 'Nearby indoor maps' }),
  ).toHaveCount(0)
  await page.mouse.click(600, 450)
  await expect(page).toHaveURL(/premises\/hong-kong-mtr/, { timeout: 12000 })
  await page.getByRole('button', { name: 'All', exact: true }).click()
  await expect(page.locator('[data-station-level]')).toHaveCount(9, { timeout: 30000 })
})
