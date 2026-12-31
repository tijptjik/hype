// TESTS
import { test, expect } from '@playwright/test'

test('Wyndham Social shows three independent areas and supports multi-area Feature selection', async ({
  page,
}) => {
  test.setTimeout(225000)
  page.setDefaultTimeout(30000)
  await page.setViewportSize({ width: 1800, height: 1050 })
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/locations/ieZZ3mHVqTKd?edit=true', {
    waitUntil: 'domcontentloaded',
  })
  const panel = page.locator('[data-location-panel]:visible')
  const add = page
    .locator('[data-venue-areas]')
    .getByRole('button', { name: 'New', exact: true })
  await expect(add).toBeVisible({ timeout: 45000 })
  await expect(panel.getByRole('button', { name: 'Area', exact: true })).toHaveCount(0)
  await expect(page.locator('[data-venue-areas] article')).toHaveCount(0)
  await add.click()
  await expect(page.getByLabel('Area name · en')).toBeVisible()
  await page
    .locator('[data-venue-areas]')
    .getByRole('button', { name: 'Cancel' })
    .click()
  await expect(add).toBeVisible()
  await expect(add).toBeEnabled()
  const venueUrl =
    '/admin/locations/fH_D5BSkcrYj?mapPrisms=1&prismOrganisation=KpeoIsOhgyP-&prismProject=vGBvWfSZNELM'
  await page.goto(venueUrl, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('[data-venue-levels]:visible')).toContainText(
    'G/F & 27/F',
    {
      timeout: 45000,
    },
  )
  await expect(page.locator('body')).toContainText(/G\/F & 27\/F, 33 Wyndham/i)
  await page.goto(venueUrl + '&edit=true', {
    waitUntil: 'domcontentloaded',
  })
  const areas = page.locator('[data-venue-areas]:visible')
  await expect(areas.getByRole('link', { name: /^Social / })).toHaveCount(3, {
    timeout: 35000,
  })
  for (const name of ['Social Gallery', 'Social Hall', 'Social Studio'])
    await expect(areas.getByRole('link', { name })).toBeVisible()
  const levels = page.locator('[data-venue-levels]:visible')
  await expect(levels).toContainText('Ground floor')
  const display = page
    .locator('[data-inherited-address]:visible [data-address-display-text]')
    .first()
  await expect(display).toContainText('G/F & 27/F, 33 Wyndham')
  await expect(levels.getByLabel('Venue level 2', { exact: true })).toHaveValue('27')
  await levels.getByRole('button', { name: '+ New', exact: true }).click()
  await levels.getByLabel('Venue level 3', { exact: true }).fill('30-32, 35, 37, 39')
  await levels.getByLabel('Venue level 3', { exact: true }).blur()
  await expect(display).toContainText('G/F, 27/F, 30-32/F, 35/F, 37/F & 39/F')
  await levels.getByRole('button', { name: 'Reset levels' }).click()
  await expect(levels.getByLabel('Venue level 3', { exact: true })).toHaveCount(0)
  const cards = areas.getByRole('article')
  await expect(cards).toHaveCount(3)
  await expect(
    areas.getByRole('heading', { name: 'Areas' }).locator('svg'),
  ).toHaveCount(1)
  await expect(cards.locator('a svg')).toHaveCount(3)
  await expect(areas.getByRole('link', { name: /Edit physical part/ })).toHaveCount(3)
  await expect(areas.getByText('G/F', { exact: true })).toHaveCount(2)
  await expect(cards.filter({ hasText: 'Social Studio' })).toContainText('27/F')
  const columns = () =>
    cards.evaluateAll(
      nodes => new Set(nodes.map(node => node.getBoundingClientRect().left)).size,
    )
  await expect.poll(columns).toBeGreaterThan(1)
  // The admin viewport has a 1200px minimum. Constrain just the Areas panel.
  await page.setViewportSize({ width: 1200, height: 900 })
  await areas.evaluate(node => {
    node.style.maxWidth = '390px'
  })
  await expect.poll(columns).toBe(1)
  await expect(areas.getByRole('link', { name: 'Social Studio' })).toBeVisible()
  expect(
    await cards.evaluateAll(nodes =>
      nodes.every(node => node.scrollWidth <= node.clientWidth),
    ),
  ).toBe(true)
  await areas.getByRole('button', { name: 'Edit Social Studio' }).click()
  const level = areas.getByLabel('Override inherited level (optional)')
  await expect(level).toHaveValue('')
  await level.fill('28/F')
  await level.clear()
  await expect(level).toHaveValue('')
  await areas.getByText('Cancel').click()
  await areas.evaluate(node => {
    node.style.removeProperty('max-width')
  })
  await page.setViewportSize({ width: 1800, height: 1050 })
  await areas.getByRole('button', { name: 'Edit Social Hall' }).click()
  await expect(level).toHaveValue('')
  await expect(areas.getByLabel('Area name · en')).toHaveValue('Social Hall')
  await expect(areas.getByLabel('Description')).toHaveValue(/30–40 seated/)
  await areas.getByRole('button', { name: 'Cancel' }).click()
  await add.click()
  await areas.getByLabel('Area name · en').fill('Unsaved room')
  await areas.getByRole('button', { name: 'Cancel' }).click()
  await expect(areas.getByRole('link', { name: /^Social / })).toHaveCount(3)
  await areas.getByRole('link', { name: 'Social Gallery' }).click()
  await expect(page.locator('[data-venue-areas]:visible')).toContainText(
    '40–50 seated',
    { timeout: 30000 },
  )
  await page.goto('/admin/features/elnBook00011#location', {
    waitUntil: 'domcontentloaded',
  })
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByRole('button', { name: 'Change linked location' }).first().click()
  const picker = page.locator('[data-location-association-picker]:visible')
  await picker
    .getByRole('button', { name: 'Change selection', exact: true })
    .first()
    .click()
  await picker.locator('[data-association-search] input').fill('Wyndham Social')
  const targets = picker.locator('[data-venue-targets]:visible')
  await expect(targets.getByRole('button', { name: 'Whole venue' })).toBeVisible({
    timeout: 30000,
  })
  await targets.getByLabel('Social Hall').check()
  await expect(targets.getByText('Use selected areas (1)')).toBeEnabled()
  await targets.getByLabel('Social Gallery').check()
  await expect(targets.getByLabel('Social Studio')).not.toBeChecked()
  await targets.getByText('Use selected areas (2)').click()
  await expect(targets).toBeHidden()
  const preview = picker.locator('[data-area-selection]:visible').first()
  await expect(preview).toContainText('Social Hall')
  await expect(preview).toContainText('Social Gallery')
  await expect(preview).not.toContainText('Social Studio')
  await expect(preview).toContainText('Social Gallery · G/F')
  await picker
    .getByRole('button', { name: 'Change selection', exact: true })
    .first()
    .click()
  await picker.locator('[data-association-search] input').fill('Wyndham Social')
  await targets.getByLabel('Social Gallery').uncheck()
  await targets.getByLabel('Social Hall').check()
  await targets.getByLabel('Social Studio').check()
  await targets.getByText('Use selected areas (2)').click()
  await expect(preview).toContainText('Social Hall · G/F')
  await expect(preview).toContainText('Social Studio · 27/F')
  await expect(preview).not.toContainText('Social Gallery')
})
