import { test, expect } from '@playwright/test'

test('custom creation stages the created record without a second confirmation', async ({
  page,
}) => {
  test.setTimeout(150000)
  page.setDefaultTimeout(15000)
  page.setDefaultNavigationTimeout(60000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/__match.html', route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<html lang="en"><head><script>globalThis.__sveltekit_dev={env:{}}</script></head><body class="bits-theme"><div id="app"></div><script type="module" src="/src/tests/fixtures/locationMatchCheck.ts"></script></body></html>',
    }),
  )
  await page.route('**/*.remote.ts*', async route => {
    const response = await route.fetch()
    const body = (await response.text())
      .replace(
        /export const getFeatureLocation = .*;/,
        'export const getFeatureLocation = () => ({ready:true,current:null});',
      )
      .replace(
        /export const getFeatureLocationDiscoverySettings = .*;/,
        'export const getFeatureLocationDiscoverySettings = () => ({current:null});',
      )
      .replace(
        /export const getLocalLocationCreationAccess = .*;/,
        'export const getLocalLocationCreationAccess = () => Object.assign(Promise.resolve({allowed:true}),{refresh:async()=>{}});',
      )
      .replace(
        /export const createLocalLocation = .*;/,
        'export const createLocalLocation = async input => ({locationId:input.sharingPreference,revisionId:"created"});',
      )
      .replace(
        /__remote\.query\(.*?\);/g,
        '() => Object.assign(Promise.resolve([]),{current:[],ready:true,refresh:async()=>{}});',
      )
    await route.fulfill({ response, body })
  })
  await page.route('**/_app/remote/**', route => route.abort())
  for (const [label, id] of [
    ['Create privately', 'private'],
    ['Create & allow sharing', 'allow-sharing'],
  ]) {
    await page.goto('/__match.html')
    await page.getByText('Find fixture Location').click({ timeout: 45000 })
    await page.getByRole('button', { name: /Can.t find/ }).click()
    await page.getByText(/Create a custom/).click()
    const form = page.locator('[data-create-location-form]')
    await expect(page.getByText('Location kind', { exact: true })).toHaveCount(1)
    await form.getByRole('combobox').filter({ hasText: 'Address' }).click()
    await page.getByRole('option', { name: 'Operational' }).click()
    await expect(form).toContainText('Establishment')
    await form
      .locator('[data-location-name-fields] input:visible')
      .first()
      .fill('The Siberian')
    await form.getByRole('textbox', { name: 'Street number', exact: true }).fill('31')
    await form.getByRole('textbox', { name: 'Level', exact: true }).focus()
    await form.getByText(label).click()
    await expect(form).toHaveCount(0)
    await expect(page.getByText('Link this Location')).toHaveCount(0)
    expect(JSON.parse(await page.locator('[data-draft]').textContent())).toMatchObject({
      identity: { locationId: id, revisionId: 'created' },
      names: { en: 'The Siberian' },
      kind: 'establishment',
      address: {
        association: { mode: 'linked' },
        overrides: {},
        source: {
          authored: {
            unit: { floorType: 'G' },
            i18n: {
              en: {
                streetName: 'Des Voeux Road Central',
                buildingNumberExpression: '31',
              },
            },
          },
        },
      },
    })
  }
  expect(errors).toEqual([])
})

test('copy English names into empty locales only through explicit review', async ({
  page,
}) => {
  test.setTimeout(120000)
  const requests = []
  await page.route('**/_app/remote/**', route => {
    requests.push(route.request().url())
    return route.abort()
  })
  await page.route('**/__copy.html', route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<html lang="en"><head><script>globalThis.__sveltekit_dev={env:{}}</script></head><body class="bits-theme"><div id="app"></div><script type="module" src="/src/tests/fixtures/locationCopyCheck.ts"></script></body></html>',
    }),
  )
  await page.goto('/__copy.html')
  await page.getByRole('button', { name: 'Save record' }).click({ timeout: 45000 })
  await page.getByRole('button', { name: 'Copy from English' }).click()
  await expect(page.locator('[data-translation-suggestion]')).toHaveCount(2)
  const output = page.locator('[data-saved]')
  await expect(output).toBeEmpty()
  await page.getByRole('button', { name: 'Accept all and continue' }).click()
  await expect(output).not.toBeEmpty()
  const en = 'La Galerie Paris 1839'
  expect(JSON.parse(await output.textContent())).toEqual({
    en,
    fr: 'Galerie existante',
    'zh-Hant': en,
    'zh-Hans': en,
  })
  expect(requests).toEqual([])
})
