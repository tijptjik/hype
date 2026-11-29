import { test, expect } from '@playwright/test'
import { join } from 'node:path'

test('opens the published Kai King Mansion record plan and retained source', async ({
  page,
}) => {
  test.setTimeout(150000)
  const id = 'building:cbab3d4d32f73b706b05fb7836f120f3d695277bdd5ecba28894dc7c0aedce26'
  const admin = await page.goto('/admin')
  expect(admin.ok()).toBe(true)
  expect(new URL(page.url()).pathname).toMatch(/^\/admin(?:\/|$)/)
  const session = await (await page.request.get('/api/auth/get-session')).json()
  expect(session.user.id).toBe('hype-local-agent-admin')
  await page.goto(
    '/admin/locations/' +
      encodeURIComponent(id) +
      '?organisation=oDucgyH4H4Bm#interior',
  )
  await expect(page.getByText('Published interior', { exact: true })).toBeVisible({
    timeout: 65000,
  })
  const levels = page.locator('[data-station-level-entries]')
  const top = levels.getByRole('button', { name: /7\/F/ })
  await top.click()
  await expect(top).toHaveAttribute('aria-pressed', 'true')
  await expect(levels.getByRole('button')).toHaveCount(10)
  await expect(
    page.getByText('Choose Edit to upload floor plans', { exact: false }),
  ).toHaveCount(0)
  await page.screenshot({
    path: join(process.env.DEV_RUNNER_ARTIFACTS, 'kai-king-interior.png'),
  })
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(page.getByLabel('Floor label', { exact: true })).toHaveValue('G/F')
  const response = await page.request.get(
    '/api/locations/' +
      encodeURIComponent(id) +
      '/interior/jobs/e72708eb-e5cd-4995-a665-dfe6c493f73b/page-1.png',
  )
  expect(response.ok()).toBe(true)
  expect(response.headers()['content-type']).toContain('image/png')
})
