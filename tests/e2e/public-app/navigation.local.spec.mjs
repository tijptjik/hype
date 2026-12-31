import { test, expect } from '@playwright/test'

test('desktop directions retries denied permission with a fresh browser fix', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 })
  await context.setGeolocation({
    latitude: 22.312345,
    longitude: 114.166789,
    accuracy: 350,
  })
  await context.grantPermissions([])
  await page.route('**/*warmRouting*', route => route.abort())
  await page.route('**/*calculateJourney*', route => route.abort())
  await page.goto(
    '/features/LMEjvwaAsa5P?mapPrisms=1&prismProject=hkghostsigns&prismLayer=7akti7OImSFg',
    { waitUntil: 'domcontentloaded' },
  )
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-user',
  )
  await page
    .getByRole('button', { name: /get there/i })
    .first()
    .click({ timeout: 55000 })
  await expect(page.getByText(/Location permission was denied/)).toBeVisible()
  await context.grantPermissions(['geolocation'])
  const request = page.waitForRequest('**/*calculateJourney*', { timeout: 20000 })
  await page.getByRole('button', { name: /try again/i }).click()
  const body = Buffer.from(
    (await request).postDataJSON().payload,
    'base64url',
  ).toString()
  expect(body).toContain('22.312345')
  expect(body).toContain('114.166789')
})
