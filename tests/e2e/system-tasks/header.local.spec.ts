// TESTS
import { expect, test } from '@playwright/test'

// Local admin fixture with the reviewed Bookazine proposal and an open New Feature.
test('task headers keep Info and review controls while Feature headers retain Edit', async ({
  page,
}) => {
  test.setTimeout(180000)
  await page.setViewportSize({ width: 1800, height: 1000 })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  const session = await (await page.request.get('/api/auth/get-session')).json()
  expect(session.user.id).toBe('hype-local-agent-admin')
  for (const id of ['183b1edb-afec-4645-b978-c376154bd8cb', 'rEb4DujKLHXk']) {
    await page.goto(`/admin/tasks/${id}`, { waitUntil: 'domcontentloaded' })
    await expect(button('Open task information')).toBeVisible({ timeout: 35000 })
    await expect(button('Edit')).toHaveCount(0)
    if (id === 'rEb4DujKLHXk') {
      for (const name of ['Reject', 'Resolve duplicate', 'Accept'])
        await expect(button(name)).toBeVisible()
    }
  }
  await page.goto('/admin/features/eln2027Slot04#core', {
    waitUntil: 'domcontentloaded',
  })
  await expect(button('Edit')).toBeVisible({ timeout: 35000 })
})
