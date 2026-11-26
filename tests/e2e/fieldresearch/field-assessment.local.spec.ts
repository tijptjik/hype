import { expect, test } from '@playwright/test'

test('opens heritage assessment records and pages through the session', async ({
  page,
}) => {
  test.setTimeout(180_000)
  await page.setViewportSize({ width: 1600, height: 1000 })
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  const menu = page.getByRole('navigation', { name: 'Admin menu' })
  await expect(menu).toBeVisible({ timeout: 90000 })
  await menu.getByRole('button', { name: 'All views' }).click()
  await menu.getByRole('link', { name: 'Field assessments' }).click()
  await page
    .getByRole('link', { name: /URA\/KC-017.*Signs with Heritage Potential/ })
    .click()
  const rows = page.getByRole('article')
  await expect(rows.first().getByRole('group', { name: 'Shortlisted' })).toBeVisible()
  await expect(rows.first().getByRole('button', { name: 'Keep' })).toBeVisible()
  await expect(rows.first().getByRole('button', { name: 'Reject' })).toBeVisible()
  const first = page.url()
  await page.getByRole('link', { name: 'Next records' }).click()
  await expect(page).not.toHaveURL(first)
  await expect(page).toHaveURL(/before=\d+/)
  await expect(rows.first().getByRole('group', { name: 'Shortlisted' })).toBeVisible()
  await page.getByRole('link', { name: 'All assessment sessions' }).click()
  await expect(
    page.getByRole('link', { name: /Signs with Heritage Potential/ }),
  ).toBeVisible()
})

test('shows the configured heritage field in the project capability editor', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await page.goto('/admin/projects/heritagesigns', {
    waitUntil: 'domcontentloaded',
  })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.getByRole('button', { name: 'Capabilities', exact: true }).click()
  const picker = page.getByRole('combobox', { name: 'Assessment property' })
  await expect(picker).toBeVisible({ timeout: 60000 })
  await expect(picker.locator('option:checked')).toHaveText('Shortlisted')
  await expect(picker).toBeDisabled()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(picker).toBeEnabled()
  await picker.selectOption('')
  await expect(picker).toHaveValue('')
  await picker.selectOption({ label: 'Shortlisted' })
  await expect(
    page.locator(
      'input[type="hidden"][name^="data.capabilities.assessmentPropertyId/"]',
    ),
  ).toHaveValue(await picker.inputValue())
})
