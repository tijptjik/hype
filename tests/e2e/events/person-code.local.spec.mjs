// PLAYWRIGHT
import { test, expect } from '@playwright/test'
test('name-only People codes keep credits', async ({ page }) => {
  test.setTimeout(80000)
  expect((await page.goto('/admin')).ok()).toBeTruthy()
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/people')
  const search = page.getByPlaceholder('Search people').filter({ visible: true })
  for (const [code, name] of [
    ['gael-faye', 'Gaël Faye'],
    ['lily-cheung', 'Lily Cheung'],
    ['rachel-smith', 'Rachel Smith'],
  ]) {
    await search.fill(code)
    await expect(page.getByLabel('Results: 1', { exact: true })).toBeVisible()
    const row = page.getByRole('button', { name: new RegExp(code) })
    await expect(row).toHaveAccessibleName(new RegExp(name))
    await row.click()
    await expect(page.getByLabel('Name (en)', { exact: true })).toHaveValue(name)
    await page.getByText('Back to people').click()
  }
})
