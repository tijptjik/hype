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

  const streetGroup = page.getByRole('group', { name: /Clear: Street name/ }).last()
  const resetStreet = streetGroup.getByRole('button', {
    name: 'Use source',
    exact: true,
  })
  await expect(resetStreet).toHaveCount(0)
  await streetGroup
    .getByRole('button', { name: 'Clear: Street name' })
    .click({ timeout: 7000 })
  const reset = page
    .locator('[data-address-group=buildingNumberExpression]:visible')
    .getByRole('button', { name: 'Use source', exact: true })
  await expect(reset).toBeVisible()
  await reset.click()
  await expect(
    page.getByRole('button', { name: 'Replace: Chancery Lane' }).first(),
  ).toBeVisible()
  await expect(save).toBeDisabled()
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
  for (const label of ['Access hints', 'Mobility access']) {
    const add = page.getByRole('button', { name: label, exact: true })
    await add.first().click({ timeout: 5000 })
  }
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
  await point.focus()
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
  await expect.poll(centered).toBeLessThan(3)
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled()
  await page
    .getByRole('button', { name: 'Cancel', exact: true })
    .click({ timeout: 7000 })
  await expect(tabs.getByRole('button')).toHaveCount(2)
  await expect(readPanel.locator('[data-location-view=fields]')).toHaveCount(0)
  await page.goto('/admin/locations/JIbkAqqxElJP', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('region', { name: 'Brands' })).toContainText('7-Eleven', {
    timeout: 12000,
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
  if (await section.isVisible()) await toggle.click()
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
