import { expect, test } from '@playwright/test'

test('project profiles omit the calendar shortcut', async ({ page }) => {
  test.setTimeout(180000)
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  const identity = await (await page.request.get('/api/auth/get-session')).json()
  expect(identity?.user?.id).toBe('hype-local-agent-admin')
  for (const project of ['eln', 'hkghostsigns']) {
    await page.goto(`/admin/projects/${project}#core`, {
      waitUntil: 'domcontentloaded',
    })
    await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible({
      timeout: 45000,
    })
    await expect(page.getByText('Descriptions', { exact: true }).first()).toBeVisible()
    await expect(page.locator('a[href^="/events/"]')).toHaveCount(0)
  }
})
