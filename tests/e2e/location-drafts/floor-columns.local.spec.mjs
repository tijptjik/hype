import { test, expect } from '@playwright/test'
for (const kind of ['feature', 'location'])
  test('aligns ' + kind + ' floors and remove buttons', async ({ page }) => {
    test.setTimeout(140000)
    page.setDefaultTimeout(30000)
    await page.setViewportSize({ width: 2100, height: 1100 })
    await page.goto('/admin', { waitUntil: 'domcontentloaded' })
    await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
    expect(
      (await (await page.request.get('/api/auth/get-session')).json()).user.id,
    ).toBe('hype-local-agent-admin')
    if (kind === 'location') {
      await page.goto('/admin/locations/fH_D5BSkcrYj', {
        waitUntil: 'domcontentloaded',
      })
      const units = page.locator(
        '[data-address-parts]:visible [data-address-block=unitPortion]',
      )
      await expect(units.getByRole('heading', { name: 'Unit details' })).toBeVisible({
        timeout: 45000,
      })
      const level = units.locator('[data-address-part=floorExpression]')
      await expect(level.locator('dt')).toHaveText('Level')
      await expect(level.locator('dd').first()).toContainText('G/F & 27/F')
      await expect(page.locator('[data-venue-levels]:visible')).toHaveCount(1)
      await expect(
        page.locator('[data-venue-areas]:visible').getByRole('article'),
      ).toHaveCount(3)
    }
    await page.goto(
      kind === 'feature'
        ? '/admin/features/elnBook00011#location'
        : '/admin/locations/fH_D5BSkcrYj?edit=true',
      { waitUntil: 'domcontentloaded' },
    )
    if (kind === 'feature')
      await page.getByRole('button', { name: 'Edit', exact: true }).click()
    const details = page
      .locator(
        kind === 'feature'
          ? '[data-address-details]:visible'
          : '[data-inherited-address]:visible',
      )
      .first()
    await expect(details).toBeVisible({ timeout: 45000 })
    const stack = details.locator('[data-venue-levels]:visible')
    const add = page.getByRole('button', { name: 'Add floor', exact: true })
    if (kind === 'feature') await expect(add).toBeVisible({ timeout: 30000 })
    if (kind === 'feature') {
      await add.click()
      const input = stack.locator('input').last()
      await input.fill('GF, 27')
      await input.blur()
    }
    await expect(stack).toContainText('Ground floor')
    const references = stack.locator('input')
    await expect(references.nth(1)).toHaveValue('27')
    const display = details.locator('[data-address-display-text]:visible').first()
    const generated = () =>
      display.evaluate(
        node => node.querySelector('textarea')?.value ?? node.textContent,
      )
    await expect.poll(generated).toContain('G/F & 27/F')
    const reset = stack.getByRole('button', { name: 'Reset levels' })
    await expect(reset).toHaveCount(0)
    await expect(add).toHaveCount(0)
    await stack.getByRole('button', { name: '+ New', exact: true }).click()
    const entry = references.last()
    await entry.fill('1-4')
    await entry.blur()
    await expect(references).toHaveCount(6)
    await expect.poll(generated).toContain('G/F, 1-4/F & 27/F')
    for (let i = 1; i <= 4; i++) await expect(references.nth(i)).toHaveValue(String(i))
    if (kind === 'location') {
      await expect(reset).toHaveAttribute('data-tooltip', 'Reset levels')
      await expect(reset.locator('svg')).toHaveCount(1)
      await expect(reset).toHaveText('')
      const label = await stack
        .locator('legend')
        .getByText('Level', { exact: true })
        .boundingBox()
      const icon = await reset.boundingBox()
      expect(icon.x - label.x - label.width).toBeCloseTo(8, 0)
      expect(
        Math.abs(icon.y + icon.height / 2 - label.y - label.height / 2),
      ).toBeLessThan(2)
      await reset.click()
      await expect(reset).toHaveCount(0)
      await expect(references).toHaveCount(2)
      await expect(references.nth(1)).toHaveValue('27')
      await expect.poll(generated).toContain('G/F & 27/F')
    }
    const types = stack.getByRole('combobox')
    const remove = stack.getByRole('button', { name: /Remove venue level/ })
    for (const width of [1800, 1440, 1200]) {
      await page.setViewportSize({ width, height: 1000 })
      await references.nth(1).fill(width === 1800 ? '1' : '1, 28, 29, 30, 31')
      await expect(async () => {
        const boxes = []
        for (const items of [types, references, remove]) {
          const [a, b] = await Promise.all([
            items.first().boundingBox(),
            items.nth(1).boundingBox(),
          ])
          expect(a.width).toBeGreaterThan(0)
          expect(a.width).toBeCloseTo(b.width, 0)
          expect(a.x).toBeCloseTo(b.x, 0)
          boxes.push(a)
        }
        expect(boxes[0].x + boxes[0].width).toBeLessThan(boxes[1].x)
        expect(boxes[1].x + boxes[1].width).toBeLessThan(boxes[2].x)
        expect(
          Math.abs(boxes[0].y + boxes[0].height / 2 - boxes[2].y - boxes[2].height / 2),
        ).toBeLessThan(3)
        console.log(
          kind,
          width,
          boxes.map(b => [b.x, b.width]),
        )
      }).toPass({ timeout: 4000 })
    }
  })
