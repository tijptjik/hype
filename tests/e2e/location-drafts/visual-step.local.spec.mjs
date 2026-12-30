import { test, expect } from '@playwright/test'
test('feature visual step continuity', async ({ page }) => {
  test.setTimeout(260000)
  await page.setViewportSize({ width: 1680, height: 1020 })
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  let failCover = false
  await page.route('**/api/images/revisions/**', async route => {
    // Simulate slow, differently proportioned covers without replacing the live map tiles.
    const second = route.request().url().includes('elnBook00010')
    await new Promise(resolve => setTimeout(resolve, second ? 2400 : 1200))
    if (failCover && second) return route.abort()
    return route.fulfill({
      contentType: 'image/svg+xml',
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="${second ? 400 : 300}" height="510"><rect width="100%" height="100%" fill="${second ? 'green' : 'blue'}"/></svg>`,
    })
  })
  await page.goto(
    '/admin/features/elnBook00011?mapPrisms=1&prismProject=vGBvWfSZNELM',
    { waitUntil: 'domcontentloaded' },
  )
  const visual = page.locator('.bits-feature-visual').first()
  await expect(visual.locator('canvas').first()).toBeVisible({ timeout: 35000 })
  await expect(visual.getByRole('button', { name: 'Next', exact: true })).toBeEnabled({
    timeout: 30000,
  })
  await page.waitForTimeout(1500)
  const bar = visual.getByRole('separator', { name: 'Resize map and image section' })
  await expect(visual).toHaveClass(/image-loaded/, { timeout: 30000 })
  await page.waitForTimeout(1200)

  await page.evaluate(() => {
    const q = s => document.querySelector('.bits-feature-visual ' + s)
    const c = q('canvas'),
      a = q('.bits-feature-visual__image a')
    window.framesSeen = []
    window.readFrame = () => {
      const i = q('.bits-feature-visual__image')
      const f = [
        location.pathname.split('/').pop(),
        c === q('canvas'),
        a === q('.bits-feature-visual__image a'),
        i?.clientWidth,
        i?.clientHeight,
        i?.querySelectorAll('img').length,
        q('[role=separator]')?.getBoundingClientRect().y,
        [...i.querySelectorAll('img')].some(
          img => img.complete && img.naturalWidth > 0,
        ),
      ]
      if (JSON.stringify(f) !== JSON.stringify(window.framesSeen.at(-1)))
        window.framesSeen.push(f)
    }
    function sample() {
      window.readFrame()
      requestAnimationFrame(sample)
    }
    sample()
  })
  const step = async name => {
    const old = page.url()
    await visual.getByRole('button', { name, exact: true }).click({ timeout: 30000 })
    await expect.poll(() => page.url(), { timeout: 20000 }).not.toBe(old)
  }
  async function checkFrames() {
    const frames = await page.evaluate(() => window.framesSeen)
    console.log('navigation', frames)
    expect(frames.length).toBeGreaterThan(1)
    expect(
      frames.every(
        f =>
          f[1] &&
          f[2] &&
          f[3] < 500 &&
          f[4] === frames[0][4] &&
          f[6] === frames[0][6] &&
          f[7],
      ),
    ).toBe(true)
  }
  const cover = visual.locator('.bits-feature-visual__image a')
  const marker = visual.locator('.maplibregl-marker').first()
  const centered = async () => {
    await expect
      .poll(
        () =>
          marker.evaluate(m => {
            const p = m.closest('.bits-feature-visual__map').getBoundingClientRect(),
              r = m.getBoundingClientRect()
            return Math.max(
              Math.abs(r.x + r.width / 2 - p.x - p.width / 2),
              Math.abs(r.bottom - p.y - p.height / 2),
            )
          }),
        { timeout: 20000 },
      )
      .toBeLessThan(10)
  }
  for (const name of ['Next', 'Previous']) {
    await step(name)
    await expect(cover).toHaveAttribute(
      'href',
      name === 'Next' ? /elnBook00010/ : /elnBook00011/,
      { timeout: 30000 },
    )
    await page.waitForTimeout(2100)
    await centered()
    await checkFrames()
  }
  const box = await bar.boundingBox()
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height / 2)
  await page.mouse.down()
  for (const delta of [195, 60]) {
    await page.mouse.move(box.x + box.width * 0.7, box.y + delta, { steps: 4 })
    await page.waitForTimeout(600)
    const dims = await visual.evaluate(v => {
      const main = v.closest('main'),
        canvas = v.querySelector('canvas'),
        pane = v.querySelector('.bits-feature-visual__map')
      return [
        main.clientWidth,
        main.clientHeight,
        canvas.clientWidth,
        canvas.clientHeight,
        pane.clientWidth,
        pane.clientHeight,
      ]
    })
    console.log('drag', dims)
    expect(dims.slice(2, 4)).toEqual(dims.slice(0, 2))
    expect(Math.abs(dims[5] - box.y + 76 - delta)).toBeLessThan(14)
    await page.screenshot({ path: test.info().outputPath('drag' + delta + '.png') })
  }
  await page.mouse.up()
  await expect(visual).toHaveClass(/image-loaded/)

  await page.waitForTimeout(1000)
  await page.evaluate(() => {
    window.framesSeen = []
    window.readFrame()
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await step('Next')
  await expect(page).toHaveURL(/elnBook00010/)
  await page.evaluate(() => window.readFrame())
  await visual.getByRole('button', { name: 'Previous', exact: true }).press('Enter')
  await expect(page).toHaveURL(/elnBook00011/, { timeout: 20000 })
  await page.waitForTimeout(5400)
  await expect(cover).toHaveAttribute('href', /elnBook00011/)
  await checkFrames()
  await centered()
  failCover = true
  await step('Next')
  await expect(cover).toHaveAttribute('href', /elnBook00010/, { timeout: 30000 })
  await expect(cover.locator('img')).toHaveCount(0, { timeout: 20000 })
  await page.waitForTimeout(1500)
  const frames = await page.evaluate(() => window.framesSeen)
  expect(frames.every(f => f[1] && f[2] && f[3] < 500 && f[6] === frames[0][6])).toBe(
    true,
  )
  await centered()
})
