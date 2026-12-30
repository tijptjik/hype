// PLAYWRIGHT
import { test, expect } from '@playwright/test'
test('People uses the shared virtual resource layout', async ({ page }) => {
  test.setTimeout(100000)
  await page.setViewportSize({ width: 1480, height: 920 })
  expect((await page.goto('/admin')).ok()).toBeTruthy()
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/events')
  const first = page.locator('section[aria-label=Events] [role=combobox]').first()
  await expect(first).toBeVisible()
  const x = (await page.getByRole('group', { name: 'Event filters' }).boundingBox()).x
  await page.goto('/admin/people')
  const role = page.getByRole('combobox', { name: 'All roles' })
  await expect(role).toBeVisible()
  expect(
    (await page.getByRole('group', { name: 'People filters' }).boundingBox()).x,
  ).toEqual(x)
  const create = page.getByRole('button', { name: 'New person', exact: true })
  await expect(create).toHaveCount(1)
  await expect(
    page.locator('section[aria-label=People]').getByText('New person'),
  ).toHaveCount(0)
  const items = page.locator('[data-person-item]')
  await expect(items.first().locator('.bits-index-card')).toBeVisible()
  const total = Number(
    await page.locator('section[aria-label=People] output').first().textContent(),
  )
  expect(await items.count()).toBeLessThan(total)
  const last = await items.last().getAttribute('data-person-item')
  await page.mouse.move(600, 550)
  await page.mouse.wheel(0, 10000)
  await expect.poll(() => items.last().getAttribute('data-person-item')).not.toBe(last)
  const search = page.getByPlaceholder('Search people').filter({ visible: true })
  await search.fill('Maggie')
  await expect(page.getByLabel('Results: 1', { exact: true })).toBeVisible()
  await expect
    .poll(() =>
      items
        .first()
        .locator('img')
        .first()
        .evaluate(e => e.naturalWidth),
    )
    .toBeGreaterThan(0)
  await items
    .first()
    .getByRole('button', { name: /Maggie/ })
    .click()
  await expect(page.getByLabel('Name (en)', { exact: true })).toHaveValue(/Maggie/)
  await page.getByText('Back to people').click()
  await page.getByRole('button', { name: 'Table', exact: true }).click()
  await expect(items.first().locator('.bits-index-card')).toHaveCount(0)
  await items
    .first()
    .getByRole('button', { name: /Maggie/ })
    .click()
  await expect(page.getByLabel('Name (en)', { exact: true })).toHaveValue(/Maggie/)
  await page.getByText('Back to people').click()
  await page.getByRole('button', { name: 'Filters', exact: true }).click()
  await expect(role).toHaveCount(0)
  await page.getByRole('button', { name: 'Filters', exact: true }).click()
  await expect(role).toBeVisible()
  await expect(search).toHaveValue('Maggie')
  await create.click()
  await expect(
    page.getByRole('combobox', { name: 'Project', exact: true }),
  ).toBeVisible()
  await expect(page.getByText('Back to people')).toBeVisible()
})
