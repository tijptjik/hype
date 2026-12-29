import { expect, test } from '@playwright/test'

async function checkOrder(page) {
  const panel = page.locator('[data-address-details]:visible').first()
  const sections = [
    panel.locator('[data-draft-location-name]').first(),
    panel.locator('[data-address-group="buildingNumberExpression"]').first(),
    panel.getByRole('heading', { name: /Mobility access/ }),
    panel.getByRole('heading', { name: /Brands/ }),
    panel.getByRole('heading', { name: /Communications/ }),
  ]
  let bottom = -Infinity
  for (const section of sections) {
    await expect(section).toBeVisible({ timeout: 15000 })
    const box = await section.boundingBox()
    expect(box.y).toBeGreaterThanOrEqual(bottom - 1)
    bottom = box.y + box.height
  }
}

test('linked establishment shows address and mobility before brands and communications', async ({
  page,
}) => {
  await page.route('**/__linked-fields.html', route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<html lang="en" data-theme="breadline-light"><head><meta name="viewport" content="width=device-width,initial-scale=1"><script>globalThis.__sveltekit_dev={env:{}}</script></head><body class="bits-theme"><div id="app"></div><script type="module" src="/src/tests/fixtures/linkedFieldsCheck.ts"></script></body></html>',
    }),
  )
  await page.goto('/__linked-fields.html')
  const move = page.getByRole('button', { name: 'Move or restore marker' })
  const marker = page.locator('[data-position-part=geometry]')
  await expect(move).toBeVisible()
  await expect(page.locator('[data-linked-field]')).toHaveCount(0)
  await expect(marker).toHaveCount(0)
  await move.click()
  await expect(marker.locator('[data-save-as]')).toBeVisible()
  await expect(marker.locator('[data-destination]')).toBeVisible()
  await move.click()
  await expect(marker).toHaveCount(0)
  const saved = page.getByRole('button', { name: 'Toggle saved position' })
  await saved.click()
  await expect(marker.locator('[data-destination]')).toHaveCount(0)
  await marker
    .getByRole('button', { name: 'Reset to shared value', exact: true })
    .click()
  await expect(marker.locator('[data-save-as]')).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Reset to shared values', exact: true }),
  ).toBeVisible()
  await marker.getByRole('button', { name: 'Undo reset' }).click()
  await expect(marker.locator('[data-destination]')).toHaveCount(0)
  await saved.click()
  const websites = page.getByRole('button', { name: 'Websites', exact: true })
  await websites.click()
  await expect(websites).toHaveCount(0)
  await page.getByRole('textbox', { name: 'Websites 1' }).fill('https://example.com')
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 })
    await checkOrder(page)
    const display = page.getByRole('button', { name: 'Sample establishment' })
    const below = page.locator('[data-position-part=location]')
    await display.scrollIntoViewIfNeeded()
    const rect = await display.boundingBox()
    const top = (await below.boundingBox()).y
    await display.press('Enter')
    const input = page.locator('[data-draft-location-name] input:visible').first()
    await expect(input).toBeFocused()
    expect(await input.boundingBox()).toEqual(rect)
    expect((await below.boundingBox()).y).toBe(top)
    expect(
      await input.evaluate(
        el =>
          el.getBoundingClientRect().right <= innerWidth &&
          parseFloat(getComputedStyle(el).outlineOffset) <= -2,
      ),
    ).toBeTruthy()
    await input.blur()
    await expect(display).toBeVisible()
    expect((await below.boundingBox()).y).toBe(top)
  }
  await expect(
    page
      .locator('[data-draft-location-name]')
      .getByRole('heading', { name: 'Establishment', exact: true }),
  ).toHaveCount(0)
  await expect(
    page
      .locator('[data-draft-location-name]')
      .getByRole('heading', { name: 'Name', exact: true }),
  ).toBeVisible()
  const toolbar = page.locator('[data-linked-fields-toolbar]')
  await toolbar.getByRole('button', { name: 'Sections' }).click()
  const shared = toolbar.getByRole('button', { name: 'Shared', exact: true })
  const overrides = toolbar.getByRole('button', { name: 'Feature overrides' })
  await expect(shared).toHaveAttribute('aria-pressed', 'true')
  await expect(overrides).toHaveAttribute('aria-pressed', 'true')
  await shared.click()
  await overrides.click()
  await expect(shared).toHaveAttribute('aria-pressed', 'false')
  await expect(overrides).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('[data-position-part]')).toHaveCount(0)
  await overrides.click()
  await shared.click()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 })
    const multi = page.getByRole('button', { name: /Multilingual/ }).first()
    if (
      (await multi.isVisible()) &&
      (await multi.getAttribute('aria-expanded')) === 'false'
    )
      await multi.click()
    await expect
      .poll(async () =>
        toolbar.evaluate(
          el =>
            new Set(
              [...el.querySelectorAll('button')].map(b =>
                Math.round(b.getBoundingClientRect().top + b.offsetHeight / 2),
              ),
            ).size,
        ),
      )
      .toBe(1)
    expect(await shared.evaluate(b => getComputedStyle(b).backgroundColor)).toMatch(
      /rgb\(0, 0, 0\)|oklch\(0 |#000/,
    )
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBeTruthy()
  }
  const modes = async () => JSON.parse(await page.locator('[data-modes]').textContent())
  const before = await modes()
  const contacts = page.locator('[data-linked-field=phoneNumber]')
  await expect(contacts).toHaveAttribute('data-linked-mode', 'community')
  for (const filter of [shared, shared, overrides, overrides]) {
    await filter.click()
    if ((await shared.getAttribute('aria-pressed')) === 'true')
      await expect(contacts).toBeVisible()
    else await expect(contacts).toBeHidden()
    expect(await modes()).toEqual(before)
  }
  const nameSection = page.locator('[data-draft-location-name]')
  await expect(nameSection.locator('[data-save-as]')).toHaveCount(0)
  await nameSection.getByRole('button', { name: 'Sample establishment' }).click()
  const nameInput = nameSection.getByRole('textbox', { name: 'Name', exact: true })
  await nameInput.fill('Changed')
  await expect(nameSection.locator('[data-save-as]')).toBeVisible()
  await nameInput.fill('Sample establishment')
  await expect(nameSection.locator('[data-destination]')).toHaveCount(0)
  await nameInput.fill('Another venue')
  await page.locator('[data-linked-field=names] [data-destination=internal]').click()
  expect(await modes()).toEqual({ ...before, names: 'internal' })
  await overrides.click()
  await expect(page.locator('[data-draft-location-name]')).toBeHidden()
  await expect(
    page.locator('[data-address-group=buildingNumberExpression]'),
  ).toBeVisible()
  await overrides.click()
  await contacts.locator('[data-destination=internal]').click()
  expect(await modes()).toEqual({ ...before, names: 'internal', websites: 'internal' })
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy()
  const phone = page.getByRole('button', { name: 'Phone', exact: true })
  await expect(
    page.getByText('Brands and Communications', { exact: true }),
  ).toBeVisible()
  await phone.click()
  const number = page.locator('[data-contact=phoneNumber] input[type=tel]').first()
  await number.fill('+85223456789')
  await number.blur()
  const summary = page
    .locator('[data-contact=phoneNumber]')
    .getByRole('button', { name: /852/ })
  await expect(summary).toContainText('🇭🇰')
  await page.setViewportSize({ width: 390, height: 1000 })
  for (const field of ['phoneNumber', 'websites']) {
    const group = page.locator('[data-contact=' + field + ']')
    await expect(group.locator('h4 button')).toHaveText('New')
    const x = await group.locator('button[aria-label^="Remove"]').boundingBox()
    const item = await group
      .locator('button.tabular-nums,span[title]')
      .first()
      .boundingBox()
    expect(Math.abs(x.y + x.height / 2 - item.y - item.height / 2)).toBeLessThan(2)
    expect(x.x + x.width).toBeLessThanOrEqual(390)
  }
  await summary.press('Enter')
  await expect(number).toBeFocused()
  await expect(number).toHaveValue('+85223456789')
  await expect(phone).toHaveCount(0)
  await page.getByRole('button', { name: 'Remove phone number 1' }).click()
  await expect(phone).toBeVisible()
  const social = page.getByRole('button', { name: 'Socials', exact: true })
  await social.click()
  const link = page.getByRole('textbox', { name: 'Socials 1' })
  await link.fill('https://www.facebook.com/example')
  await expect(page.locator('[title="facebook.com"] svg')).toBeVisible()
  await expect(page.locator('[data-contact=socials] input')).toHaveCount(1)
  await expect(page.locator('[data-profile-values]')).toContainText(
    '"facebook.com":"https://www.facebook.com/example"',
  )
  await link.blur()
  await expect(
    page.getByRole('link', { name: 'Open link · Facebook' }),
  ).toHaveAttribute('href', 'https://www.facebook.com/example')
  await page.getByRole('button', { name: 'Facebook', exact: true }).press('Enter')
  await expect(link).toBeFocused()
  let icons = 0
  await page.route('https://www.google.com/s2/favicons**', route => {
    icons++
    return route.abort()
  })
  await link.fill('https://other.example.org/profile')
  expect(icons).toBe(0)
  await link.blur()
  await expect.poll(() => icons).toBe(1)
  await expect(page.locator('[title="other.example.org"] svg')).toBeVisible()
  await page
    .locator('[data-contact=socials]')
    .getByRole('button', { name: 'Remove contact' })
    .click()
  await expect(social).toBeVisible()
  const website = page.getByRole('textbox', { name: 'Websites 1' })
  await page.getByRole('button', { name: 'example.com', exact: true }).press('Enter')
  await expect(website).toHaveValue('https://example.com')
  await page.getByRole('button', { name: 'Reset brands' }).click()
  await expect(
    page.getByRole('button', { name: 'example.com', exact: true }),
  ).toBeVisible()
  await expect(page.locator('[data-brand-edit]')).toContainText('"inherit"')
  await page.getByRole('button', { name: 'Toggle manual' }).click()
  await expect(
    page.locator('[data-linked-field=names] [data-destination=community]'),
  ).toBeDisabled()
})
