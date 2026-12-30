// TESTS
import { test, expect } from '@playwright/test'

test('feature breadcrumbs stay populated through Next and Previous', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.setViewportSize({ width: 1680, height: 1020 })
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/admin\/features/)
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/features/elnBook00011?mapPrisms=1&prismProject=vGBvWfSZNELM')
  const crumb = page
    .getByRole('navigation', { name: 'Breadcrumb' })
    .locator('a[href*="/layers/"]')
    .first()
  await expect(crumb).toBeVisible({ timeout: 35000 })
  const visual = page.locator('.bits-feature-visual').first()
  await page.evaluate(() => {
    const frames: string[] = []
    const sample = () => {
      const node = document.querySelector(
        'nav[aria-label="Breadcrumb"] a[href*="/layers/"]',
      )
      frames.push(
        node?.getClientRects().length ? (node.getAttribute('href') ?? '') : '',
      )
      requestAnimationFrame(sample)
    }
    Object.assign(window, { breadcrumbFrames: frames })
    sample()
  })
  for (const [name, id] of [
    ['Next', 'elnBook00010'],
    ['Previous', 'elnBook00011'],
  ]) {
    await visual.getByRole('button', { name, exact: true }).click({ timeout: 30000 })
    await expect(page).toHaveURL(new RegExp(id), { timeout: 25000 })
    await expect(crumb).toHaveAttribute('href', /vli8hfmD-XEZ/)
  }
  const frames = await page.evaluate(
    () => (window as Window & { breadcrumbFrames?: string[] }).breadcrumbFrames ?? [],
  )
  expect(frames.length).toBeGreaterThan(1)
  expect(frames).not.toContain('')
})
