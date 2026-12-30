// TESTING
import { expect, test } from '@playwright/test'

test('the selected marker stays centered through Read more, resizing and scroll', async ({
  page,
}) => {
  test.setTimeout(155000)
  await page.setViewportSize({ width: 1040, height: 820 })
  const id = 'LMEjvwaAsa5P'
  await page.goto('/features/' + id, { waitUntil: 'domcontentloaded' })
  const session = await (await page.request.get('/api/auth/get-session')).json()
  expect(session.user.id).toBe('hype-local-agent-user')
  const portal = page.locator('#feature-card-portal')
  await expect(portal).toBeVisible({ timeout: 55000 })
  async function inspect(name) {
    await expect
      .poll(
        async () =>
          page.evaluate(id => {
            const portal = document
              .querySelector('#feature-card-portal')
              ?.getBoundingClientRect()
            const marker = document
              .querySelector('[data-feature-id="' + id + '"]')
              ?.getBoundingClientRect()
            if (!portal || portal.width < 100 || !marker) return Infinity
            return Math.hypot(
              portal.left + portal.width / 2 - marker.left - marker.width / 2,
              portal.top + portal.height / 2 - marker.top - marker.height / 2,
            )
          }, id),
        { timeout: 20000 },
      )
      .toBeLessThan(2)
    await expect(portal.locator('[data-feature-venue]')).toHaveCount(0)
    await page.screenshot({
      path: process.env.DEV_RUNNER_ARTIFACTS + '/' + name + '.png',
    })
  }
  await inspect('collapsed')
  await page.getByText('Read more', { exact: true }).click({ timeout: 8000 })
  await expect(page.getByText('Read less', { exact: true })).toBeVisible()
  await inspect('expanded')
  await page.setViewportSize({ width: 740, height: 600 })
  await inspect('compact')
  await page
    .locator('#feature-card-viewport')
    .evaluate(v => (v.scrollTop = v.scrollHeight))
  await inspect('scrolled')
})
