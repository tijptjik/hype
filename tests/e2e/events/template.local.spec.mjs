// PLAYWRIGHT
import { test, expect } from '@playwright/test'

test('manager can open the programme microsite template selector', async ({ page }) => {
  test.setTimeout(90000)
  expect((await page.goto('/admin')).ok()).toBe(true)
  expect(new URL(page.url()).pathname).toMatch(/^\/admin/)
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/events/eln-2027')
  const field = page.getByLabel('Microsite template')
  await expect(field).toHaveValue('books', { timeout: 25000 })
  await field.selectOption('general')
  const save = page.getByRole('button', { name: 'Save template' })
  await expect(save).toBeEnabled()
  await field.selectOption('books')
  await expect(save).toBeDisabled()
})
