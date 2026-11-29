import { createRequire } from 'node:module'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
const kit = createRequire(import.meta.resolve('@sveltejs/kit'))
const { parse, stringify } = await import(kit.resolve('devalue'))
const locationId =
  'building:b9d25941b52020c0e9a8ecd4771ff342d1e1cd0dfa5d66c6a68596bfae23b7bf'

test('reviews plan calibration, saves heading only and reloads its revision', async ({
  page,
}) => {
  test.setTimeout(180000)
  const admin = await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  expect(admin.ok()).toBeTruthy()
  await expect(page).toHaveURL(/\/admin(?:\/features)?\/?$/)
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  // Exercise the actual published plan/model while keeping test calibration out of shared data.
  let saved = null
  const reply = (route, value) =>
    route.fulfill({ json: { type: 'result', data: stringify({ _: value }) } })
  await page.route('**/_app/remote/*/getLocationPlanCalibration*', route =>
    reply(route, saved),
  )
  await page.route('**/_app/remote/*/saveLocationPlanCalibration', async route => {
    const input = parse(
      Buffer.from(route.request().postDataJSON().payload, 'base64url').toString(),
    )
    expect(input.locationId).toBe(locationId)
    expect(input.expectedRevision).toBe(saved?.revision ?? 0)
    if (!saved) expect(input.calibration.registration).toBeNull()
    else {
      expect(input.calibration.registration.footprintIds).toHaveLength(2)
      expect(input.calibration.registration.footprintId).toBe(
        input.calibration.registration.footprintIds[0],
      )
      expect(input.calibration.registration.metresPerPixel).toBeGreaterThan(0)
      expect(input.calibration.heightMetres).toBe(24)
    }
    saved = { revision: (saved?.revision ?? 0) + 1, calibration: input.calibration }
    await reply(route, { revision: saved.revision })
  })
  await page.goto(
    `/admin/locations/${encodeURIComponent(locationId)}?organisation=oDucgyH4H4Bm#interior`,
  )
  await page
    .getByRole('button', { name: 'Calibrate plan and model', exact: true })
    .click({ timeout: 90000 })
  const editor = page.getByRole('region', { name: 'Plan and model calibration' })
  const rotation = editor.getByRole('spinbutton', { name: 'North rotation' })
  await expect(rotation).toBeVisible({ timeout: 90000 })
  await expect(
    editor.getByRole('img', { name: 'North-up floor plan and footprint overlay' }),
  ).toBeVisible()
  const before = await editor
    .locator('svg[aria-label="North-up floor plan and footprint overlay"] path')
    .last()
    .getAttribute('d')
  const initialRotation = await rotation.inputValue()
  await rotation.fill('90')
  await expect(
    editor
      .locator('svg[aria-label="North-up floor plan and footprint overlay"] path')
      .last(),
  ).not.toHaveAttribute('d', before)
  await editor.getByLabel('I have reviewed the north orientation').check()
  await editor
    .getByLabel('Position and scale verified against the selected footprints')
    .uncheck()
  await editor.getByRole('button', { name: 'Save calibration', exact: true }).click()
  await expect(
    editor.getByRole('status').filter({ hasText: 'Calibration saved' }),
  ).toContainText('Calibration saved')
  await editor.getByRole('button', { name: 'Reload calibration' }).click()
  await expect(rotation).toHaveValue('90', { timeout: 60000 })
  await expect(editor).toContainText('Saved revision 1')
  await rotation.fill(initialRotation)
  const picker = editor.getByLabel('Add building footprint', { exact: true })
  const ids = await picker.locator('option').evaluateAll(options =>
    options
      .map(o => o.value)
      .filter(Boolean)
      .slice(0, 2),
  )
  expect(ids).toHaveLength(2)
  for (const id of ids) await picker.selectOption(id)
  const selected = editor.getByLabel('Selected building footprints', { exact: true })
  await expect(selected.getByRole('button')).toHaveCount(2)
  await selected.getByRole('button', { name: `Remove footprint ${ids[0]}` }).click()
  await expect(selected.getByRole('button')).toHaveCount(1)
  await picker.selectOption(ids[0])
  await editor.getByRole('button', { name: 'Suggest scale and centre' }).click()
  await editor
    .getByLabel('Position and scale verified against the selected footprints')
    .check()
  await editor.getByRole('spinbutton', { name: 'Stack height' }).fill('24')
  await editor.getByRole('button', { name: 'Save calibration', exact: true }).click()
  await expect(editor).toContainText('Saved revision 2')
  await editor.getByRole('button', { name: 'Reload calibration' }).click()
  await expect(rotation).toHaveValue(initialRotation, { timeout: 60000 })
  await expect(selected.getByRole('button')).toHaveCount(2)
  await expect(editor.getByRole('spinbutton', { name: 'Stack height' })).toHaveValue(
    '24',
  )
  await expect(
    editor.getByLabel('Position and scale verified against the selected footprints'),
  ).toBeChecked()
  await editor
    .getByRole('slider', { name: 'Building and floor stack blend' })
    .fill('0.5')
  await expect(
    editor.getByRole('img', { name: 'Calibrated floor stack' }).locator('path').first(),
  ).toBeAttached({ timeout: 60000 })
  await editor.evaluate(el => {
    el.scrollTop = 0
  })
  await page.screenshot({
    path: join(process.env.DEV_RUNNER_ARTIFACTS, 'admin-plan-calibration.png'),
  })
})
