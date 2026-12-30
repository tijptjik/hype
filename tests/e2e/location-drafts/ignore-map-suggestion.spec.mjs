import { test, expect } from '@playwright/test'
test('Ignore keeps the moved marker and address and allows another review', async ({
  page,
}) => {
  test.setTimeout(150000)
  page.setDefaultTimeout(45000)
  await page.setViewportSize({ width: 1050, height: 1000 })
  await page.route('**/src/lib/map/styles/index.ts*', route => {
    if (new URL(route.request().url()).searchParams.has('flowOriginal'))
      return route.continue()
    return route.fulfill({
      contentType: 'text/javascript',
      body: `export * from '/src/lib/map/styles/index.ts?flowOriginal'; export const buildCatalogMapStyle=()=>({version:8,sources:{},layers:[{id:'background',type:'background',paint:{'background-color':'#f5eee7'}}]});`,
    })
  })
  await page.route('**/__location-flow.html', route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<html lang="en" data-theme="breadline-light"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>@layer theme,base,components,utilities;</style><script>globalThis.__sveltekit_dev={env:{}}</script></head><body><div id="app"></div><script type="module" src="/src/tests/fixtures/locationFlowCheck.ts"></script></body></html>',
    }),
  )
  await page.goto('/__location-flow.html')

  // A marker inside the same street's inclusive footprint keeps the specific authored number.
  await page.locator('[data-result-id="address:fixture-12"]').click()
  await page
    .locator('[data-result-actions="address:fixture-12"]')
    .getByRole('button', { name: 'Use this location', exact: true })
    .click()
  await page.getByRole('button', { name: 'Use Location', exact: true }).click()
  await page.getByRole('button', { name: 'Move selected pin' }).click()
  const kept = JSON.parse(
    await page.locator('[data-location-flow]').getAttribute('data-address'),
  )
  expect(kept.coordinates).toEqual([114.153, 22.283])
  expect(kept.source.authored.i18n.en.buildingNumberExpression).toBe('74')
  await expect(page.locator('[data-map-address-conflict]')).toHaveCount(0)
  await page.reload()
  await page.locator('[data-result-id="address:fixture-17"]').click()
  await page
    .locator('[data-result-actions="address:fixture-17"]')
    .getByRole('button', { name: 'Use this location', exact: true })
    .click()
  await page.getByRole('button', { name: 'Use Location', exact: true }).click()
  const state = page.locator('[data-location-flow]')
  const read = async () => JSON.parse(await state.getAttribute('data-address'))
  const before = await read()
  const move = page.getByRole('button', { name: 'Move selected pin' })
  await move.click()
  const notice = page.locator('[data-map-address-conflict]')
  await expect(notice.getByRole('button', { name: 'Review Change' })).toBeVisible()
  await notice.getByRole('button', { name: 'Ignore' }).press('Enter')
  await expect(notice).toHaveCount(0)
  await expect(move).toBeEnabled()
  expect((await read()).coordinates).toEqual([114.153, 22.283])
  expect((await read()).source).toEqual(before.source)
  await move.click()
  await expect(notice.getByRole('button', { name: 'Ignore' })).toBeVisible()
})
