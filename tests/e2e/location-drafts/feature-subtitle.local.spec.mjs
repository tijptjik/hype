import { test, expect } from '@playwright/test'
test('accepted venue subtitle scrolls on overflow and stays on one line', async ({
  page,
}) => {
  test.setTimeout(90000)
  await page.setViewportSize({ width: 1560, height: 980 })
  expect(
    (await page.goto('/admin', { waitUntil: 'domcontentloaded' })).ok(),
  ).toBeTruthy()
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  const search = page.locator('input.bits-pattern-header__search-input:visible').first()
  await search.fill('Visible', { timeout: 20000 })
  const subtitle = page
    .getByText('10 Chancery Lane · 10 Chancery Lane, Central', { exact: true })
    .first()
  await expect(subtitle).toBeVisible({ timeout: 20000 })
  await page.setViewportSize({ width: 1200, height: 920 })
  await expect(subtitle).toBeVisible()
  const scroller = subtitle.locator('xpath=ancestor::span[@data-overflow][1]')
  await expect(subtitle).toHaveCSS('white-space', 'nowrap')
  await page.mouse.move(1, 1)
  // Exercise both sides of the overflow threshold independently of saved column widths.
  await scroller.evaluate(node => (node.style.maxWidth = '155px'))
  await expect(scroller).toHaveAttribute('data-overflow', 'true')
  const offset = () =>
    subtitle.evaluate(
      node => new DOMMatrix(getComputedStyle(node.parentElement).transform).m41,
    )
  const start = await offset()
  await expect
    .poll(async () => Math.abs((await offset()) - start), { timeout: 8000 })
    .toBeGreaterThan(4)
  await scroller.evaluate(node => node.style.removeProperty('max-width'))
  await search.fill('')
  const short = page
    .locator('.text-sm > .bits-scrollable-text[data-overflow=false]:visible')
    .filter({ hasText: /^.{1,35}$/ })
    .first()
  await expect(short).toBeVisible({ timeout: 12000 })
  await expect(short.locator('.bits-scrollable-text__content--clone')).toBeHidden()
  expect(
    await short.evaluate(
      node =>
        node.querySelector('.bits-scrollable-text__content').scrollWidth <=
        node.clientWidth,
    ),
  ).toBeTruthy()
})
