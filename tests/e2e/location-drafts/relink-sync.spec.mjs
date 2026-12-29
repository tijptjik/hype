import { test, expect } from '@playwright/test'
test('replacement sync keeps reviewed fields, cancels safely and reloads each choice', async ({
  page,
}) => {
  page.setDefaultTimeout(12000)
  await page.route('**/__relink.html', route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<html lang="en" data-theme="breadline-light"><head><style>@layer theme,base,components,utilities;</style><script>globalThis.__sveltekit_dev={env:{}}</script></head><body class="bits-theme"><div id="app"></div><button id="save">Save fixture</button><script type="module" src="/src/tests/fixtures/relinkSyncCheck.ts"></script></body></html>',
    }),
  )
  await page.goto('/__relink.html')
  const control = page.locator('[data-sync-mode]')
  const intent = async () =>
    JSON.parse(await page.locator('#app').getAttribute('data-intent'))
  const change = async mode => {
    await control.click()
    await page.keyboard.press(mode === 'manual' ? 'End' : 'Home')
    await page.keyboard.press('Enter')
    await expect(control).toHaveAttribute('data-sync-mode', mode)
    const row = await intent()
    expect(row.address.overrides.en.streetName).toBe('Reviewed Lane')
    expect(row.names.en).toBe('Reviewed shop')
    expect(row.identity?.ssId).toBe(mode === 'linked' ? 'source' : undefined)
  }
  await expect(control).toHaveAttribute('data-sync-mode', 'linked')
  await change('manual')
  await page.reload()
  await expect(control).toHaveAttribute('data-sync-mode', 'linked')
  for (const mode of ['linked', 'manual']) {
    await change('manual')
    if (mode === 'linked') await change('linked')
    await page.locator('#save').click()
    await page.reload()
    await expect(control).toHaveAttribute('data-sync-mode', mode)
    expect((await intent()).address.association.mode).toBe(mode)
  }
})

test('venue status distinguishes sync modes and retained marker adjustments', async ({
  page,
}) => {
  await page.route('**/__venue.html', route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<html lang="en"><body><script>globalThis.__sveltekit_dev={env:{}}</script><script type="module" src="/src/tests/fixtures/venueStatusCheck.ts"></script></body></html>',
    }),
  )
  await page.goto('/__venue.html')
  for (const [mode, help] of [
    ['linked', /receive updates.*future update policy/],
    ['manual', /independently/],
    ['unlinked', /finds a match/],
  ]) {
    const area = page.locator('#' + mode)
    await expect(
      area.locator('[data-association-status] > li:nth-child(3) > span'),
    ).toHaveAttribute('data-tooltip', help)
    for (const scenario of ['same', 'replacement', 'conflict', 'failure']) {
      const row = area.locator('[data-scenario=' + scenario + ']')
      await expect(row.locator('[data-address-scroll]')).toHaveCount(1)
      if (scenario === 'failure') await expect(row).toContainText('Lookup failed')
      else if (mode === 'linked' && scenario === 'same')
        await expect(row).not.toContainText('The marker moved')
      else await expect(row).toContainText('The marker moved')
    }
  }
})
