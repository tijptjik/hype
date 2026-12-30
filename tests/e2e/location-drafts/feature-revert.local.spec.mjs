import { checkLogoPaste } from '../catalogue-artwork/paste.mjs'
import { test, expect } from '@playwright/test'
test('linked feature reverts individual fields and shows read-only communications', async ({
  page,
}) => {
  test.setTimeout(85000)
  await page.setViewportSize({ width: 1680, height: 1020 })
  expect(
    (await page.goto('/admin', { waitUntil: 'domcontentloaded' })).ok(),
  ).toBeTruthy()
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/features/elnBook00011#location', {
    waitUntil: 'domcontentloaded',
  })
  const widget = page.locator('[data-location-widget]:visible').first()
  await expect(widget.locator('a').first()).toBeVisible({ timeout: 30000 })
  const street = page.locator('[data-address-part=streetName]:visible').first()
  await expect(street).toContainText('Chancery Lane')
  await expect(street.locator('[data-address-override]')).toHaveCount(0)
  await verifyContacts(page)
  const contacts = page.getByRole('region', { name: 'Communications' })
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(contacts.locator('a[target=_blank] svg')).toHaveCount(2)
  await expect(
    page
      .locator('[data-association-status] [data-tooltip]')
      .filter({ has: page.getByText('Synced', { exact: true }) })
      .first(),
  ).toHaveAttribute('data-tooltip', /receive updates.*future update policy/)
  for (const action of [
    widget.locator('[data-location-unlink]'),
    widget.getByRole('button', { name: 'Change linked location' }),
  ]) {
    await expect(action).toBeVisible()
    await action.evaluate(e => e.classList.add('dark'))
    await expect(action).toHaveCSS('color', 'rgb(255, 255, 255)')
    await action.evaluate(e => e.classList.remove('dark'))
  }
  const policy = page
    .getByRole('button', { name: 'Future update policy', exact: true })
    .first()
  await expect(policy).toBeVisible()
  await policy.evaluate(e => e.classList.add('dark'))
  await expect(policy.locator('svg').first()).toHaveCSS('color', 'rgb(255, 255, 255)')
  await expect(
    policy.locator('span').filter({ hasText: 'Future update policy' }).last(),
  ).toHaveCSS('color', 'rgb(255, 255, 255)')
  await policy.evaluate(e => e.classList.remove('dark'))
  const display = page
    .locator(
      '[data-address-toolbar-display]:visible [aria-label^="Display location using:"]:visible',
    )
    .first()
  const icon = await display.locator('svg').first().boundingBox()
  const store = await widget.locator('svg:visible').first().boundingBox()
  expect(icon.width).toBe(store.width)
  expect(icon.height).toBe(store.height)
  expect((await display.boundingBox()).width).toBeGreaterThan(icon.width)
  await policy.focus()
  await policy.press('Enter')
  await expect(page.locator('[data-sync-policy-content]:visible')).toBeVisible()
  await page.keyboard.press('Escape')
  const save = page.getByRole('button', { name: 'Save', exact: true })
  await expect(save).toBeDisabled()

  const groupReset = page.locator('[data-name-reset]:visible')
  const english = page.locator('[data-name-locale=en]:visible').first()
  const rowReset = english.locator('[aria-pressed]')
  const pending = english.getByRole('status')
  await groupReset.click()
  await expect(save).toBeEnabled()
  await expect(pending).toHaveText('Inherit on save')
  await expect(page.locator('[data-linked-field=names]')).toHaveCount(0)
  await expect(rowReset).toHaveAccessibleName('Undo reset · en')
  await rowReset.click()
  await expect(save).toBeDisabled()
  await english.locator('button').first().click()
  await english.locator('input').fill('Draft for reset')
  await english.hover()
  await rowReset.click()
  await expect(english).not.toContainText('Draft for reset')
  await expect(english).toContainText('10 Chancery Lane')
  await expect(page.locator('[data-linked-field=names]')).toHaveCount(0)
  await groupReset.click()
  await expect(english).toContainText('Draft for reset')
  await expect(save).toBeEnabled()
  await english.locator('button').first().click()
  await english.locator('input').fill('10 Chancery Lane Gallery')
  await english.locator('input').blur()
  await expect(save).toBeDisabled()
  const streetAction = page
    .locator('[data-address-editor=streetName]:visible [data-value-action]')
    .first()
  await expect(streetAction).toHaveAttribute('data-value-action', 'clear')
  const name = page.locator('[data-name-locale=en] input:visible').first()
  await page.locator('[data-name-locale=en] button:visible').first().click()
  const savedName = await name.inputValue()
  await name.press('End')
  await name.press('Space')
  await expect(page.locator('[data-linked-field=names] [data-save-as]')).toBeVisible()
  await name.press('Backspace')
  await expect(save).toBeDisabled()
  const number = page.getByPlaceholder('25', { exact: true }).first()
  await number.fill('12')
  await expect(save).toBeEnabled()
  await page.locator('[data-name-locale=en] button:visible').first().click()
  await name.fill('Gallery')
  await name.fill(savedName)
  await expect(page.locator('[data-linked-field=names]')).toHaveCount(0)
  await expect(save).toBeEnabled()
  await number.fill('10')
  await expect(save).toBeDisabled()
  await expect(page.locator('[data-save-as]:visible')).toHaveCount(0)
  const open = page.getByRole('button', { name: 'Show address parts' })
  if (await open.count()) await open.first().click()
  await expect(page.locator('[data-address-additions]:visible').first()).toBeVisible()
  const addPart = label =>
    page
      .getByRole('button', { name: label, exact: true })
      .first()
      .click({ timeout: 5000 })
  await addPart('Access hints')
  const entrance = page.locator('[data-address-group=accessHint]:visible').first()
  await expect(entrance.getByText('Accessibility', { exact: true })).toHaveCount(0)
  await expect(
    entrance.getByRole('heading', { name: 'Finding the entrance' }),
  ).toBeVisible()
  await expect(
    entrance.getByRole('group', { name: 'Access hints', exact: true }).first(),
  ).toBeVisible()
  await addPart('Mobility access')
  const hints = page
    .locator('[data-address-group=accessHint] [data-inline-locale-row]:visible')
    .first()
  const step = page.locator('[id$="-stepFreeEntrance"]:visible').first()
  await expect(step).toBeVisible()
  await expect
    .poll(async () =>
      Math.abs((await hints.boundingBox()).width - (await step.boundingBox()).width),
    )
    .toBeLessThan(2)
  expect((await hints.boundingBox()).x).toBe((await step.boundingBox()).x)
  await expect(save).toBeDisabled()
})
test('single links keep URL and translations together', async ({ page }) => {
  test.setTimeout(85000)
  await page.setViewportSize({ width: 1680, height: 1020 })
  expect(
    (await page.goto('/admin', { waitUntil: 'domcontentloaded' })).ok(),
  ).toBeTruthy()
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/features/elnBook00011#fields', {
    waitUntil: 'domcontentloaded',
  })
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  const fields = page.locator('[data-facet-id=fields]')
  await expect(fields.getByText('Translatable Fields', { exact: true })).toBeVisible()
  await expect(fields.locator('[data-linked-fields-toolbar]')).toHaveCount(0)
  await expect(fields.locator('[data-locale-toolbar]')).toBeVisible()
  await expect(
    fields.getByText('The Ukrainian Society of Hong Kong', { exact: true }).first(),
  ).toBeVisible()
  await expect
    .poll(() =>
      fields
        .locator('input:visible')
        .evaluateAll(inputs =>
          inputs.some(
            input => input.value === 'Hanna Leliv and Isaac Stackhouse Wheeler',
          ),
        ),
    )
    .toBe(true)
  for (const title of ['Bookazine', 'Hardcover']) {
    const url = page.getByRole('textbox', { name: title + ' · URL', exact: true })
    await expect(url).toHaveCount(1)
    const row = url.locator('xpath=ancestor::section[1]')
    await expect(row.locator('[data-link-drag-handle]')).toHaveCount(0)
    await expect(row).not.toContainText('Link 1')
    const label = row.getByText(title, { exact: true })
    expect(
      Math.abs((await label.boundingBox()).y - (await url.boundingBox()).y),
    ).toBeLessThan(25)
    const input = row.getByRole('textbox', { name: title + ' · Link text — English' })
    const card = row.locator('article[data-locale=en]')
    await expect(row.locator('article[data-locale]')).toHaveCount(1)
    await expect(card.locator('[data-link-locale]')).toHaveCount(0)
    await expect(card.locator('[data-locale-code]')).toBeHidden()
    const offset = async () =>
      (await input.boundingBox()).y - (await card.boundingBox()).y
    const bounds = await url.boundingBox()
    const titleBox = await label.boundingBox()
    expect(
      Math.abs(bounds.y + bounds.height / 2 - titleBox.y - titleBox.height / 2),
    ).toBeLessThan(4)
    expect((await input.boundingBox()).y - bounds.y - bounds.height).toBeLessThan(24)
    const y = await offset()
    await card.hover()
    const button = card.getByRole('button', { name: 'Reset en fields' })
    await expect(button).toHaveAttribute('tabindex', '0')
    await page.mouse.move(1, 1)
    await expect(button).toHaveAttribute('tabindex', '-1')
    await input.focus()
    const reset = card.getByRole('button', { name: 'Reset en fields' })
    await expect(reset).toHaveAttribute('tabindex', '0')
    await expect(
      card.getByRole('button', { name: /Translate from/ }).first(),
    ).toBeEnabled()
    expect(await offset()).toBe(y)
  }
  const properties = fields.locator('[data-translated-property]')
  expect((await properties.nth(1).boundingBox()).x).toBeGreaterThan(
    (await properties.first().boundingBox()).x,
  )
  const awards = fields.getByRole('textbox', { name: 'Awards', exact: true })
  await expect(awards).toBeVisible()
  await awards.fill('First prize\nSecond prize')
  const toggle = fields.getByRole('button', { name: 'Multilingual', exact: true })
  await expect(fields.locator('[data-field-locale]')).toHaveCount(0)
  await toggle.click()
  for (const prop of await properties.all()) {
    const values = prop.locator('[data-field-value],article[data-locale]')
    await expect(values).toHaveCount(3)
    for (let i = 1; i < 3; i++) {
      const prev = await values.nth(i - 1).boundingBox()
      expect((await values.nth(i).boundingBox()).y).toBeGreaterThanOrEqual(
        prev.y + prev.height - 1,
      )
    }
    await expect(prop.locator('[data-field-locale],[data-link-locale]')).toHaveCount(2)
  }
  await toggle.click()
  await expect(awards).toHaveValue('First prize\nSecond prize')
  await awards.fill('')
})

test('provider original tooltips and coordinate navigation', async ({ page }, info) => {
  test.setTimeout(90000)
  await page.setViewportSize({ width: 1560, height: 980 })
  expect(
    (await page.goto('/admin', { waitUntil: 'domcontentloaded' })).ok(),
  ).toBeTruthy()
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/locations/e8xTZSdCl_4C', { waitUntil: 'domcontentloaded' })
  await expect(
    page.locator('[data-address-toolbar-display]:visible').first(),
  ).toContainText('10 Chancery Lane, Central', { timeout: 15000 })
  await expect(
    page.locator('[data-location-record] [data-provider-name]:visible'),
  ).toHaveAttribute('aria-label', /10 Chancery Lane Gallery/)
  await expect(page.locator('aside [data-provider-name]:visible')).toHaveCount(1)
  const point = page.locator('[data-provider-coordinate]:visible')
  await expect(point).toHaveAttribute('aria-label', /114.15340506, 22.28081991/)
  await expect(point).toBeEnabled({ timeout: 15000 })
  const nameDot = page.locator('[data-location-record] [data-provider-name]:visible')
  const tip = page.locator('[data-provider-tooltip]:visible')
  const verifyTip = async (name, original) => {
    await expect(tip).toBeVisible()
    await expect(tip.locator('[data-provider-value]')).toHaveText(original)
    await expect(tip.locator('[data-provider-value]')).toHaveCSS(
      'border-top-width',
      '1px',
    )
    await expect(tip.locator('p')).toBeVisible()
    await expect(tip.locator('svg')).toBeVisible()
    await expect(tip).toHaveCSS('opacity', '1')
    await tip.screenshot({ path: info.outputPath(name + '.png') })
  }
  const tips = page.locator('[role=tooltip]:visible')
  await page.locator('[data-location-record]:visible svg').first().hover()
  await expect(tips).toHaveText('Establishment')
  await nameDot.hover()
  await expect(tip).toHaveCSS('opacity', '1')
  await expect(tips).toHaveCount(1)
  await expect(nameDot.locator('xpath=ancestor::*[@data-tooltip]')).toHaveCount(0)
  await page.mouse.move(1, 1)
  await expect(tip).toBeHidden()
  await nameDot.focus()
  await verifyTip('provider-name', '10 Chancery Lane Gallery')
  await expect(tips).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(tip).toBeHidden()
  await point.focus()
  await verifyTip('provider-point', '114.15340506, 22.28081991')
  await point.press('Enter')
  const reference = page.locator('[data-provider-reference]')
  await expect(reference).toBeVisible()
  const centered = () =>
    reference.evaluate(e => {
      const box = e.getBoundingClientRect(),
        map = e.closest('.maplibregl-map').getBoundingClientRect()
      return Math.hypot(
        box.x + box.width / 2 - map.x - map.width / 2,
        box.y + box.height / 2 - map.y - map.height / 2,
      )
    })
  await expect.poll(centered).toBeLessThan(3)
  await point.click()
  await expect(reference).toHaveCount(1)
})
test('compact languages and replacement options', async ({ page }) => {
  test.setTimeout(90000)
  await page.setViewportSize({ width: 1560, height: 980 })
  expect(
    (await page.goto('/admin', { waitUntil: 'domcontentloaded' })).ok(),
  ).toBeTruthy()
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/locations/e8xTZSdCl_4C', { waitUntil: 'domcontentloaded' })
  await expect(
    page.locator('[data-address-toolbar-display]:visible').first(),
  ).toContainText('10 Chancery Lane, Central', { timeout: 15000 })
  await expect(
    page.locator('[data-location-record] [data-provider-name]:visible'),
  ).toHaveAttribute('aria-label', /10 Chancery Lane Gallery/)
  await expect(page.locator('aside [data-provider-name]:visible')).toHaveCount(1)
  const point = page.locator('[data-provider-coordinate]:visible')
  await expect(point).toHaveAttribute('aria-label', /114.15340506, 22.28081991/)
  await expect(point).toBeEnabled({ timeout: 15000 })
  const reference = page.locator('[data-provider-reference]')
  await point.click()
  await expect(reference).toBeVisible()
  await verifyContacts(page)
  await expect(page.locator('a[href^="tel:"]:visible')).toHaveCount(1)
  const readPanel = page.locator('[data-location-panel]:visible')
  const readTop = async selector =>
    (await page.locator(selector).first().boundingBox()).y
  expect(
    Math.abs(
      (await readTop('[data-location-panel] h2')) -
        (await readTop('[data-address-details] h2')),
    ),
  ).toBeLessThan(2)
  const tabs = readPanel.locator('[data-location-tabs]')
  await expect(tabs.getByRole('button')).toHaveCount(2)
  await expect(readPanel.locator('[data-location-view=fields]')).toHaveCount(0)
  await expect(tabs).toBeInViewport({ ratio: 1 })
  await tabs.getByRole('button', { name: 'Identifiers' }).click()
  await expect(readPanel.locator('[data-location-view=identifiers]')).toContainText(
    'e8xTZSdCl_4C',
  )
  await readPanel.locator('button[aria-expanded=true]').click()
  await expect(readPanel.locator('button[aria-expanded=false]')).toHaveCount(2)
  await readPanel.getByRole('button', { name: /Details/ }).click()
  await expect(tabs).toBeInViewport({ ratio: 1 })
  const details = page.locator('aside[aria-label="Record details"]:visible')
  await expect(details.locator('p[lang]')).toHaveCount(3, { timeout: 15000 })
  await expect(details.locator('p[lang]').first()).toHaveText('10 Chancery Lane')
  await page.getByRole('button', { name: 'Edit', exact: true }).click({ timeout: 7000 })
  await expect(readPanel.locator('[data-location-view=fields]')).toHaveCount(1)
  await expect(reference).toHaveCount(0)
  await point.click()
  await expect(reference).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled()
  await page
    .getByRole('button', { name: 'Cancel', exact: true })
    .click({ timeout: 7000 })
  await expect(tabs.getByRole('button')).toHaveCount(2)
  await expect(readPanel.locator('[data-location-view=fields]')).toHaveCount(0)
  await page.goto('/admin/locations/JIbkAqqxElJP', { waitUntil: 'domcontentloaded' })
  const brandLink = page
    .getByRole('region', { name: 'Brands' })
    .getByRole('link', { name: '7-Eleven' })
  await expect(brandLink).toHaveAttribute('href', /^\/admin\/catalogue\?id=[^&]+/, {
    timeout: 12000,
  })
  await brandLink.click()
  await expect(page.locator('[data-catalogue-card]')).toContainText('7-Eleven', {
    timeout: 30000,
  })
  await page.goto('/admin/features/elnBook00011#location', {
    waitUntil: 'domcontentloaded',
  })
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  const widget = page.locator('[data-location-widget]:visible').first()
  await expect(widget.locator('a[href*="edit=true"]')).toHaveCount(0)
  await expect(widget.getByRole('link', { name: '10 Chancery Lane' })).toBeVisible()
  await page.getByRole('button', { name: 'Change linked location' }).first().click()
  const picker = page.locator('[data-location-association-picker]:visible')
  await expect(picker).toBeVisible()
  await expect(picker).not.toContainText(
    /Water feature|Coastal feature|Landform|Other structure/i,
  )
  await picker.getByRole('radio', { name: 'Building', exact: true }).click()
  await expect(
    picker.getByRole('radio', { name: 'Building', exact: true }),
  ).toHaveAttribute('aria-checked', 'true')
})

test('location sidebar opens each counted view and retains edits', async ({ page }) => {
  test.setTimeout(90000)
  await page.setViewportSize({ width: 2150, height: 1040 })
  expect(
    (await page.goto('/admin', { waitUntil: 'domcontentloaded' })).ok(),
  ).toBeTruthy()
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/locations/e8xTZSdCl_4C?edit=true', {
    waitUntil: 'domcontentloaded',
  })
  const panel = page.locator('[data-location-panel]:visible').first()
  await expect(panel).toBeVisible({ timeout: 25000 })
  const record = page.locator('[data-location-record]:visible').first()
  await expect(record).toContainText('10 Chancery Lane')
  await expect(
    record
      .locator('.sr-only')
      .getByText('Establishment', { exact: true })
      .or(record.locator('span.sr-only').filter({ hasText: 'Establishment' }))
      .first(),
  ).toHaveCSS('position', 'absolute')
  await expect(
    page.locator('summary').filter({ hasText: 'Record details' }),
  ).toHaveCount(0)
  const section = panel.locator('[data-address-additions]')
  const view = key => panel.locator('[data-location-view=' + key + ']')
  const choose = key =>
    panel.getByRole('button', { name: new RegExp('^' + key + '(?:\\s*\\d+)?$', 'i') })
  const toggle = section.locator('button[aria-expanded=true]')
  if (!(await section.isVisible())) await choose('fields').click()
  const tabs = panel.locator('[data-location-tabs]')
  const toolbar = page.locator('[data-address-toolbar-display]:visible').first()
  await expect(toolbar).toContainText('10 Chancery Lane, Central', { timeout: 10000 })
  await expect(tabs).toBeInViewport({ ratio: 1 })
  const layout = page.locator('[data-address-editor-layout]:visible').first()
  const gap = await layout.evaluate(
    e =>
      e.getBoundingClientRect().top -
      e.closest('[data-address-scroll]').getBoundingClientRect().top,
  )
  expect(Math.abs(gap)).toBeLessThan(5)
  await expect(
    page.locator('[data-address-details] h2').filter({ hasText: /^Location$/ }),
  ).toHaveCount(1)
  const divisions = page.getByRole('button', { name: 'Show divisions' })
  if (await divisions.isVisible()) await divisions.click()
  await expect(page.locator('[data-address-divisions] h2').first()).toBeVisible()
  await expect(section).toBeVisible()
  const top = async selector => (await page.locator(selector).first().boundingBox()).y
  expect(
    Math.abs(
      (await top('[data-location-panel] h2')) -
        (await top('[data-address-divisions] h2')),
    ),
  ).toBeLessThan(2)
  await expect(
    page.locator('[data-name-locale=en] [data-provider-name]:visible'),
  ).toHaveAttribute('aria-label', /10 Chancery Lane Gallery/)
  const editDot = page.locator('[data-name-locale=en] [data-provider-name]:visible')
  const providerTip = page.locator('[data-provider-tooltip]:visible')
  await editDot.hover()
  await expect(providerTip).toHaveCSS('opacity', '1')
  await expect(page.locator('[role=tooltip]:visible')).toHaveCount(1)
  await page.mouse.move(1, 1)
  await expect(providerTip).toBeHidden()
  await editDot.focus()
  await expect(providerTip).toHaveCSS('opacity', '1')
  await expect(page.locator('[role=tooltip]:visible')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(providerTip).toBeHidden()
  const number = page.getByPlaceholder('25', { exact: true }).first()
  await number.fill('123')
  for (const key of ['details', 'identifiers', 'fields']) {
    await choose(key).click()
    await expect(view(key)).toBeVisible()
    const count = await view(key)
      .locator(key === 'fields' ? 'button' : 'dt,h3,[data-record-item]')
      .count()
    expect(count).toBeGreaterThan(0)
    await expect(choose(key)).not.toContainText(/\d/)
    await expect(section.getByRole('heading').first()).toContainText(String(count))
    if (key === 'identifiers') await expect(view(key)).toContainText('e8xTZSdCl_4C')
    if (key === 'details') await expect(view(key)).not.toContainText('e8xTZSdCl_4C')
    const footer = await tabs.boundingBox()
    const bounds = await section.boundingBox()
    expect(footer.height).toBeLessThanOrEqual(34)
    expect(footer.x).toBeCloseTo((await layout.boundingBox()).x, 0)
    expect(footer.x).toBe(bounds.x)
    expect(bounds.width - footer.width).toBeLessThanOrEqual(1)
    await view(key).evaluate(node => (node.scrollTop = node.scrollHeight))
    await expect(tabs).toBeInViewport({ ratio: 1 })
    expect((await tabs.boundingBox()).y).toBeCloseTo(footer.y, 0)
    await toggle.click()
    await expect(section).toBeHidden()
    await expect(panel.locator('button[aria-expanded=false]')).toHaveCount(3)
    await expect(choose(key)).toContainText(String(count))
    await choose(key).click()
    await expect(view(key)).toBeVisible()
    const widths = await section.evaluate(async e => {
      const samples = []
      for (let i = 0; i < 12; i++) {
        await new Promise(requestAnimationFrame)
        samples.push(e.clientWidth)
      }
      return samples
    })
    expect(new Set(widths).size).toBe(1)
  }
  await expect(number).toHaveValue('123')
  const contacts = page.locator('[data-location-section=communications]:visible')
  await expect(contacts.locator('[data-contact]:visible')).toHaveCount(3)
  await contacts.scrollIntoViewIfNeeded()
  await expect(contacts).toBeInViewport()
  await page.setViewportSize({ width: 1200, height: 850 })
  await expect(panel.locator('button[aria-expanded=false]:visible')).toHaveCount(3)
  await choose('identifiers').click({ timeout: 6000 })
  await expect(view('identifiers')).toBeVisible()
  await choose('details').click()
  await expect(view('details')).toBeVisible()
})

async function verifyContacts(page) {
  const contacts = page.getByRole('region', { name: 'Communications' })
  await expect(contacts.locator('[data-contact]:visible')).toHaveCount(3)
  await expect(
    contacts.getByRole('heading', { name: 'Communications', level: 2 }),
  ).toBeVisible()
  const box = contacts.locator('[data-contact=websites]').locator('..')
  await expect(box.locator('[data-contact]')).toHaveCount(3)
  await expect(box.locator('h2')).toHaveCount(0)
  await expect(box).toHaveCSS('border-top-style', 'solid')
  await expect(contacts.locator('button,input')).toHaveCount(0)
  await expect(contacts.locator('a')).toHaveCount(3)
  const phone = contacts.locator('[data-contact=phoneNumber]')
  await expect(phone.getByRole('img', { name: 'HK' })).toBeVisible()
  const dial = phone.getByRole('link')
  await expect(dial).toHaveText(/^\d{4} \d{4}$/)
  const international = '+852 ' + (await dial.innerText())
  await expect(dial).toHaveAccessibleName(international)
  await expect(dial).toHaveAttribute('title', international)
  await expect(dial).toHaveAttribute('href', 'tel:' + international.replaceAll(' ', ''))
  for (const [field, host] of [
    ['websites', '10chancerylanegallery.com'],
    ['socials', 'facebook.com'],
  ]) {
    const link = contacts.locator('[data-contact=' + field + ']').getByRole('link')
    await expect(link).toHaveCSS('text-decoration-line', 'none')
    await expect(link).toHaveAccessibleName(/\S/)
    await expect(link).toHaveText(/\S/)
    await expect(link.locator('svg')).toHaveCount(0)
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    const destination = new URL(await link.getAttribute('href'))
    expect(['https:', 'http:']).toContain(destination.protocol)
    expect(destination.hostname.replace(/^www\./, '')).toBe(host)
  }
}

test('optional identity fields reveal without edits and show populated catalogue links', async ({
  page,
}, info) => {
  test.setTimeout(140000)
  await page.setViewportSize({ width: 1800, height: 1000 })
  expect(
    (await page.goto('/admin', { waitUntil: 'domcontentloaded' })).ok(),
  ).toBeTruthy()
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  const load = async id => {
    await page.goto('/admin/locations/' + id + '?edit=true', {
      waitUntil: 'domcontentloaded',
    })
    await expect(page.locator('[data-name-locale=en]:visible').first()).toBeVisible({
      timeout: 25000,
    })
  }
  await load('e8xTZSdCl_4C')
  const panel = page.locator('[data-location-view=fields]:visible')
  if (!(await panel.isVisible()))
    await page
      .getByRole('button', { name: /^Fields/ })
      .first()
      .click()
  const save = page.getByRole('button', { name: 'Save', exact: true })
  const fields = page.locator('[data-identity-field]:visible')
  const details = page.locator('[data-location-view=details]')
  await expect(details.locator('a[href^="tel:"]')).toHaveCount(0)
  await expect(fields).toHaveCount(0)
  await expect(page.getByText('Location kind', { exact: true })).toHaveCount(0)
  await expect(
    panel.getByRole('button', { name: /Manual brand names|Catalogue group|Format/ }),
  ).toHaveCount(0)
  for (const label of ['Brand', 'Branch']) {
    const add = panel.getByRole('button', { name: label, exact: true })
    await add.click({ timeout: 25000 })
    const remove = page.getByRole('button', { name: 'Remove: ' + label, exact: true })
    await remove.focus()
    await expect(remove).toHaveCSS('opacity', '1')
    await remove.press('Enter')
    await expect(add).toBeVisible()
    await add.click()
    await expect(save).toBeDisabled()
  }
  await expect(fields).toHaveCount(2)
  await expect(
    page
      .locator('[data-location-section=brands], [data-location-section=communications]')
      .evaluateAll(nodes => nodes.map(node => node.dataset.locationSection)),
  ).resolves.toEqual(['brands', 'communications'])
  const statuses = panel
    .getByRole('group', { name: 'Lifecycle' })
    .getByRole('button', { name: 'Status', exact: true })
  if (await statuses.isVisible()) await statuses.click()
  const successor = panel
    .getByRole('group', { name: 'Lifecycle' })
    .getByRole('button', { name: 'Successor' })
  await successor.click()
  const picker = page.getByRole('combobox', { name: 'Successor', exact: true })
  await picker.fill('Chancery Lane')
  await expect(
    page.getByRole('option', { name: /10 Chancery Lane Gallery/ }),
  ).toHaveCount(0)
  await picker.fill('7-Eleven')
  await expect(page.getByRole('option', { name: /7-Eleven/ }).first()).toBeVisible({
    timeout: 15000,
  })
  await picker.press('ArrowDown')
  await picker.press('Enter')
  await expect(picker).toHaveValue(/7-Eleven/)
  await expect(save).toBeEnabled()
  await page.getByRole('button', { name: 'Clear: Successor' }).press('Enter')
  await expect(picker).toHaveValue('')
  const removeSuccessor = page.getByRole('button', { name: 'Remove: Successor' })
  await removeSuccessor.focus()
  await removeSuccessor.press('Enter')
  await expect(successor).toBeVisible()
  await expect(page.locator('[data-location-section=statuses]:visible h3')).toHaveText(
    'Lifecycle',
  )
  await expect(save).toBeDisabled()
  const brand = page.getByRole('combobox', { name: 'Brand' })
  await brand.fill('7-Eleven')
  await expect(page.getByRole('option', { name: /7-Eleven/ }).first()).toBeVisible({
    timeout: 12000,
  })
  await brand.press('ArrowDown')
  await brand.press('Enter')
  await expect(brand).toHaveValue(/7-Eleven/)
  await brand.fill('not a selection')
  await brand.press('Escape')
  await expect(brand).toHaveValue(/7-Eleven/)
  await brand.fill('Isolated Test Brand XYQZ')
  await expect(
    page.getByRole('link', { name: 'Manage brands and groups' }),
  ).toHaveAttribute('href', /admin\/catalogue/)
  await page.route('**/findWikidataBrands*', route =>
    route.fulfill({
      json: {
        type: 'result',
        data: JSON.stringify([
          { _: 1 },
          [2],
          { id: 3, label: 4, description: 5 },
          'Q123',
          'Example Brand',
          'Mock brand',
        ]),
      },
    }),
  )
  await page.route('**/getWikidataBrand*', route =>
    route.fulfill({
      json: {
        type: 'result',
        data: JSON.stringify([
          { _: 1 },
          { id: 2, label: 3, description: 4, logo: 5 },
          'Q123',
          'Example Brand',
          'Mock brand',
          null,
        ]),
      },
    }),
  )
  const create = page.getByRole('option', { name: /New Brand/ })
  await create.click({ timeout: 10000 })
  const modal = page.getByRole('dialog', { name: 'New Brand' })
  await expect(modal).toBeVisible()
  const suggestion = modal.getByRole('button', { name: /Example Brand · Q123/ })
  await expect(suggestion).toBeVisible({ timeout: 10000 })
  await expect(modal.getByRole('link', { name: /Q123/ })).toHaveCount(0)
  await suggestion.click()
  await expect(modal.getByRole('link', { name: /Q123/ })).toBeVisible()
  await modal.getByRole('button', { name: 'Clear selection' }).click()
  const languages = modal.getByRole('button', { name: 'Multilingual' })
  await languages.click()
  await expect(modal.locator('input[id$="-zh-Hant"]')).toBeVisible()
  await languages.click()
  await modal.getByRole('button', { name: 'Add format' }).click()
  await modal.getByRole('button', { name: 'Remove', exact: true }).click()
  const name = modal.getByRole('textbox').first()
  await expect(name).toHaveValue('Isolated Test Brand XYQZ')
  await checkLogoPaste(page, name, modal)
  await name.fill('')
  await expect(modal.getByRole('button', { name: 'Create brand' })).toBeDisabled()
  await modal.getByRole('button', { name: 'Cancel' }).click()
  await expect(brand).toHaveValue(/7-Eleven/)
  await brand.fill('Isolated Test Brand XYQZ')
  await create.click({ timeout: 10000 })
  // Intercept every command while the modal is open. No test record can reach the shared database.
  let publishes = 0
  const intercept = async route => {
    if (route.request().method() !== 'POST') return route.continue()
    if (route.request().url().endsWith('/searchCatalogueLogos'))
      return route.fulfill({
        json: {
          type: 'result',
          data: JSON.stringify([
            { _: 1 },
            { matches: 2 },
            [3],
            { name: 4, domain: 5, preview: 6 },
            'Test logo',
            'brand.test',
            'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==',
          ]),
        },
      })
    if (route.request().url().endsWith('/importCatalogueLogo'))
      return route.fulfill({
        json: {
          type: 'result',
          data: JSON.stringify([
            { _: 1 },
            { logo: 2 },
            '/api/identity-catalogue/logos/12345678-1234-1234-1234-123456789abc',
          ]),
        },
      })
    if (!route.request().url().endsWith('/publishIdentityCatalogue'))
      return route.abort()
    publishes++
    return route.fulfill({
      json: {
        type: 'result',
        data: JSON.stringify([
          { _: 1 },
          { id: 2, kind: 3, version: 4, i18n: 5 },
          'isolated-brand',
          'brand',
          1,
          { en: 6 },
          { name: 7 },
          'Isolated Test Brand XYQZ',
        ]),
      },
    })
  }
  await page.route('**/*', intercept)
  await modal.getByRole('button', { name: 'Find logo with Logo.dev' }).click()
  await modal.getByRole('button', { name: /Test logo/ }).click()
  await expect(modal.getByAltText('Logo')).toHaveAttribute('src', /identity-catalogue/)
  expect(publishes).toBe(0)
  await modal.getByRole('button', { name: 'Create brand' }).click()
  await expect(modal).toBeHidden()
  expect(publishes).toBe(1)
  await expect(brand).toHaveValue('Isolated Test Brand XYQZ')
  await page.unroute('**/*', intercept)
  await expect(save).toBeEnabled()
  await page
    .locator('[data-identity-field=branch] [role=button]')
    .first()
    .click({ timeout: 7000 })
  await page
    .locator('[data-identity-field=branch] input:visible')
    .first()
    .fill('Central')
  await page
    .getByRole('button', { name: 'Reset', exact: true })
    .first()
    .click({ timeout: 6000 })
  await expect(fields).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible()
  await load('JIbkAqqxElJP')
  await expect(brand).toHaveValue(/7-Eleven/, { timeout: 12000 })
  await expect(save).toBeDisabled()
  await expect(page.getByRole('combobox', { name: 'Catalogue group' })).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('identity-populated.png') })
})

test('name actions stay local and swap clear for remove in place', async ({ page }) => {
  test.setTimeout(150000)
  await page.setViewportSize({ width: 1800, height: 1050 })
  expect(
    (await page.goto('/admin', { waitUntil: 'domcontentloaded' })).ok(),
  ).toBeTruthy()
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  for (const [id, field, label] of [
    ['e8xTZSdCl_4C', 'streetName', 'Street name'],
    ['e8xTZSdCl_4C', 'buildingName', 'Building name'],
  ]) {
    await page.goto('/admin/locations/' + id + '?edit=true', {
      waitUntil: 'domcontentloaded',
    })
    if (field === 'buildingName') {
      await page
        .getByRole('button', { name: 'Building name', exact: true })
        .first()
        .click({ timeout: 30000 })
      await page
        .getByRole('combobox', { name: 'Building name', exact: true })
        .first()
        .fill('Unison Building')
      await page
        .getByRole('button', { name: 'Use “Unison Building” as a custom name' })
        .click({ timeout: 10000 })
    }
    const action = page.locator(
      '[data-address-editor=' + field + ']:visible [data-value-action]',
    )
    await expect(action).toHaveAttribute('aria-label', 'Clear: ' + label, {
      timeout: 20000,
    })
    const save = page.getByRole('button', { name: 'Save', exact: true })
    if (field === 'streetName') {
      const number = page.getByPlaceholder('25', { exact: true }).first()
      await number.hover()
      await number.focus()
      await expect(action).toHaveCSS('opacity', '0')
    }
    const own = action.locator('xpath=ancestor::fieldset[1]')
    await own.locator('legend').first().hover()
    await expect(action).toHaveCSS('opacity', '1')
    await action.hover()
    await expect(action).toHaveCSS('opacity', '1')
    await page.mouse.move(1, 1)
    await page.evaluate(() => document.activeElement?.blur())
    await expect(action).toHaveCSS('opacity', '0')
    await action.focus()
    await expect(action).toHaveCSS('opacity', '1')
    const before = await action.boundingBox()
    await action.press('Enter')
    await expect(action).toHaveAttribute('aria-label', 'Remove: ' + label)
    await expect(action).toBeFocused()
    await expect(action).toHaveCSS('opacity', '1')
    await expect.poll(() => action.boundingBox()).toEqual(before)
    await action.press('Enter')
    await expect(action).toHaveCount(0)
    if (field === 'streetName') await expect(save).toBeEnabled()
    if (field === 'streetName') {
      const add = page
        .getByRole('button', { name: 'Building name', exact: true })
        .first()
      await add.click({ timeout: 5000 })
      const remove = page.locator(
        '[data-address-editor=buildingName]:visible [data-value-action]',
      )
      await expect(remove).toHaveAttribute('aria-label', 'Remove: Building name')
      await remove.click()
      await expect(add).toBeVisible()
    }
  }
})

test('contact rows restore only their own original and preserve sibling edits', async ({
  page,
}) => {
  test.setTimeout(150000)
  page.setDefaultTimeout(12000)
  await page.setViewportSize({ width: 1800, height: 1050 })
  expect(
    (await page.goto('/admin', { waitUntil: 'domcontentloaded' })).ok(),
  ).toBeTruthy()
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/locations/e8xTZSdCl_4C?edit=true', {
    waitUntil: 'domcontentloaded',
  })
  const save = page.getByRole('button', { name: 'Save', exact: true })
  const group = field => page.locator('[data-contact=' + field + ']:visible')
  const phone = group('phoneNumber')
  const buttons = phone.locator('[data-value-action]')
  await expect(buttons).toHaveCount(1, { timeout: 30000 })
  await phone.getByRole('button', { name: 'Add number' }).click()
  const second = phone.locator('input[type=tel]').last()
  await second.fill('+85221234567')
  await second.blur()
  await expect(save).toBeEnabled()
  await phone.locator('button.tabular-nums').first().click()
  await phone.locator('input[type=tel]').first().fill('+85221234568')
  await expect(buttons.first()).toHaveAttribute('data-value-action', 'reset')
  const indicator = phone.locator('[data-original-field=phoneNumber]')
  await expect(indicator).toHaveCount(1)
  await indicator.focus()
  await expect(
    page.locator('[data-provider-tooltip] [data-provider-value]'),
  ).toHaveText(/\d/)
  await indicator.press('Escape')
  await buttons.first().focus()
  await buttons.first().click()
  await expect(indicator).toHaveCount(0)
  await expect(buttons.first()).toHaveAttribute('data-value-action', 'clear')
  await expect(save).toBeEnabled()
  await buttons.last().focus()
  await buttons.last().hover()
  await expect(buttons.last()).toHaveCSS('opacity', '1')
  await expect(buttons.first()).toHaveCSS('opacity', '0')
  await buttons.last().click()
  await expect(buttons.last()).toHaveAttribute('data-value-action', 'remove')
  await expect(save).toBeDisabled()
  await buttons.last().click()
  await expect(buttons).toHaveCount(1)
  for (const field of ['websites', 'socials']) {
    const contact = group(field)
    const action = contact.locator('[data-value-action]').first()
    await action.click()
    await expect(action).toHaveAttribute('data-value-action', 'remove')
    const input = contact.locator('input[type=url]').first()
    await input.fill('https://example.org/changed')
    await expect(action).toHaveAttribute('data-value-action', 'reset')
    await action.click()
    await expect(action).toHaveAttribute('data-value-action', 'clear')
    await expect(save).toBeDisabled()
  }
  await buttons.first().click()
  await expect(phone.locator('input[type=tel]')).toBeVisible()
  await buttons.first().click()
  await expect(phone).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Phone', exact: true })).toBeVisible()
  await expect(save).toBeEnabled()
})

for (const [label, url] of [
  ['standalone', '/admin/locations/e8xTZSdCl_4C?edit=true'],
  ['feature', '/admin/features/elnBook00011#location'],
]) {
  test(
    label + ' display address matches toolbar and stacks inline translations',
    async ({ page }, info) => {
      test.setTimeout(120000)
      page.setDefaultTimeout(16000)
      await page.setViewportSize({ width: 2000, height: 1080 })
      expect(
        (await page.goto('/admin', { waitUntil: 'domcontentloaded' })).ok(),
      ).toBeTruthy()
      await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
      expect(
        (await (await page.request.get('/api/auth/get-session')).json()).user.id,
      ).toBe('hype-local-agent-admin')
      await page.goto(url, { waitUntil: 'domcontentloaded' })
      if (label === 'feature')
        await page
          .getByRole('button', { name: 'Edit', exact: true })
          .click({ timeout: 30000 })
      const details = page.locator('[data-address-details]:visible').first()
      const multi = details.getByRole('button', { name: /Multilingual/ }).first()
      await expect(multi).toBeVisible({ timeout: 30000 })
      const heading = details
        .getByRole('heading', { name: 'Location', exact: true })
        .first()
      const center = async node => {
        const rect = await node.boundingBox()
        return rect.y + rect.height / 2
      }
      expect(Math.abs((await center(heading)) - (await center(multi)))).toBeLessThan(5)
      const rows = details.locator('[data-display-locale]:visible')
      await expect(rows).toHaveCount(1)
      const en = rows.first()
      const display = en.locator('[data-address-display-text]')
      const current = () =>
        display.evaluate(
          node => node.querySelector('textarea')?.value ?? node.textContent,
        )
      await expect
        .poll(current, { timeout: 16000 })
        .toContain('10 Chancery Lane, Central')
      const names = details.locator('[data-name-prefix]:visible')
      const streets = details.locator('[data-street-prefix]:visible')
      const number = page.getByPlaceholder('25', { exact: true }).first()
      const left = node =>
        node.evaluate(el =>
          Math.round(
            el.getBoundingClientRect().x -
              el.closest('[data-address-details]').getBoundingClientRect().x,
          ),
        )
      const positions = () =>
        Promise.all(
          [
            names.first(),
            display,
            streets.first(),
            number,
            details.locator('[data-address-group=formattedAddress] h3'),
          ].map(left),
        )
      await expect(names).toHaveCount(1)
      await expect(streets).toHaveCount(1)
      const initial = await positions()
      await multi.click()
      await expect.poll(positions).toEqual(initial)
      for (const stack of [names, streets]) {
        await expect(stack).toHaveText(['', '繁中', '简中'])
        await expect
          .poll(
            async () => new Set(await Promise.all((await stack.all()).map(left))).size,
          )
          .toBe(1)
      }
      expect(await positions()).toEqual(initial)

      await expect(rows).toHaveCount(3)
      await expect(
        details.locator('[data-locale-toolbar] [data-locale=en]').first(),
      ).toContainText('EN')
      await expect(rows.first().getByText('EN', { exact: true })).toHaveCount(0)
      await expect(rows.locator('button[aria-label="Display address"]')).toHaveCount(1)
      await expect(rows.locator('[data-display-prefix]')).toHaveText(['繁中', '简中'])
      await expect
        .poll(
          async () =>
            new Set(
              await Promise.all(
                (await rows.locator('[data-address-display-text]').all()).map(left),
              ),
            ).size,
        )
        .toBe(1)
      await expect(rows.nth(1).getByText('繁中', { exact: true })).toBeVisible()
      await expect(rows.nth(2).getByText('简中', { exact: true })).toBeVisible()
      await expect
        .poll(async () =>
          rows.evaluateAll(nodes =>
            nodes.every(
              (node, i) =>
                !i ||
                node.getBoundingClientRect().top >=
                  nodes[i - 1].getBoundingClientRect().bottom - 1,
            ),
          ),
        )
        .toBeTruthy()
      if (label === 'standalone') {
        const parse = en.getByRole('button', { name: 'Parse address' })
        await expect(parse).toBeVisible()
        const row = await en.boundingBox(),
          box = await parse.boundingBox()
        expect(Math.abs(row.x + row.width - box.x - box.width)).toBeLessThan(3)
      }
      await page.screenshot({ path: info.outputPath(label + '-display.png') })
      await en.getByRole('button', { name: 'Write a custom display address' }).click()
      const input = en.locator('textarea')
      await input.fill('Local test address')
      await expect(input).toHaveValue('Local test address')
      await en.getByRole('button', { name: 'Use source' }).click()
      await expect.poll(current).toContain('10 Chancery Lane, Central')
    },
  )
}

for (const url of [
  '/admin/locations/e8xTZSdCl_4C?edit=true',
  '/admin/features/elnBook00011#location',
]) {
  test('Chinese primary names ' + url, async ({ page }) => {
    test.setTimeout(90000)
    await page.setViewportSize({ width: 2000, height: 1080 })
    await page.goto('/admin', { waitUntil: 'domcontentloaded' })
    await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
    expect(
      (await (await page.request.get('/api/auth/get-session')).json()).user.id,
    ).toBe('hype-local-agent-admin')
    await page
      .context()
      .addCookies([{ url: page.url(), name: 'PARAGLIDE_LOCALE', value: 'zh-hant' }])
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    // The server html lang reflects the admin account. Verify the localized controls themselves.
    if (url.includes('/features/'))
      await page
        .getByRole('button', { name: '編輯', exact: true })
        .click({ timeout: 20000 })
    const details = page.locator('[data-address-details]:visible').first()
    await details
      .getByRole('button', { name: /多語言/ })
      .first()
      .click({ timeout: 20000 })
    const other = url.includes('/features/') ? ['简中', 'EN'] : ['EN', '简中']
    await expect(details.locator('[data-display-prefix]')).toHaveText(other)
    for (const sel of ['data-name-prefix', 'data-street-prefix']) {
      const stack = details.locator('[' + sel + ']:visible')
      await expect(stack).toHaveText(['', ...other])
    }
  })
}

test('multilingual motion and last optional field', async ({ page }) => {
  test.setTimeout(140000)
  await page.setViewportSize({ width: 1920, height: 1120 })
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/locations/JIbkAqqxElJP?edit=true', {
    waitUntil: 'domcontentloaded',
  })
  await expect(page.getByRole('combobox', { name: 'Brand' })).toHaveValue(/7-Eleven/, {
    timeout: 35000,
  })
  const multi = page
    .locator('[data-address-details]:visible')
    .getByRole('button', { name: /Multilingual/ })
    .first()
  await multi.evaluate(async () => {
    await document.fonts.ready
    await new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    )
  })
  for (const direction of ['open', 'close']) {
    await multi.focus()
    const frames = await multi.evaluate(
      button =>
        new Promise(resolve => {
          const brand = document.querySelector('[data-location-section=brands]')
          const name = document.querySelector('[data-name-locale=en]')
          const start = performance.now()
          const samples = []
          let domReady
          function frame() {
            const t = performance.now() - start
            samples.push([
              Math.round(t),
              Math.round(brand.getBoundingClientRect().y),
              Math.round(name.getBoundingClientRect().y),
            ])
            if (t < 650) requestAnimationFrame(frame)
            else resolve({ samples, domReady })
          }
          button.focus({ preventScroll: true })
          frame()
          button.click()
          queueMicrotask(() => {
            domReady = Math.round(performance.now() - start)
          })
        }),
    )
    console.log(direction, JSON.stringify(frames))
    await expect(multi).toBeFocused()
    expect(new Set(frames.samples.map(row => row[2])).size).toBe(1)
    await expect(page.locator('[data-name-prefix]:visible')).toHaveCount(
      direction === 'open' ? 3 : 1,
    )
  }

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await multi.click()
  await expect(page.locator('[data-name-prefix]:visible')).toHaveCount(3)
  expect(
    await page
      .locator('[data-location-section=brands]')
      .evaluate(node => node.parentElement.getAnimations().length),
  ).toBe(0)
  await multi.click()
  const fields = page.locator('[data-location-view=fields]:visible')
  const add = fields.locator('button:enabled')
  const successor = fields.getByRole('button', { name: 'Successor', exact: true })
  await expect(successor).toBeVisible()
  for (let i = 0; i < 35 && (await add.count()) > 1; i++) {
    const item = add.filter({ hasNotText: /^Successor$/ }).first()
    await item.click({ timeout: 5000 })
  }
  await expect(add).toHaveCount(1)
  await successor.click()
  await expect(fields).toHaveCount(0)
  const picker = page.getByRole('combobox', { name: 'Successor', exact: true })
  await expect(picker).toBeFocused()
  await page.getByRole('button', { name: 'Remove: Successor' }).press('Enter')
  await page
    .locator('[data-location-panel]')
    .getByRole('button', { name: /^Fields/ })
    .click()
  await expect(successor).toBeVisible()
})

test('location features header spaces search and relationship controls', async ({
  page,
}, info) => {
  test.setTimeout(110000)
  await page.setViewportSize({ width: 1836, height: 980 })
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto(
    '/admin/locations/e8xTZSdCl_4C?mapPrisms=1&prismProject=vGBvWfSZNELM#features',
    { waitUntil: 'domcontentloaded' },
  )
  const group = page.getByRole('group', {
    name: 'Feature relationship to this Location',
  })
  await expect(group).toBeVisible({ timeout: 40000 })
  const filter = page.locator('header label[aria-label=Filter] input:visible').first()
  const links = group.getByRole('button')
  await expect(links).toHaveCount(4)
  await expect(links.first()).toHaveAttribute('aria-pressed', 'true')
  const gap = async () => {
    const box = await filter.boundingBox()
    return Math.round((await links.first().boundingBox()).x - box.x - box.width)
  }
  await expect.poll(gap).toBe(8)
  const boxes = await links.evaluateAll(nodes =>
    nodes.map(node => node.getBoundingClientRect().toJSON()),
  )
  expect(boxes[1].x - boxes[0].x).toEqual(boxes[2].x - boxes[1].x)
  await page.screenshot({ path: info.outputPath('toolbar.png') })
  await links.nth(1).click()
  await expect(links.nth(1)).toHaveAttribute('aria-pressed', 'true')
  expect(await gap()).toBe(8)
  await links.last().click()
  const events = page.getByRole('region', { name: 'Linked events' })
  await expect(events.getByRole('heading', { name: /Events \(/ })).toBeVisible({
    timeout: 30000,
  })
  await filter.fill('nonmatching-event-198ys')
  await expect(events.getByText('No matching events.')).toBeVisible({ timeout: 20000 })
  await links.first().click()
  await expect(events).toHaveCount(0)
  await expect(filter).toHaveValue('')
})

test('Awards actual empty list and read view', async ({ page }, info) => {
  test.setTimeout(120000)
  await page.setViewportSize({ width: 1680, height: 1020 })
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/features/elnBook00011#fields', {
    waitUntil: 'domcontentloaded',
  })
  const fields = page.locator('[data-facet-id=fields]:visible')
  const awards = fields.locator('[data-translated-property=awards]')
  await expect(awards).toBeVisible({ timeout: 30000 })
  await awards.scrollIntoViewIfNeeded()
  const plain = fields.locator(
    '[data-translated-property] input,[data-translated-property] textarea',
  )
  await expect(plain).toHaveCount(0)
  for (const title of ['Bookazine', 'Hardcover']) {
    const section = fields.getByRole('region', { name: title, exact: true })
    const link = section.getByRole('link')
    await expect(section.locator('strong')).toHaveText(title)
    await expect(link).toHaveAttribute('href', /^https?:/)
    expect(await link.innerText()).toBe(await link.getAttribute('href'))
    const heading = await section.locator('strong').boundingBox()
    const url = await link.boundingBox()
    const anchor = await section.locator('p').first().boundingBox()
    expect(url.y).toBeGreaterThanOrEqual(heading.y + heading.height - 1)
    expect(anchor.y).toBeGreaterThanOrEqual(url.y + url.height - 1)
    expect(Math.abs(url.x - heading.x)).toBeLessThan(1)
    expect(Math.abs(anchor.x - heading.x)).toBeLessThan(1)
    expect(await link.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    console.log(title, url.width, url.height)
    await expect(section.locator('[data-link-locale]')).toHaveCount(0)
  }
  const multi = fields.getByRole('button', { name: 'Multilingual', exact: true })
  await multi.click()
  await expect(
    fields
      .getByRole('region', { name: 'Bookazine', exact: true })
      .locator('[data-link-locale]'),
  ).toHaveCount(2)
  await expect(plain).toHaveCount(0)
  await multi.click()
  await page.screenshot({ path: info.outputPath('fields-read.png') })
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  const first = awards.getByRole('textbox', { name: 'Awards', exact: true })
  const original = await first.inputValue()
  await first.fill('First award')
  await first.press('Enter')
  await page.keyboard.type('Second award')
  await expect(first).toHaveValue('First award\nSecond award')
  await multi.click()
  const translated = awards.getByRole('textbox', { name: /Awards · 繁中/ })
  await translated.fill('翻譯獎')
  await multi.click()
  await multi.click()
  await expect(translated).toHaveValue('翻譯獎')
  await expect(first).toHaveValue('First award\nSecond award')
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeEnabled()
  await first.fill(original)
})
for (const [id, empty] of [
  ['elnBook00010', true],
  ['eln2024Spot001', false],
]) {
  test('Awards list display ' + id, async ({ page }) => {
    test.setTimeout(90000)
    await page.goto('/admin', { waitUntil: 'domcontentloaded' })
    await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
    expect(
      (await (await page.request.get('/api/auth/get-session')).json()).user.id,
    ).toBe('hype-local-agent-admin')
    await page.goto('/admin/features/' + id + '#fields', {
      waitUntil: 'domcontentloaded',
    })
    const awards = page.locator(
      '[data-facet-id=fields]:visible [data-translated-property=awards] [data-field-value=en]',
    )
    await expect(awards).toBeVisible({ timeout: 30000 })
    if (empty) await expect(awards).toHaveText('—')
    else
      await expect(awards.locator('li').first()).toContainText('International Booker')
  })
}

test('template source badge in Profile', async ({ page }, info) => {
  test.setTimeout(110000)
  await page.setViewportSize({ width: 1680, height: 1020 })
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/features/elnBook00011', { waitUntil: 'domcontentloaded' })
  const badge = page
    .locator('[data-title-source]:visible')
    .getByText('From template', { exact: true })
    .first()
  await expect(badge).toBeVisible({ timeout: 35000 })
  await expect(badge).toHaveCSS('text-transform', 'uppercase')
  await expect(badge).toHaveCSS('border-top-width', '1px')
  await page.screenshot({ path: info.outputPath('title-source.png') })
  await page
    .getByRole('button', { name: 'Edit', exact: true })
    .click({ timeout: 25000 })
  await expect(badge).toBeVisible()
  const source = page.locator('[data-title-source]:visible').first()
  await source
    .getByRole('button', { name: 'Customize title' })
    .click({ timeout: 30000 })
  const custom = source.getByText('Custom', { exact: true })
  await expect(custom).toHaveCSS('text-transform', 'uppercase')
  await expect(custom).toHaveCSS('border-top-width', '1px')
  await expect(badge).toBeHidden()
  await source.getByRole('button', { name: 'Use template' }).click({ timeout: 30000 })
  await expect(badge).toBeVisible()
  await expect(custom).toBeHidden()
})
