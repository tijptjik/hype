import { expect, test } from '@playwright/test'
const layers = ['7akti7OImSFg', 'zJJawV9ay56p']
const path = '/?mapPrisms=1&prismLayer=' + layers.join('&prismLayer=')
async function open(page, href) {
  await page.goto(href, { waitUntil: 'domcontentloaded' })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-user',
  )
  await expect
    .poll(
      () =>
        ['mapPrisms', 'prismOrganisation', 'prismProject', 'prismLayer'].some(key =>
          new URL(page.url()).searchParams.has(key),
        ),
      { timeout: 60000 },
    )
    .toBe(false)
  await page.getByRole('button', { name: 'Maps', exact: true }).first().click()
  const footer = page.locator('[data-map-selection]')
  await expect(footer.getByRole('button')).toHaveCSS('color', 'rgb(255, 255, 255)')
  await expect(footer.locator('ul, li')).toHaveCount(0)
  return footer
}
test('desktop copies ordered active maps and restores them in a new tab', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const footer = await open(page, path)
  await expect(footer.getByRole('button', { name: 'Share 2 maps' })).toBeEnabled()
  await footer.getByRole('button').click()
  await expect(footer).toContainText('Link copied')
  const link = await page.evaluate(() => navigator.clipboard.readText())
  expect(new URL(link).searchParams.has('mapPrisms')).toBe(false)
  expect(new URL(link).searchParams.getAll('prismLayer')).toEqual(layers)
  const next = await context.newPage()
  const restored = await open(next, link)
  await expect(restored.getByRole('button', { name: 'Share 2 maps' })).toBeEnabled()
  await expect(restored).toHaveText('Share 2 maps')
  await next.screenshot({ path: process.env.DEV_RUNNER_ARTIFACTS + '/maps.png' })
  await restored.getByRole('button').click()
  await expect(restored).toContainText('Link copied')
  expect(await next.evaluate(() => navigator.clipboard.readText())).toBe(link)
})

test('mobile shares one map, respects cancellation and falls back to copy', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.addInitScript(() => {
    window.shares = []
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async ({ url }) => {
        window.shares.push(url)
        if (window.shares.length === 1)
          throw new DOMException('Cancelled', 'AbortError')
      },
    })
  })
  const footer = await open(page, '/?mapPrisms=1&prismLayer=' + layers[0])
  const button = footer.getByRole('button')
  await expect(button).toHaveText('Share 1 map')
  await page.evaluate(() => navigator.clipboard.writeText('unchanged'))
  await button.click()
  await expect.poll(() => page.evaluate(() => window.shares.length)).toBe(1)
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('unchanged')
  await page.screenshot({ path: process.env.DEV_RUNNER_ARTIFACTS + '/mobile.png' })
  await button.click()
  await expect(footer).toContainText('Link shared')
  const link = await page.evaluate(() => window.shares[1])
  expect(new URL(link).searchParams.has('mapPrisms')).toBe(false)
  expect(new URL(link).searchParams.getAll('prismLayer')).toEqual([layers[0]])
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'share', { value: undefined }),
  )
  await button.click()
  await expect(footer).toContainText('Link copied')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link)
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', { value: undefined }),
  )
  await button.click()
  await expect(footer.getByRole('textbox')).toHaveValue(link)
  await page.getByRole('button', { name: /^Unpin Current/i }).click({ timeout: 10000 })
  await expect(button).toBeDisabled()
  await expect(button).toHaveText('No maps selected')
})
