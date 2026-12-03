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
  const views = page.getByRole('navigation', { name: 'Interior views' })
  const map = views.getByRole('button', { name: 'Indoor Map', exact: true })
  const compare = views.getByRole('button', { name: 'Compare Plans', exact: true })
  const calibrate = views.getByRole('button', { name: 'Calibrate Plan and Model' })
  const calibration = page.getByRole('tablist', { name: 'Calibration views' })
  const comparison = page.getByLabel('Floor plan blend')
  const levels = page.locator('[data-station-level-entries]')
  await expect(map).toHaveAttribute('aria-pressed', 'true', { timeout: 65000 })
  await compare.click()
  await expect(compare).toHaveAttribute('aria-pressed', 'true')
  await expect(comparison).toBeVisible()
  await expect(levels).toBeVisible()
  await expect(levels.getByRole('button', { name: 'All', exact: true })).toHaveCount(0)
  await calibrate.click()
  await expect(calibration).toHaveAttribute('aria-orientation', 'vertical')
  await expect(views.getByRole('button', { name: 'Save', exact: true })).toBeVisible()
  await expect(
    views.getByRole('button', { name: 'Reload saved settings' }),
  ).toBeVisible()
  const reference = calibration.getByRole('tab', { name: 'Reference and Fit' })
  await reference.click()
  await expect(reference).toHaveAttribute('aria-selected', 'true')
  await calibration.getByRole('tab', { name: 'Footprint Alignment' }).click()
  await expect(
    page.getByRole('img', { name: 'North-up floor plan and footprint overlay' }),
  ).toBeVisible()
  await expect(page.getByRole('tabpanel', { name: 'Reference and Fit' })).toHaveCount(0)
  const sidebar = page.getByRole('complementary', {
    name: 'Interior building placements',
  })
  await expect(sidebar.getByLabel('Save scope')).toHaveValue('floor')
  const floor = sidebar.getByLabel('Calibration floor')
  const elevation = sidebar.getByLabel('Base elevation (m)')
  const initialFloor = await floor.inputValue()
  const otherFloor = (
    await floor.locator('option').evaluateAll(options => options.map(o => o.value))
  ).find(id => id !== initialFloor)
  expect(otherFloor).toBeDefined()
  await elevation.fill('123.45')
  await floor.selectOption(otherFloor)
  await expect(elevation).not.toHaveValue('123.45')
  await floor.selectOption(initialFloor)
  await expect(elevation).toHaveValue('123.45')
  await calibration.getByRole('tab', { name: '3D Model Comparison' }).click()
  await expect(
    page.getByRole('tabpanel', { name: '3D Model Comparison' }),
  ).toBeVisible()
  await expect(
    page.getByRole('img', { name: 'North-up floor plan and footprint overlay' }),
  ).toHaveCount(0)
  await expect(levels).toHaveCount(0)
  await expect(comparison).toHaveCount(0)
  await expect(page.locator('[data-station-scene]')).toHaveCount(0)
  await compare.click()
  await expect(calibration).toHaveCount(0)
  await expect(comparison).toBeVisible()
  await expect(levels).toBeVisible()
  await map.click()
  await expect(map).toHaveAttribute('aria-pressed', 'true')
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
