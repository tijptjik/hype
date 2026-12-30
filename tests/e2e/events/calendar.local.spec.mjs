import { expect, test } from '@playwright/test'
import { join } from 'node:path'

test.use({
  launchOptions: {
    args: [
      '--ozone-platform=x11',
      // biome-ignore lint/suspicious/noUndeclaredEnvVars: supplied by the managed Chrome runner.
      `--class=${process.env.DEV_RUNNER_CHROME_CLASS}`,
      '--disable-web-security',
    ],
  },
})

// This suite requires the isolated scripts/events/demo.ts persona fixture.
test('ELN calendar, editing, history and planning at desktop and mobile widths', async ({
  page,
}) => {
  test.setTimeout(150000)
  page.setDefaultTimeout(12000)
  const admin = await page.goto('/admin')
  expect(admin.ok()).toBe(true)
  expect(new URL(page.url()).pathname).toMatch(/^\/admin(?:\/|$)/)
  const session = await (await page.request.get('/api/auth/get-session')).json()
  expect(session.user.id).toBe('hype-local-agent-admin')
  await page.goto('/events/vGBvWfSZNELM?date=2027-02-20')
  await expect(
    page.getByRole('heading', { name: 'European Literature Night' }),
  ).toBeVisible({ timeout: 30000 })
  await expect(
    page.locator('article').filter({ hasText: 'Event · draft' }),
  ).toHaveCount(9)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({
    // biome-ignore lint/suspicious/noUndeclaredEnvVars: supplied by the managed Chrome runner.
    path: join(process.env.DEV_RUNNER_ARTIFACTS, 'calendar.png'),
  })
  await page.getByRole('button', { name: 'Schedules & policies' }).click()
  await page.getByLabel('Date').fill('2032-02-23')
  await page.getByText('+ Pickup schedule').click()
  const scheduleTitle = `Bread collection ${Date.now()}`
  await page.getByLabel('Schedule title').fill(scheduleTitle)
  await page.getByLabel('Find schedule venues').fill('eln2024Spot001')
  await page.getByRole('checkbox', { name: /eln2024Spot001/ }).check()
  await page.getByLabel('Show availability publicly').check()
  await page.getByLabel('Reason for change').fill('Check on-demand availability')
  await page.getByRole('button', { name: /Preview rules for/ }).click()
  await expect(page.getByText(/2032-02-23T19:00/)).toBeVisible()
  await page.getByRole('button', { name: 'Save schedule' }).click()
  await expect(page.getByText(/Schedule saved. Availability/)).toBeVisible()
  await page.getByRole('button', { name: 'Schedules & policies' }).click()
  const pickup = page.locator('article').filter({ hasText: scheduleTitle })
  await expect(pickup).toContainText('Potential', { timeout: 20000 })
  await expect(pickup.getByRole('button', { name: 'History' })).toHaveCount(0)
  await pickup.getByRole('button', { name: 'Claim', exact: true }).click()
  await expect(pickup).toContainText('1 / 1 attending')
  await expect(pickup).not.toContainText('Potential')
  await pickup.getByRole('button', { name: 'Release' }).click()
  await expect(pickup).toContainText('0 / 1 attending')
  await expect(pickup.getByRole('button', { name: 'History' })).toBeVisible()
  await page.getByLabel('Date').fill('2032-03-01')
  await expect(pickup).toContainText('Potential', { timeout: 20000 })
  await pickup.getByRole('button', { name: 'Edit' }).click()
  await page.getByLabel('Publication').selectOption('cancelled')
  await page.getByLabel('Reason for change').fill('Cancel just one window')
  await page.getByRole('button', { name: 'Save event' }).click()
  await expect(pickup).toContainText('cancelled')
  await expect(pickup).not.toContainText('Potential')
  await page.getByLabel('Date').fill('2027-02-20')
  await page.setViewportSize({ width: 1280, height: 960 })
  const slot = page.locator('article').filter({ hasText: 'Jacaranda' })
  await slot.getByRole('button', { name: 'Edit' }).click()
  const description = 'Parenthèses · demonstration ' + Date.now()
  await page.getByLabel('Description', { exact: true }).fill(description)
  await page.getByLabel('Reason for change').fill('Check slot history')
  await page.getByRole('button', { name: 'Save event' }).click()
  await expect(slot.getByText(description)).toBeVisible()
  await slot.getByRole('button', { name: 'History' }).click()
  await expect(slot.getByText(/Check slot history/).first()).toBeVisible()
  await slot
    .getByText(/Check slot history/)
    .first()
    .click()
  await expect(slot.getByText('translations.en.description').first()).toBeVisible()
  await page.getByRole('button', { name: 'New event' }).click()
  await page.getByLabel('Title', { exact: true }).fill('Evening discussion')
  await page.getByLabel('Reason for change').fill('Check new event')
  await page.getByRole('button', { name: 'Save event' }).click()
  await expect(
    page.getByRole('heading', { name: 'Evening discussion' }).first(),
  ).toBeVisible()
})

test('publishes a two-venue pickup, filters markers and confirms delivery', async ({
  page,
}) => {
  test.setTimeout(90000)
  page.setDefaultTimeout(12000)
  const admin = await page.goto('/admin')
  expect(admin.ok()).toBe(true)
  expect(new URL(page.url()).pathname).toMatch(/^\/admin(?:\/|$)/)
  const session = await (await page.request.get('/api/auth/get-session')).json()
  expect(session.user.id).toBe('hype-local-agent-admin')
  await page.goto('/events/vGBvWfSZNELM?date=2027-02-20')
  await expect(page.getByText(/Demonstration times only/)).toBeVisible({
    timeout: 30000,
  })
  await page.getByRole('button', { name: 'New event' }).click()
  await page.getByLabel('Event purpose', { exact: true }).selectOption('pickupWindow')
  await page.getByLabel('Publication').selectOption('published')
  const name = 'Demonstration pickup ' + Date.now()
  await page.getByLabel('Title', { exact: true }).fill(name)
  for (const id of ['eln2024Spot001', 'eln2024Spot002']) {
    await page.getByLabel('Find venues').fill(id)
    await page.getByRole('checkbox', { name: new RegExp(id) }).check()
  }
  await page.getByLabel('Reason for change').fill('Verify multi-venue attendance')
  await page.getByRole('button', { name: 'Save event' }).click()
  const row = page.locator('article').filter({ hasText: name })
  await expect(row).toBeVisible()
  await expect(page.locator('.maplibregl-marker')).toHaveCount(2)
  await page.locator('.maplibregl-marker').first().click()
  await expect(page.getByRole('button', { name: /Clear venue/ })).toBeVisible()
  await row.getByRole('button', { name: 'Claim', exact: true }).click()
  await expect(row.getByText('1 / 1 attending')).toBeVisible()
  await row.getByLabel('Collected buns').fill('42')
  await row.getByRole('button', { name: 'Report collection' }).click()
  await expect(row.getByText(/Collected 42/)).toBeVisible()
  await row.getByRole('button', { name: 'Attendance' }).click()
  await row.getByRole('button', { name: 'Confirm', exact: true }).click()
  await expect(row).toContainText('· Attended')
})

test('programme children keep independent pickup and drop-off claims', async ({
  page,
}) => {
  test.setTimeout(120000)
  const admin = await page.goto('/admin')
  expect(admin.ok()).toBe(true)
  expect(new URL(page.url()).pathname).toMatch(/^\/admin(?:\/|$)/)
  const session = await (await page.request.get('/api/auth/get-session')).json()
  expect(session.user.id).toBe('hype-local-agent-admin')
  await page.goto('/events/vGBvWfSZNELM?date=2099-04-09')
  const name = 'Collection round ' + Date.now()
  const save = async title => {
    await page.getByLabel('Title', { exact: true }).fill(title)
    await page.getByLabel('Publication').selectOption('published')
    await page.getByLabel('Reason for change').fill('Verify programme operations')
    await page.getByRole('button', { name: 'Save event' }).click()
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible({
      timeout: 15000,
    })
  }
  await page.getByRole('button', { name: 'New event' }).click()
  await page.getByLabel('Event type').selectOption('programme')
  await save(name)
  const parent = page
    .locator('article')
    .filter({ has: page.getByRole('heading', { name, exact: true }) })
  for (const purpose of ['pickupWindow', 'dropoffWindow']) {
    await parent.getByRole('button', { name: 'Add event' }).click()
    await expect(page.getByLabel('Event type')).toHaveValue('event')
    await expect(page.getByLabel('Programme ID')).not.toHaveValue('')
    await page.getByLabel('Event purpose').selectOption(purpose)
    await page.getByLabel('Find venues').fill('eln2027BookCZ')
    await page.getByRole('checkbox', { name: /eln2027BookCZ/ }).check()
    const title = purpose + ' ' + name
    await save(title)
    const child = page.locator('article').filter({ hasText: title })
    await expect(child.getByText(name, { exact: true })).toBeVisible()
    await child.getByRole('button', { name: 'Claim', exact: true }).click()
    await expect(child).toContainText(
      purpose === 'pickupWindow' ? '1 / 1 attending' : '1 attending',
    )
    await child.getByRole('button', { name: 'Release' }).click()
    await expect(
      child.getByRole('button', { name: 'Claim', exact: true }),
    ).toBeVisible()
  }
})
