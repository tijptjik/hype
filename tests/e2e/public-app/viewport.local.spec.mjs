import { expect, test } from '@playwright/test'
test('filtered map markers stay inside visible desktop and mobile bounds', async ({
  page,
}) => {
  test.setTimeout(150000)
  await page.setViewportSize({ width: 1500, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/?prismLayer=zJJawV9ay56p&prismLayer=0bf1RYWdpaAt', {
    waitUntil: 'domcontentloaded',
  })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-user',
  )
  await expect
    .poll(() => new URL(page.url()).searchParams.has('prismLayer'), { timeout: 60000 })
    .toBe(false)
  const toggle = async name =>
    page.getByRole('button', { name, exact: true }).first().click({ timeout: 12000 })
  await toggle('Filters')
  const panel = page.locator('#right-panel')
  await panel
    .getByRole('button', { name: /District Central and Western/ })
    .click({ timeout: 15000 })
  const points = () =>
    page.locator('#map .maplibregl-marker[data-feature-id]').evaluateAll(nodes =>
      nodes
        .filter(n => n.getBoundingClientRect().width > 0)
        .map(n => {
          const b = n.getBoundingClientRect()
          // Check clipping against the rendered edges, centering against geographic anchors.
          const offset = ((Number.parseFloat(n.style.translate) || 0) * b.width) / 100
          return [
            n.dataset.featureId,
            Math.round(b.left),
            Math.round(b.top),
            Math.round(b.right),
            Math.round(b.bottom),
            b.left + b.width / 2 - offset,
          ]
        }),
    )

  // Wait for the complete cross-layer result and the final projected marker rectangles.
  async function check(name, left, right) {
    await expect
      .poll(
        async () => {
          const bounds = await points()
          const { width, height } = page.viewportSize()
          if (bounds.length !== 14) return 'count ' + bounds.length
          const x0 = Math.min(...bounds.map(b => b[1]))
          const x1 = Math.max(...bounds.map(b => b[3]))
          const y0 = Math.min(...bounds.map(b => b[2]))
          const y1 = Math.max(...bounds.map(b => b[4]))
          if (
            x0 < left ||
            x1 > width - right ||
            y0 < 60 ||
            y1 > height - 55 ||
            Math.abs(
              Math.min(...bounds.map(b => b[5])) +
                Math.max(...bounds.map(b => b[5])) -
                (width + left - right),
            ) > 8
          )
            return [x0, y0, x1, y1]
          return 'inside'
        },
        { timeout: 15000, message: name },
      )
      .toBe('inside')
    await page.screenshot({
      path: process.env.DEV_RUNNER_ARTIFACTS + '/' + name + '.png',
    })
  }
  await check('right', 0, 380)
  await toggle('Maps')
  await check('both', 380, 380)
  await page.setViewportSize({ width: 1330, height: 760 })
  await check('resized', 380, 380)
  await toggle('Filters')
  await check('left', 380, 0)
  await toggle('Maps')
  await check('none', 0, 0)
  await page.setViewportSize({ width: 390, height: 844 })
  await check('mobile', 0, 0)
  await page.setViewportSize({ width: 1440, height: 900 })
  await check('desktop', 0, 0)
  // A real user pan must release the last fit even after another resize.
  await page.mouse.move(720, 260)
  await page.mouse.down()
  await page.mouse.move(630, 260, { steps: 10 })
  await page.mouse.up()
  const middle = async () => {
    const rows = await points()
    return (Math.max(...rows.map(b => b[3])) + Math.min(...rows.map(b => b[1]))) / 2
  }
  await expect.poll(middle).toBeLessThan(670)
  await page.setViewportSize({ width: 1410, height: 850 })
  await expect(page.locator('#map')).toHaveCSS('width', '1410px')
  await expect.poll(middle).toBeLessThan(665)
})

test('fits a single result in the free area without another panel pan', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/?prismLayer=zJJawV9ay56p&prismLayer=0bf1RYWdpaAt', {
    waitUntil: 'domcontentloaded',
  })
  await expect
    .poll(() => new URL(page.url()).searchParams.has('prismLayer'), { timeout: 60000 })
    .toBe(false)
  await page.getByRole('button', { name: 'Maps', exact: true }).first().click()
  await page.getByRole('button', { name: 'Filters', exact: true }).first().click()
  await page
    .locator('#right-panel')
    .getByRole('button', { name: /Macrohood Sai Wan 1/ })
    .click({ timeout: 15000 })
  const marker = page.locator('#map .maplibregl-marker[data-feature-id]')
  await expect(marker).toHaveCount(1)
  await expect
    .poll(async () => {
      const rect = await marker.first().boundingBox()
      return rect
        ? Math.hypot(rect.x + rect.width / 2 - 720, rect.y + rect.height / 2 - 450)
        : Infinity
    })
    .toBeLessThan(3)
  await page.screenshot({ path: process.env.DEV_RUNNER_ARTIFACTS + '/single.png' })
})

test('category filters fit visible markers beside both open panels', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1640, height: 1050 })
  await page.goto('/?prismLayer=zJJawV9ay56p&prismLayer=0bf1RYWdpaAt', {
    waitUntil: 'domcontentloaded',
  })
  await expect
    .poll(() => new URL(page.url()).searchParams.has('prismLayer'), { timeout: 60000 })
    .toBe(false)
  await page.getByRole('button', { name: 'Maps', exact: true }).first().click()
  await page.getByRole('button', { name: 'Filters', exact: true }).first().click()
  const panel = page.locator('#right-panel')
  await panel.getByText('Country', { exact: true }).first().click({ timeout: 15000 })
  await panel.getByText('Belgium', { exact: true }).first().click({ timeout: 10000 })
  await expect
    .poll(
      () =>
        page.locator('#map .maplibregl-marker[data-feature-id]').evaluateAll(nodes => {
          const rects = nodes.map(node => node.getBoundingClientRect())
          return (
            rects.length === 1 &&
            rects.every(
              rect =>
                rect.left >= 380 &&
                rect.right <= 1260 &&
                rect.top >= 60 &&
                rect.bottom <= 990,
            ) &&
            Math.abs(
              Math.max(...rects.map(r => r.right)) +
                Math.min(...rects.map(r => r.left)) -
                1640,
            ) < 8
          )
        }),
      { timeout: 12000 },
    )
    .toBe(true)
  await page.screenshot({ path: process.env.DEV_RUNNER_ARTIFACTS + '/category.png' })

  // Clear the category and remove an edition while a fit owns the camera.
  await panel
    .getByRole('button', { name: /^Clear 1 categor/i })
    .click({ timeout: 8000 })
  const pins = page.locator('#map .maplibregl-marker[data-feature-id]')
  await expect(pins).toHaveCount(22)
  await page
    .getByRole('button', { name: /^(Deactivate|Unpin) 2027/ })
    .first()
    .click({ timeout: 8000 })
  await expect
    .poll(
      () =>
        pins.evaluateAll(nodes => {
          const rects = nodes.map(node => node.getBoundingClientRect())
          return (
            nodes.length > 1 &&
            nodes.every(node => node.dataset.featureId.startsWith('eln2025')) &&
            rects.every(rect => rect.left >= 380 && rect.right <= 1260) &&
            Math.abs(
              Math.max(...rects.map(r => r.right)) +
                Math.min(...rects.map(r => r.left)) -
                1640,
            ) < 8
          )
        }),
      { timeout: 15000 },
    )
    .toBe(true)
})
