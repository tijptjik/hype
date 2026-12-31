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
    await page.mouse.move(width / 2 + 25, 303)
    await expect(page.locator('#map canvas.maplibregl-canvas')).toHaveCSS(
      'cursor',
      'pointer',
    )
    await page.mouse.click(width / 2 + 25, 303)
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
for (const width of [1250, 390]) {
  test(`ELN zooms into Wyndham and returns at the rotated bearing at ${width}px`, async ({
    page,
  }) => {
    test.setTimeout(90000)
    page.setDefaultTimeout(12000)
    await page.setViewportSize({ width, height: 820 })
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto(
      `/?${selected}&${wyndham.replace('pitch=0&bearing=0', 'pitch=20&bearing=32')}`,
      { waitUntil: 'domcontentloaded' },
    )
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
    // The geographic name sits above the covers in this tilted, rotated camera.
    await expect(page.locator('#map [data-feature-id]').first()).toBeVisible()
    await page.mouse.move(width / 2 + 30, 293)
    await expect(page.locator('#map canvas.maplibregl-canvas')).toHaveCSS(
      'cursor',
      'pointer',
    )
    await page.evaluate(() => {
      window.pathFrames = []
      const sample = () => {
        const scene = document.querySelector('[data-station-scene]')
        const surface = document.querySelector('[data-station-surface]')
        const points = [...document.querySelectorAll('#map [data-feature-id]')].map(
          n => n.getBoundingClientRect().x,
        )
        window.pathFrames.push([
          Math.max(...points) - Math.min(...points),
          scene?.viewBox.baseVal.width,
          scene?.dataset.cameraBearing,
          surface?.dataset.stationReturn,
          surface && Number(getComputedStyle(surface).opacity),
        ])
        if (window.pathFrames.length < 1000) requestAnimationFrame(sample)
      }
      sample()
    })
    await page.mouse.click(width / 2 + 30, 293)
    await expect(page.locator('[data-station-scene]')).toBeVisible({ timeout: 15000 })

    const scene = page.locator('[data-station-scene]')

    await expect
      .poll(async () => Number(await scene.getAttribute('data-camera-bearing')))
      .toBeCloseTo(-32, 1)
    await expect
      .poll(async () => Number(await scene.getAttribute('data-camera-tilt')))
      .toBeCloseTo(20, 1)
    await expect(page.locator('[data-station-surface]')).toHaveCSS('opacity', '1')
    await page.getByRole('application', { name: 'Station plan controls' }).focus()
    await page.keyboard.press('ArrowRight')
    await expect
      .poll(async () => Number(await scene.getAttribute('data-camera-bearing')))
      .toBeCloseTo(-22, 1)
    await button('Surroundings').click()
    await expect(scene).toHaveCount(0, { timeout: 30000 })
    const frames = await page.evaluate(() => window.pathFrames)
    // Marker separation changes with outdoor zoom. The scene then fades in above it.
    const approach = frames
      .slice(
        0,
        frames.findIndex(f => f[1]),
      )
      .map(f => f[0])
      .filter(Number.isFinite)
    expect(new Set(approach).size).toBeGreaterThan(3)
    expect(Math.max(...approach)).toBeGreaterThan(approach[0] * 1.05)
    expect(frames.some(f => f[1] && !f[3] && f[4] > 0 && f[4] < 1)).toBe(true)
    expect(frames.filter(f => f[3]).every(f => Math.abs(Number(f[2]) + 22) < 0.1)).toBe(
      true,
    )
    await expect(page).toHaveURL(url => url.pathname === '/')
    const u = new URL(page.url())
    expect(Number(u.searchParams.get('pitch'))).toBeCloseTo(20, 1)
    expect(Number(u.searchParams.get('bearing'))).toBeCloseTo(22, 1)
    expect(Number(u.searchParams.get('zoom'))).toBeCloseTo(18, 1)
    expect(
      new Set(frames.filter(f => f[3] === 'zooming').map(f => f[1])).size,
    ).toBeGreaterThan(2)
    expect(frames.some(f => f[3] === 'fading' && f[4] > 0 && f[4] < 1)).toBe(true)
  })
}
