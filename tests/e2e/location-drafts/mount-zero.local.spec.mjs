// NODE
import { createHash } from 'node:crypto'
// TESTS
import { test, expect } from '@playwright/test'

test('Mount Zero Books can use number 6 while optional discovery is pending', async ({
  page,
}) => {
  test.setTimeout(150000)
  page.setDefaultTimeout(30000)
  await page.setViewportSize({ width: 1800, height: 1050 })
  // Li's browser cannot reach the desktop's Atlas loopback. Supply release-pinned rows in the problematic order.
  const headers = { 'access-control-allow-origin': '*' }
  await page.route('http://api.atlas.localhost/**/exports/**', async route => {
    const url = new URL(route.request().url())
    const family = url.pathname.split('/')[1]
    const projection = url.pathname.split('/').at(-2)
    const records =
      family === 'streets'
        ? [
            {
              id: 'street',
              names: {
                en: 'Tai Ping Shan Street',
                'zh-Hant': '太平山街',
                'zh-Hans': null,
              },
            },
          ]
        : [16, 26, 6].map(number => {
            const id = 'test-' + number
            if (projection === 'names')
              return {
                id,
                names: { en: 'Building ' + number, 'zh-Hant': null, 'zh-Hans': null },
              }
            if (projection === 'points')
              return { id, coordinates: [114.148 + number / 10000, 22.284] }
            return {
              id,
              addresses: [
                {
                  id: 'address-' + number,
                  snapshotId: 's',
                  display: { en: number + ' Tai Ping Shan Street' },
                  match: 'point-in-footprint',
                },
              ],
            }
          })
    const body = JSON.stringify(records)
    if (url.pathname.endsWith('manifest.json')) {
      const file = {
        format: 'json',
        envelope: 'array',
        href: 'fixture.json',
        recordCount: records.length,
        byteLength: Buffer.byteLength(body),
        sha256: createHash('sha256').update(body).digest('hex'),
        minId: 'a',
        maxId: 'z',
      }
      await route.fulfill({
        headers,
        json: {
          schemaVersion: 1,
          family,
          projection,
          status: 'ready',
          apiReleaseSetId: 'fixture',
          exportReleaseId: 'fixture',
          recordCount: records.length,
          files: [file],
        },
      })
    } else await route.fulfill({ headers, body, contentType: 'application/json' })
  })
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto(
    '/admin/features/elnBook00002?mapPrisms=1&prismOrganisation=KpeoIsOhgyP-&prismProject=vGBvWfSZNELM#location',
    { waitUntil: 'domcontentloaded' },
  )
  await expect(page.locator('body')).toContainText(/6B Tai Ping Shan/i, {
    timeout: 45000,
  })
  // The reported Feature now has its saved shop. Exercise matching on the remaining unlinked book without saving.
  await page.goto(
    '/admin/features/elnBook00001?mapPrisms=1&prismOrganisation=KpeoIsOhgyP-&prismProject=vGBvWfSZNELM#location',
    { waitUntil: 'domcontentloaded' },
  )
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await page
    .getByRole('button', { name: /^Match (address to )?location$/i })
    .first()
    .click()
  const box = page.getByRole('textbox', {
    name: 'Search for a Business, Venue, Building, or Address',
  })
  await box.fill('6 Tai Ping Shan St')
  const buildings = page.locator('[data-search-result^="building:"]:visible')
  const first = buildings.first()
  await expect(first).toContainText(/\b6 Tai Ping Shan/i, { timeout: 45000 })
  await first.locator('[data-result-id]').click()
  await first.getByRole('button', { name: 'Establishment here' }).click()
  const picker = page.locator('[data-location-association-picker]:visible')
  const input = picker.getByRole('textbox', { name: 'Establishment · Name' })
  await expect(input).toBeVisible({ timeout: 2500 })
  await input.fill('Mount Zero Books')
  await expect(picker.locator('[data-association-ghost]')).toContainText(
    /\b6 Tai Ping Shan/i,
  )
  await picker.getByRole('button', { name: 'Create new establishment' }).click()
  await expect(picker).toHaveCount(0)
  await expect(page.locator('body')).toContainText(/6 Tai Ping Shan/i)
  const multilingual = page
    .getByRole('button', { name: 'Multilingual', exact: true })
    .first()
  if ((await multilingual.getAttribute('aria-expanded')) === 'false')
    await multilingual.click()
  await expect(page.getByRole('button', { name: /^Replace: 太平山街/ })).toHaveCount(
    2,
    { timeout: 15000 },
  )
})
