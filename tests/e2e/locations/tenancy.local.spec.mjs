// TESTS
import { expect, test } from '@playwright/test'

test('Wyndham inherits its building, maps Areas and opens the Studio level', async ({
  page,
}) => {
  test.setTimeout(90000)
  await page.goto('/admin/locations/fH_D5BSkcrYj')
  const session = await (await page.request.get('/api/auth/get-session')).json()
  expect(session.user.id).toBe('hype-local-agent-admin')
  await expect(page).toHaveURL(/\/admin\/locations\/fH_D5BSkcrYj/)
  const button = name => page.getByRole('button', { name, exact: true }).first()
  await page.getByText('Physical location', { exact: true }).first().click()
  const panel = page.getByRole('region', { name: 'Physical location' })
  await expect(panel.getByRole('link', { name: /LKF Tower/ })).toHaveAttribute(
    'href',
    '/admin/locations/wyndham33Bld',
  )
  for (const room of ['Gallery', 'Hall', 'Studio']) {
    await expect(panel.getByText('Linked Area · Social ' + room)).toBeVisible()
  }
  // Reassert the same association only on an explicitly writable preview fixture.
  if (process.env.HYPE_WYNDHAM_WRITE === '1') {
    await page.getByLabel('Area for Social Gallery').selectOption('YSM4aASqPdc4')
    await panel
      .getByRole('button', { name: 'Link Area', exact: true, disabled: false })
      .click()
    await expect(panel.getByRole('status')).toHaveText('Saved')
  }
  await page.reload()
  await expect(panel.getByText('Linked Area · Social Gallery')).toBeVisible()
  await page.getByText('Profile', { exact: true }).first().click()
  await button('Edit').click()
  await expect(page.getByText(/G\/F & 27\/F, 33 Wyndham Street/).first()).toBeVisible()
  await expect(button('+ Add floor')).toHaveCount(0)
  await button('+ New').click()
  await expect(page.getByLabel('Venue level 3', { exact: true })).toBeVisible()
  await button('Override address').click()
  await expect(page.getByText('Using an address override')).toBeVisible()
  await page.goto('/indoor/33-wyndham-street')
  await expect(page.locator('[data-station-scene]')).toBeVisible({ timeout: 30000 })
  await button('27/F').click()
  await expect(page.locator('[data-station-level="27"]')).toBeVisible()
})
