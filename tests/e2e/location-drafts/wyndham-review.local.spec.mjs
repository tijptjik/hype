import { expect, test } from '@playwright/test'

test('Wyndham Social review keeps the venue and book names separate', async ({
  page,
}) => {
  test.setTimeout(210000)
  page.setDefaultTimeout(35000)
  page.setDefaultNavigationTimeout(95000)
  await page.setViewportSize({ width: 1960, height: 1050 })
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto(
    '/admin/features/eln2027Slot04?mapPrisms=1&prismProject=vGBvWfSZNELM#location',
    {
      waitUntil: 'domcontentloaded',
    },
  )
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await page
    .getByRole('button', { name: /^Match (address to )?location$/i })
    .first()
    .click()
  const box = page.getByRole('textbox', {
    name: 'Search for a Business, Venue, Building, or Address',
  })
  const target = page.locator('[data-venue-targets]:visible').first()
  const venue = page.locator('a[href*="/admin/locations/fH_D5BSkcrYj"]:visible')
  for (const whole of [true, false]) {
    await box.fill('Wyndham Social')
    await expect(target.getByRole('group', { name: 'or choose areas' })).toBeVisible({
      timeout: 30000,
    })
    if (whole) {
      await target.getByRole('button', { name: 'Whole venue' }).click()
    } else {
      await target.getByLabel('Social Hall').check()
      await target.getByRole('button', { name: 'Use selected areas (1)' }).click()
    }
    await expect(venue).toHaveText('Wyndham Social', { timeout: 30000 })
    await expect(page.locator('[data-draft-location-name]:visible')).toContainText(
      'Wyndham Social',
    )
    await expect(page.getByRole('banner')).toContainText('Herscht 07769')
    if (whole) {
      await expect(page.locator('[data-venue-areas]:visible')).toHaveCount(0)
      await page.getByRole('button', { name: 'Back to proposed location' }).click()
      await page
        .getByRole('button', { name: /Back to (search )?results/i })
        .first()
        .click()
    } else {
      await expect(page.locator('[data-venue-areas]:visible')).toContainText(
        'Social Hall · G/F',
      )
    }
  }
})

test('linked Area shortcut stages changes and resets without replacing the venue', async ({
  page,
}) => {
  test.setTimeout(150000)
  page.setDefaultTimeout(45000)
  await page.setViewportSize({ width: 1600, height: 1050 })
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/features/eln2025Book012#location', {
    waitUntil: 'domcontentloaded',
  })
  const areas = page.locator('[data-venue-areas]:visible')
  await expect(areas).toContainText('Social Gallery', { timeout: 45000 })
  const button = name => page.getByRole('button', { name, exact: true })
  await button('Edit').click()
  const shortcut = button('Select venue areas')
  await shortcut.click()
  const targets = page.locator('[data-venue-targets]:visible')
  await expect(targets.getByLabel('Social Gallery')).toBeChecked()
  await targets.getByLabel('Social Hall').check()
  await button('Use selected areas (2)').click()
  await expect(areas).toContainText('Social Hall')
  await expect(areas).toContainText('Social Gallery')
  await shortcut.click()
  await button('Whole venue').click()
  await expect(areas).toHaveCount(0)
  const header = page.getByRole('banner')
  await header.getByRole('button', { name: 'Reset', exact: true }).click()
  await expect(areas).toContainText('Social Gallery')
  await expect(areas).not.toContainText('Social Hall')
  await header.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(button('Edit')).toBeVisible()
  await expect(
    page.locator('a[href*="/admin/locations/fH_D5BSkcrYj"]:visible'),
  ).toHaveText('Wyndham Social')
})
