import { expect, test } from '@playwright/test'
test.use({ hasTouch: true })
for (const rearTap of [false, true])
  test(`stack flick and direct ${rearTap ? 'rear' : 'front'} tap`, async ({ page }) => {
    test.setTimeout(150000)
    await page.setViewportSize({ width: 1500, height: 900 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/?prismLayer=zJJawV9ay56p&prismLayer=0bf1RYWdpaAt', {
      waitUntil: 'domcontentloaded',
    })
    expect(
      (await (await page.request.get('/api/auth/get-session')).json()).user.id,
    ).toBe('hype-local-agent-user')
    await expect
      .poll(() => new URL(page.url()).searchParams.has('prismLayer'), {
        timeout: 60000,
      })
      .toBe(false)
    const toggle = async name =>
      page.getByRole('button', { name, exact: true }).first().click({ timeout: 12000 })
    await toggle('Filters')
    const panel = page.locator('#right-panel')
    await panel
      .getByRole('button', { name: /District Central and Western/ })
      .click({ timeout: 15000 })
    await toggle('Filters')
    const marker = id =>
      page.locator(`#map .maplibregl-marker[data-feature-id="${id}"]`)
    const first = marker('eln2025Book004')
    const second = marker('eln2025Book008')
    await expect(first).toBeVisible()
    const single = marker('eln2025Book001')
    await expect(single).toBeVisible()
    expect(await single.evaluate(n => n.style.translate)).toBe('')
    const artifact = name =>
      // biome-ignore lint/suspicious/noUndeclaredEnvVars: managed Chrome evidence directory.
      page.screenshot({ path: `${process.env.DEV_RUNNER_ARTIFACTS}/stack-${name}.png` })
    // biome-ignore lint/suspicious/noUndeclaredEnvVars: optional isolated project fixture override.
    const spacing = Number(process.env.HYPE_TEST_MARKER_SPACING ?? 16)
    await expect
      .poll(async () => {
        const a = await first.boundingBox(),
          b = await second.boundingBox()
        if (!a || !b) return 0
        return Math.round((100 * (b.x - a.x)) / a.width)
      })
      .toBe(2 * spacing)

    const group = page.getByRole('dialog', { name: 'Choose a feature' })
    // Wait for the district fit to settle before measuring pointer hit targets.
    await expect
      .poll(async () => (await first.boundingBox())?.x ?? 0)
      .toBeGreaterThan(750)
    await artifact('desktop')
    await first.focus()
    await expect(first).toBeFocused()
    await first.press('Enter')
    await expect(group).toBeVisible({ timeout: 3500 })
    await expect(group.getByRole('button')).toHaveCount(3)
    await expect(group).toContainText('Perfection')
    await artifact('picker')
    await page.keyboard.press('Escape')
    await expect(group).toBeHidden()
    await expect(first).toBeFocused()
    // Separate nearby venues so only the two co-located books overlap here.
    await page.mouse.move(750, 450)
    await page.mouse.wheel(0, -450)
    await page.waitForTimeout(1200)
    const b = await second.boundingBox()
    const x = Math.round(b.x + b.width / 2)
    const y = Math.round(b.y + b.height / 2)
    const hit = () =>
      page.evaluate(
        ([x, y]) =>
          document
            .elementsFromPoint(x, y)
            .filter(n => n.matches('.marker-inner'))
            .map(n => n.parentElement.dataset.featureId),
        [x, y],
      )
    const before = await hit()
    expect(before).toEqual(['eln2025Book008', 'eln2025Book004'])
    const session = await page.context().newCDPSession(page)
    let timestamp = Date.now() / 1000
    for (const dx of [0, 18, 40, null]) {
      await session.send('Input.dispatchTouchEvent', {
        type: dx === null ? 'touchEnd' : dx ? 'touchMove' : 'touchStart',
        timestamp,
        touchPoints: dx === null ? [] : [{ x: x + dx, y }],
      })
      timestamp += 0.025
    }
    await page.waitForTimeout(500)
    expect(await hit()).toEqual([...before.slice(1), before[0]])
    await expect(group).toBeHidden()
    await expect(page.locator('#feature-card-portal')).toBeHidden()
    if (rearTap) {
      // Hit the exposed rim of the book just flicked behind its neighbour.
      const rear = await second.boundingBox()
      await page.touchscreen.tap(rear.x + rear.width - 6, rear.y + rear.height / 2)
    } else {
      await page.touchscreen.tap(x, y)
    }
    await expect(page).toHaveURL(new RegExp('features/' + before[rearTap ? 0 : 1]))
    await expect(group).toBeHidden()
    await expect(page.locator('#feature-card-portal')).toBeVisible()
    await artifact('selected')
  })
