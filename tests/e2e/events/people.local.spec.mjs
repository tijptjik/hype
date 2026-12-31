// PLAYWRIGHT
import { test, expect } from '@playwright/test'

// Only run against a disposable migrated ELN snapshot.
test('people directory and private profile persistence', async ({ page }) => {
  test.setTimeout(100000)
  page.setDefaultTimeout(30000)
  const admin = await page.goto('/admin')
  expect(admin.ok()).toBe(true)
  expect(new URL(page.url()).pathname).toMatch(/^\/admin/)
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/people')
  const project = page.getByRole('combobox', { name: 'Project', exact: true })
  await expect(page.getByLabel(/^Results: [0-9]+$/)).toBeVisible()
  await expect(project).toHaveCount(0)
  const search = page.getByPlaceholder('Search people').filter({ visible: true })
  await search.fill('Maggie')
  const image = page.locator('[data-person-item] img').first()
  await image.scrollIntoViewIfNeeded()
  await expect.poll(() => image.evaluate(el => el.naturalWidth)).toBeGreaterThan(0)
  const filters = page.getByRole('button', { name: 'Filters', exact: true })
  await filters.click()
  await expect(page.getByRole('button', { name: 'Sort', exact: true })).toHaveCount(0)
  await filters.click()
  await page.getByRole('button', { name: 'All views' }).click()
  const links = await page
    .locator('nav a')
    .evaluateAll(nodes => nodes.map(node => node.pathname))
  expect(links.indexOf('/admin/users')).toBeGreaterThanOrEqual(0)
  expect(links[links.indexOf('/admin/users') + 1]).toEqual('/admin/people')
  await expect(page.getByRole('link', { name: 'People', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await page.getByRole('button', { name: 'Close views' }).click()
  await search.fill('Sara Mesa')
  await expect(page.getByLabel('Results: 1', { exact: true })).toBeVisible()
  await search.clear()
  await page.getByRole('combobox', { name: 'All roles' }).click()
  await page.getByRole('option', { name: 'author' }).click()
  await expect(page.getByLabel('Results: 36', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Reset filters' }).click()
  await page.getByRole('button', { name: 'Sort', exact: true }).click()
  await page.locator('[data-tooltip="asc"]:visible').first().click()
  await expect(page.locator('[data-tooltip="desc"]:visible').first()).toBeVisible()
  await page.getByRole('button', { name: 'Table', exact: true }).click()
  await search.fill('Sara Mesa')
  await page.getByRole('button', { name: /Sara Mesa/ }).click()
  await expect(page.getByLabel('Name (en)', { exact: true })).toHaveValue('Sara Mesa')
  await page.getByText('Back to people').click()
  await page.getByRole('button', { name: 'Card', exact: true }).click()
  await page.getByRole('button', { name: 'New person', exact: true }).click()
  await project.selectOption({ label: 'eln' })
  await expect(page.getByLabel('Name (en)', { exact: true })).toHaveValue('')
  const name = 'People check ' + Date.now()
  await page.getByLabel('Name (en)', { exact: true }).fill(name)
  await page.getByRole('button', { name: 'Multilingual', exact: true }).first().click()
  await page.getByLabel('Name (zh-Hant)', { exact: true }).fill('測試')
  await page.getByLabel('Title (en)').fill('Poet')
  await page.getByLabel('Biography (en)').fill('Example biography')
  await page.getByLabel(/Private email/).fill('private@example.org')
  await page.getByText('Social links', { exact: true }).click()
  await page
    .getByLabel('instagram', { exact: true })
    .fill('https://www.instagram.com/example/')
  await page.getByLabel('Featured image').selectOption({ index: 1 })
  await page.getByText(/Additional images/).click()
  await page.locator('details input[type=checkbox]').nth(1).check()
  await page.getByText('Save profile').click()
  await expect(page.getByText('Profile saved')).toBeVisible()
  await page.reload()
  await search.fill(name)
  await page.getByRole('button', { name: new RegExp(name) }).click()
  await page.setViewportSize({ width: 1200, height: 844 })
  await page.getByRole('button', { name: 'Multilingual', exact: true }).first().click()
  await expect(page.getByLabel('Name (zh-Hant)', { exact: true })).toHaveValue('測試')
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(1200)
  await expect(page.getByLabel(/Private email/)).toHaveValue('private@example.org')
  await expect(page.getByLabel('Title (en)')).toHaveValue('Poet')
  await expect(page.getByText('Additional images (1)')).toBeVisible()
  expect(await page.getByLabel('Featured image').inputValue()).toBeTruthy()
  await page.getByLabel('Event listing').selectOption('eln-2027/eln2027Slot08')
  await page
    .getByRole('combobox', { name: 'Role', exact: true })
    .last()
    .selectOption('performer')
  page.once('dialog', dialog => dialog.accept())
  await page.getByText('Save appearance').click()
  await expect(page.getByText('Appearance saved')).toBeVisible()
  const body = await (await page.request.get('/event-preview/eln/2027/spain')).text()
  expect(body).toContain('The Family')
  expect(body).not.toContain('Edition sources')
  expect(body).not.toContain('private@example.org')
  expect(body).not.toContain(name)
})

test('list editor and saved bullet display', async ({ page }) => {
  test.setTimeout(70000)
  expect((await page.goto('/admin')).ok()).toBeTruthy()
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/features/eln2027Slot04')
  const fields = page.getByRole('button', { name: 'Fields', exact: true })
  await fields.click()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  const awards = page.getByRole('textbox', { name: 'Awards', exact: true }).first()
  await expect(awards).toBeVisible()
  await expect(awards).toHaveValue(/Nobel Prize.*\n.*Washington Post/)
  await expect(page.getByText('Organiser', { exact: true })).toHaveCount(0)
  await expect(page.getByText('Reader biography', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Multilingual', exact: true }).last().click()
  await expect(page.getByText('zh-Hant', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Remove Simplified Chinese' }).click()
  await expect(page.getByText('zh-Hans', { exact: true })).toHaveCount(0)
  const first = 'Example award ' + Date.now()
  await awards.fill(first + '\r\n\nExample award two')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page
    .getByRole('button', { name: 'Continue without translation' })
    .click({ timeout: 6500 })
  for (let i = 0; i < 3; i++) {
    await page.waitForTimeout(600)
    const dialog = page.getByRole('button', { name: 'Continue without translation' })
    if (!(await dialog.isVisible())) break
    await dialog.click()
  }
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible({
    timeout: 12000,
  })
  await page.reload()
  await fields.click()
  await expect(page.locator('li').filter({ hasText: first })).toHaveCount(1)
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(awards).toHaveValue(first + '\nExample award two')
})

test('select List from the property component dropdown', async ({ page }) => {
  expect((await page.goto('/admin')).ok()).toBeTruthy()
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.route('**/__list-editor.html', route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<html><head><script>globalThis.__sveltekit_dev={env:{}}</script></head><body><div id="app"></div><script type="module" src="/src/tests/fixtures/fieldEditorCheck.ts"></script></body></html>',
    }),
  )
  await page.goto('/__list-editor.html')
  const type = page.getByRole('combobox', { name: /Component|Dropdown/ }).first()
  await type.click({ timeout: 7500 })
  const item = page.getByRole('option', { name: /^List$/ })
  await expect(item.locator('svg').first()).toBeVisible()
  await item.click()
  await expect(type).toContainText('List')
})
