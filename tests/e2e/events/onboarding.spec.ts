// TESTS
import { expect, test } from '@playwright/test'

// Writes only on the disposable ELN persona. Verify the fixture before submitting.
test('new event links existing and newly created features on its detail page', async ({
  page,
}) => {
  test.setTimeout(150000)
  page.setDefaultTimeout(18000)
  await page.setViewportSize({ width: 1440, height: 960 })
  const response = await page.goto('/admin/events')
  expect(response?.ok()).toBe(true)
  expect(new URL(page.url()).pathname).toBe('/admin/events')
  const session = await (await page.request.get('/api/auth/get-session')).json()
  expect(session.user.id).toBe('hype-local-agent-admin')
  await expect(page.locator('a[href="/admin/events/eln-2027-02-20"]')).toBeVisible({
    timeout: 40000,
  })
  const badge = page
    .getByRole('navigation', { name: 'Admin menu' })
    .getByRole('link', { name: 'Events', exact: true })
    .locator('span[role=img]')
  const initialCount = Number(await badge.getAttribute('aria-label'))
  await page.getByRole('button', { name: 'New', exact: true }).click()
  await page.getByPlaceholder('Search by name…').fill('2027')
  await page
    .locator('[data-setup-content]')
    .getByRole('button', { name: /Feb .27|2027 - 4th Edition/ })
    .first()
    .click()
  const next = page.getByRole('button', { name: 'Continue', exact: true })
  await expect(next).toBeDisabled({ timeout: 18000 })
  const search = page.getByRole('searchbox', { name: 'Search features' })
  await search.fill('eln2027BookCZ')
  await page.getByRole('checkbox', { name: /eln2027BookCZ/ }).check()
  await next.click()
  await expect(page.getByText('Ceilings', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await search.fill('NoSuchFeatureXYZ')
  await expect(page.getByText('No matching features on this map.')).toBeVisible()
  await page.getByRole('link', { name: 'New feature' }).click()
  await expect(page).toHaveURL(
    /\/admin\/features\/new\?.*layerId=zJJawV9ay56p.*feature=eln2027BookCZ.*forEvent=1/,
  )
  await expect(page.getByRole('list', { name: 'Setup progress' })).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'What map are you adding to?' }),
  ).toBeHidden()
  await page.getByRole('button', { name: /Object An individual/ }).click()
  await page.getByRole('button', { name: /Address A known address/ }).click()
  await page.locator('#draft-manual-entry').click()
  await page.getByRole('button', { name: /Create a custom address/i }).click()
  const name = `Onboarding venue ${Date.now()}`
  await page.getByRole('button', { name: 'Title · English', exact: true }).click()
  const title = page.getByRole('textbox', { name: 'Title · English', exact: true })
  await title.fill(name)
  await title.blur()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: 'Continue without translation' }).click()
  await expect(page).toHaveURL(
    /\/admin\/events\/new\?.*feature=eln2027BookCZ&feature=/,
    { timeout: 15000 },
  )
  await expect(page.getByRole('button', { name: 'Remove Ceilings' })).toBeVisible()
  await expect(page.getByRole('button', { name: `Remove ${name}` })).toBeVisible()
  await next.click()
  const eventName = `Reading ${Date.now()}`
  await page.getByLabel('Title', { exact: true }).fill(eventName)
  await page.getByLabel('Reason for change').fill('Event onboarding test')
  await page.getByRole('button', { name: 'Save event' }).click()
  await expect(page.getByRole('heading', { name: eventName })).toBeVisible({
    timeout: 15000,
  })
  const details = page.getByRole('region', { name: 'Event details' })
  await expect(details.getByRole('link', { name: 'Ceilings' })).toBeVisible()
  await expect(details.getByRole('link', { name })).toBeVisible()
  await expect(badge).toHaveAttribute('aria-label', String(initialCount + 1))
  await page.getByRole('link', { name: 'Events', exact: true }).first().click()
  await page.getByRole('link', { name: new RegExp(eventName) }).click()
  await expect(details.getByRole('heading', { name: eventName })).toBeVisible()
})
