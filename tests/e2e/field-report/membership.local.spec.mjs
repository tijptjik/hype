// TESTING
import { expect, test } from '@playwright/test'

test('star and visit toggles leave unfiltered division counts alone', async ({
  page,
}) => {
  test.setTimeout(100000)
  const pages = []
  page.on('request', request => {
    if (/UserFeature(To|From)List/.test(request.url())) pages.length = 0
    if (request.url().includes('getFeaturePage')) pages.push(request.url())
  })
  await page.goto('/features/0LExB3h863yz', { waitUntil: 'domcontentloaded' })
  const session = await (await page.request.get('/api/auth/get-session')).json()
  expect(session.user.id).toBe('hype-local-agent-user')
  await expect(page.getByRole('button', { name: 'Feature actions' })).toBeVisible({
    timeout: 40000,
  })

  await expect.poll(() => pages.length).toBeGreaterThan(0)
  await page.waitForTimeout(1200)
  pages.length = 0
  const card = page.locator('#feature-card-shell')
  for (const name of [
    /^(Star|Unstar|Starred)$/,
    /^(Star|Unstar|Starred)$/,
    /^(Check In|Remove Visit|Last Visited|Visited)/,
    /^(Check In|Remove Visit|Last Visited|Visited)/,
  ]) {
    const mutation = page.waitForResponse(
      response =>
        response.url().includes('UserFeatureToList') ||
        response.url().includes('UserFeatureFromList'),
      { timeout: 12000 },
    )
    await card.getByRole('button', { name }).click({ timeout: 5000 })
    expect((await mutation).ok()).toBe(true)
    await page.waitForTimeout(600)
    expect(pages).toHaveLength(0)
  }
})
