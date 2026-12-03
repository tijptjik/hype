import { expect, test } from '@playwright/test'

test('projects the floor stack through the exterior camera while orbiting', async ({
  page,
}) => {
  test.setTimeout(150000)
  const admin = await page.goto('/admin')
  expect(admin.ok()).toBe(true)
  expect(new URL(page.url()).pathname).toMatch(/^\/admin(?:\/|$)/)
  const session = await (await page.request.get('/api/auth/get-session')).json()
  expect(session.user.id).toBe('hype-local-agent-admin')
  await page.goto(
    '/admin/locations/building%3A4e231fde35f89c933f80a1b2d633816983af72027b0b512a6cf419ad8c9983bc?organisation=oDucgyH4H4Bm#interior',
  )
  await page
    .getByRole('button', { name: 'Calibrate Plan and Model' })
    .click({ timeout: 65000 })
  await page.getByRole('tab', { name: '3D Model Comparison' }).click()
  const overlay = page.getByRole('img', { name: 'Calibrated floor stack' })
  const outline = overlay.locator('path').first()
  await expect(outline).toHaveAttribute('d', /^M/, { timeout: 60000 })
  const viewer = page.locator('model-viewer[alt="Calibration building model"]')
  const initial = await outline.getAttribute('d')
  await viewer.evaluate(el => {
    el.cameraOrbit = '90deg 15deg auto'
    el.jumpCameraToGoal()
  })
  await expect(outline).not.toHaveAttribute('d', initial)
  await expect(overlay).toHaveAttribute('preserveAspectRatio', 'none')
  const points = await outline.evaluate(el =>
    el
      .getAttribute('d')
      .match(/[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?/gi)
      .map(Number),
  )
  expect(points.length).toBeGreaterThan(5)
  expect(points.every(Number.isFinite)).toBe(true)
  await page.screenshot({
    path: process.env.DEV_RUNNER_ARTIFACTS + '/calibration-orbit.png',
  })
})
