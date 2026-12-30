import { test, expect } from '@playwright/test'
test.beforeEach(async ({ page }) => {
  test.setTimeout(130000)
  page.setDefaultTimeout(30000)
  await page.setViewportSize({ width: 1800, height: 1000 })
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/)
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
})
test('address corrections have a per-value original and disappear on revert', async ({
  page,
}) => {
  await page.goto('/admin/locations/e8xTZSdCl_4C?edit=true', {
    waitUntil: 'domcontentloaded',
  })
  const number = page.getByPlaceholder(/^25(,|$)/).first()
  await expect(number).toHaveValue('10', { timeout: 30000 })
  const dot = page.locator('[data-original-field=buildingNumberExpression]:visible')
  await expect(dot).toHaveCount(0)
  await number.fill('12')
  await expect(dot).toHaveCount(1)
  await dot.focus()
  await expect(page.locator('[data-provider-value]')).toHaveText('10')
  await dot.press('Escape')
  await number.fill('10')
  await expect(dot).toHaveCount(0)
})
test('catalogue editor logo search is optional and selection is a draft', async ({
  page,
}) => {
  await page.goto('/admin/catalogue?id=mtr-brand-mos-burger', {
    waitUntil: 'domcontentloaded',
  })
  const action = page.getByRole('button', { name: 'Find logo with Logo.dev' })
  await expect(page.locator('[data-catalogue-logo-picker]')).toBeVisible()
  await expect(action).toHaveCount(0)
  await page.getByRole('button', { name: 'Edit', exact: true }).first().click()
  const logo = '/api/identity-catalogue/logos/12345678-1234-1234-1234-123456789abc'
  const image = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=='
  let count = 0
  await page.route('**/searchCatalogueLogos', route =>
    route.fulfill({
      json: {
        type: 'result',
        data: JSON.stringify(
          ++count === 1
            ? [{ _: 1 }, { matches: 2 }, null]
            : count === 2
              ? [{ _: 1 }, { matches: 2 }, []]
              : [
                  { _: 1 },
                  { matches: 2 },
                  [3],
                  { name: 4, domain: 5, preview: 6 },
                  'Test logo',
                  'brand.test',
                  image,
                ],
        ),
      },
    }),
  )
  await page.route('**/importCatalogueLogo', route =>
    route.fulfill({
      json: { type: 'result', data: JSON.stringify([{ _: 1 }, { logo: 2 }, logo]) },
    }),
  )
  await page.route('**' + logo, route =>
    route.fulfill({
      body: Buffer.from(image.split(',')[1], 'base64'),
      contentType: 'image/gif',
    }),
  )
  await action.click()
  await expect(page.getByText(/Logo lookup unavailable/)).toBeVisible()
  await action.click()
  await expect(page.getByText('No matching logos.')).toBeVisible()
  await action.click()
  await page.getByRole('button', { name: /Test logo/ }).click()
  await expect(page.locator('[data-artwork-slot=logo] img').first()).toHaveAttribute(
    'src',
    logo,
  )
  await expect(
    page.getByRole('link', { name: 'Logos provided by Logo.dev' }),
  ).toBeVisible()
})
