// TESTS
import { expect, test } from '@playwright/test'

const route = '/indoor/33-wyndham-street'
async function alignment(page, floor) {
  const layer = page.locator(`[data-station-level="${floor}"]`)
  const image = layer.locator('[data-floor-artwork]')
  await expect(image).toBeVisible()
  await expect
    .poll(() =>
      layer.evaluate((g, f) => {
        const img = g.querySelector('[data-floor-artwork]')
        const lift = g.querySelector(`[data-unit-target="${f}-lift-2"]`)
        if (!lift) return Infinity
        const box = lift.getBoundingClientRect()
        const point = new DOMPoint(
          (f === 'G' ? 482 : 378) / 720,
          (f === 'G' ? 325 : 327) / 510,
        ).matrixTransform(img.getScreenCTM())
        return Math.hypot(
          point.x - box.x - box.width / 2,
          point.y - box.y - box.height / 2,
        )
      }, floor),
    )
    .toBeLessThan(1)
}
test('Wyndham registers real plan images through camera movement and floor changes', async ({
  page,
}) => {
  await page.goto(route, { waitUntil: 'domcontentloaded' })
  const btn = name => page.getByRole('button', { name, exact: true })
  const scene = page.locator('[data-station-scene]')
  await expect(scene).toBeVisible()
  await page.locator('[data-station-controls] summary').click()
  await btn('Brochure overlay').click()
  await expect(scene.locator('image[data-floor-artwork]')).toHaveAttribute(
    'opacity',
    '0.65',
  )
  await page.getByLabel('Original plan opacity').press('ArrowRight')
  await expect(scene.locator('image[data-floor-artwork]')).toHaveAttribute(
    'opacity',
    '0.7',
  )
  await page.locator('[data-station-controls] summary').click()
  for (const floor of ['G', '27']) {
    if (floor === '27') await btn('27/F').click()
    await alignment(page, floor)
    await scene.hover()
    const before = await scene.getAttribute('viewBox')
    await page.mouse.wheel(0, -120)
    await expect(scene).not.toHaveAttribute('viewBox', before)
    for (const button of ['left', 'right']) {
      const key = button === 'left' ? 'data-camera-pan-x' : 'data-camera-bearing'
      const start = await scene.getAttribute(key)
      const tilt = await scene.getAttribute('data-camera-tilt')
      await page.mouse.move(380, 340)
      await page.mouse.down({ button })
      await page.mouse.move(446, 315, { steps: 8 })
      await page.mouse.up({ button })
      await expect(scene).not.toHaveAttribute(key, start)
      if (button === 'right')
        await expect(scene).not.toHaveAttribute('data-camera-tilt', tilt)
      await alignment(page, floor)
    }
  }
  await page.locator('[data-station-controls] summary').click()
  await btn('Brochure overlay').click()
  await page.locator('[data-station-controls] summary').click()
  await expect(scene.locator('image[data-floor-artwork]')).toHaveAttribute(
    'opacity',
    '0',
  )
  await btn('All').click()
  await expect(scene.locator('[data-station-level]')).toHaveCount(2)
  await expect(scene).toHaveAttribute('data-station-transition', 'settled')
  await btn('Open G/F').first().click()
  await expect(scene).toHaveAttribute('data-station-scene', 'plan')
  await expect(scene).toHaveAttribute('data-station-transition', 'settled')
  await scene.locator('[data-unit-target="social-hall"]').click()
  await expect(page).toHaveURL(/area=social-hall/)
  const directory = page.locator('[aria-label=Places]')
  await directory.getByText('Social Studio').click()
  await expect(page).toHaveURL(/area=social-studio/)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.locator('[data-selection-outline="social-studio"]')).toBeAttached()
  await btn('G/F').click()
  await page
    .locator('[aria-label="Building parts"]')
    .getByText('Social Gallery')
    .click()
  await expect(page).toHaveURL(/area=social-gallery/)
  await page.locator('[data-station-controls] summary').click()
  await btn('Site').click()
  await expect(scene).toHaveAttribute('data-camera-bearing', '0')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390)
})

test('pinch and twist keep the ground plan on the lift datum', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${route}?overlay=1`, { waitUntil: 'domcontentloaded' })
  const scene = page.locator('[data-station-scene]')
  await alignment(page, 'G')
  const cdp = await page.context().newCDPSession(page)
  const send = (type, touchPoints) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  const zoom = await scene.getAttribute('data-camera-zoom')
  const bearing = await scene.getAttribute('data-camera-bearing')
  await send('touchStart', [
    { x: 145, y: 425, id: 0 },
    { x: 245, y: 425, id: 1 },
  ])
  await send('touchMove', [
    { x: 105, y: 395, id: 0 },
    { x: 285, y: 455, id: 1 },
  ])
  await send('touchEnd', [])
  await expect(scene).not.toHaveAttribute('data-camera-bearing', bearing)
  await expect(scene).not.toHaveAttribute('data-camera-zoom', zoom)
  await alignment(page, 'G')
})

test('Surroundings returns a direct mobile visitor to Wyndham without following supplied targets', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${route}?view=stack&returnTo=https://example.org/`, {
    waitUntil: 'domcontentloaded',
  })
  await page.locator('[data-station-legend=levels] summary').first().click()
  await page.getByRole('button', { name: '27/F', exact: true }).click()
  await page.getByRole('button', { name: 'Surroundings' }).click()
  // Tracking normalizes coordinates to five decimals after the first outdoor render.
  await expect(page).toHaveURL(
    url => url.pathname === '/' && url.searchParams.get('mapTracking') === 'true',
    { timeout: 30000 },
  )
  const location = new URL(page.url())
  expect(Number(location.searchParams.get('lng'))).toBeCloseTo(114.15512617, 5)
  expect(Number(location.searchParams.get('lat'))).toBeCloseTo(22.280439, 5)
  await expect(page.locator('canvas.maplibregl-canvas').first()).toBeVisible({
    timeout: 15000,
  })
})
test('Surroundings restores the existing map across shallow floor changes', async ({
  page,
}) => {
  await page.goto(
    '/?mapTracking=true&lng=114.17&lat=22.31&zoom=15&pitch=12&bearing=14',
    { waitUntil: 'domcontentloaded' },
  )
  await page.locator('canvas.maplibregl-canvas').first().waitFor({ timeout: 15000 })
  await expect(page.getByTestId('map')).toHaveAttribute(
    'data-map-visual-ready',
    'true',
    { timeout: 15000 },
  )
  // Enter the unpublished route through SvelteKit's same-origin link handling.
  await page.evaluate(path => {
    const a = document.createElement('a')
    a.href = path
    a.textContent = 'Preview'
    document.body.append(a)
    a.click()
  }, route)
  await page.getByRole('button', { name: '27/F', exact: true }).click()
  await page.getByRole('button', { name: 'Surroundings' }).click()
  await expect(page).toHaveURL(
    url => url.pathname === '/' && url.searchParams.get('mapTracking') === 'true',
  )
  const result = new URL(page.url())
  for (const [key, value] of Object.entries({
    lng: 114.17,
    lat: 22.31,
    zoom: 15,
    pitch: 12,
    bearing: 14,
  })) {
    expect(Number(result.searchParams.get(key)), key).toBeCloseTo(value, 4)
  }
  await expect(page.locator('[data-station-surface]')).toHaveCount(0)
})
