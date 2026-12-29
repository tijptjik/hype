// TESTS
import { expect, test } from '@playwright/test'

// Run against the isolated ELN fixture prepared by scripts/events/demo.ts.
test('admin Events badge follows the filtered event index', async ({ page }) => {
  test.setTimeout(120000)
  await page.setViewportSize({ width: 1440, height: 960 })
  const response = await page.goto('/admin')
  expect(response?.ok()).toBe(true)
  expect(new URL(page.url()).pathname).toMatch(/^\/admin(?:\/|$)/)
  const session = await (await page.request.get('/api/auth/get-session')).json()
  expect(session.user.id).toBe('hype-local-agent-admin')
  const link = page.getByRole('link', { name: 'Events', exact: true })
  const badge = link.locator('span[role=img]')
  await expect(badge).toHaveAttribute('aria-label', /^[1-9]\d*$/, { timeout: 45000 })
  const total = Number(await badge.getAttribute('aria-label'))
  await link.click()
  await expect(link).toHaveAttribute('aria-current', 'page')
  const rows = page.getByRole('region', { name: 'Events' }).getByRole('link')
  await expect(rows.first()).toBeVisible({ timeout: 20000 })
  const filters = page.getByRole('group', { name: 'Event filters' })
  await expect(page.getByText('Filter By', { exact: true })).toHaveCount(0)
  await page.getByText('All types', { exact: true }).first().click()
  await page.getByRole('option', { name: 'Programme', exact: true }).click()
  await expect(rows).toHaveCount(1)
  await expect(badge).toHaveAttribute('aria-label', '1')
  await filters.getByRole('button', { name: 'Reset filters' }).click()
  await expect(badge).toHaveAttribute('aria-label', String(total))
  await expect(rows.first()).toHaveAttribute('href', /^\/admin\/events\/.+/)

  const toggle = page.locator('[data-sidebar-toggle]').first()
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click()
  // Only ELN has events in this fixture. Any other branch must clear both rows and badge.
  for (const [section, excluded] of [
    ['Organisations', 'KpeoIsOhgyP-'],
    ['Projects', 'vGBvWfSZNELM'],
    ['Layers', ''],
  ]) {
    const pin = page
      .getByRole('region', { name: section, exact: true })
      .locator(
        `[data-resource-id]:not([data-resource-id="${excluded}"]) button[aria-pressed=false]`,
      )
      .first()
    await pin.click({ timeout: 10000 })
    await expect(page.getByText('No events match your selection.')).toBeVisible()
    await expect(badge).toHaveCount(0)
    await page
      .getByRole('region', { name: section, exact: true })
      .locator('button[aria-pressed=true]')
      .first()
      .click()
    await expect(badge).toHaveAttribute('aria-label', String(total))
  }
  // biome-ignore lint/suspicious/noUndeclaredEnvVars: supplied by the managed Chrome runner.
  await page.screenshot({ path: `${process.env.DEV_RUNNER_ARTIFACTS}/event-index.png` })
})

// The regular development mirror can be empty after applying the Events migration.
test('admin Events direct entry loads on a migrated database', async ({ page }) => {
  test.setTimeout(90000)
  const response = await page.goto('/admin/events')
  expect(response?.ok()).toBe(true)
  expect(new URL(page.url()).pathname).toBe('/admin/events')
  const session = await (await page.request.get('/api/auth/get-session')).json()
  expect(session.user.id).toBe('hype-local-agent-admin')
  const events = page.getByRole('region', { name: 'Events' })
  await expect(
    events
      .getByRole('link')
      .or(events.getByText('No events match your selection.'))
      .first(),
  ).toBeVisible({ timeout: 45000 })
  await expect(events.getByText('Could not load events.')).toHaveCount(0)
  const filters = page.getByRole('group', { name: 'Event filters' })
  await expect(page.getByText('Filter By', { exact: true })).toHaveCount(0)
  // Admin requires a 1200px viewport. Exercise a narrow content column inside it.
  for (const width of [1200, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await filters.evaluate((el, compact) => {
      el.style.maxWidth = compact ? '320px' : ''
    }, width === 1200)
    for (const label of ['All types', 'All statuses', 'Scheduled', 'Capacity limit']) {
      await expect(filters.getByText(label, { exact: true }).first()).toBeInViewport()
    }
    expect(await filters.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  }
  await expect(filters.getByText('All purposes', { exact: true })).toHaveCount(0)
  await filters.getByText('All statuses', { exact: true }).first().click()
  await page.getByRole('option', { name: 'Published', exact: true }).click()
  await expect(events).toHaveAttribute('aria-busy', 'false')
  await expect(
    events.locator('[data-event-item]').filter({ hasNotText: 'Published' }),
  ).toHaveCount(0)
  await filters.getByRole('button', { name: 'Reset filters' }).click()
  await expect(filters.getByText('All statuses', { exact: true }).first()).toBeVisible()
})
