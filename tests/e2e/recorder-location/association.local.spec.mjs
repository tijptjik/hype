import { expect, test } from '@playwright/test'

test('shows the recorded South Mansion room on the archived Feature', async ({
  page,
}) => {
  const admin = await page.goto('/admin')
  expect(admin.ok()).toBe(true)
  expect(new URL(page.url()).pathname).toBe('/admin')
  const session = await (await page.request.get('/api/auth/get-session')).json()
  expect(session.user.id).toBe('hype-local-agent-admin')
  await page.goto('/admin/features/843fedc7-e73a-44a4-9d24-003e5551cc9b#location')
  await expect(
    page.getByRole('link', { name: 'Flat B · Living and dining room' }),
  ).toHaveAttribute('href', '/admin/locations/JB_L90qJ-woV')
  await expect(page.getByText('South Mansion', { exact: true })).toBeVisible()
  await expect(page.getByText('Nga Tsin Wai Road', { exact: true })).toBeVisible()
  await expect(page.getByText('30', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('No structured address available')).toHaveCount(0)
})
