import { expect, test } from '@playwright/test'

test.use({ hasTouch: true })

async function checkPolicyLayout(panel) {
  await expect(
    panel.getByRole('heading', { name: 'When the linked record changes' }),
  ).toBeVisible()
  await expect(panel.locator('h3')).toHaveCSS('text-align', 'center')
  await expect(panel.locator('[data-policy-label=special]').first()).toHaveText(
    'Fill empty sections',
  )
  if ((await panel.boundingBox()).width >= 600) {
    for (const label of await panel.locator('[data-policy-label=special]').all()) {
      const text = await label.boundingBox()
      const help = await label.locator('..').getByRole('button').boundingBox()
      expect(help.y).toBeLessThan(text.y + text.height)
      expect(help.x).toBeGreaterThanOrEqual(text.x + text.width - 1)
    }
  }
  const actions = panel.locator('[data-policy-actions] dt')
  await expect(actions).toHaveText(['Update', 'Replace', 'Review', 'Ignore'])
  await expect(actions.locator('svg')).toHaveCount(4)
  const descriptions = panel.locator('[data-policy-actions] dd')
  await expect(descriptions).toHaveCount(4)
  await expect(descriptions.last()).toHaveText('Skip changes without queuing them.')
  const bodySize = await panel
    .locator('[data-policy-label]')
    .first()
    .evaluate(node => getComputedStyle(node).fontSize)
  await expect(actions.first()).toHaveCSS('font-size', bodySize)
  await expect(descriptions.first()).toHaveCSS('font-size', bodySize)
  let previousTop = Number.NEGATIVE_INFINITY
  for (let index = 0; index < 4; index++) {
    const action = await actions.nth(index).boundingBox()
    const explanation = await descriptions.nth(index).boundingBox()
    expect(action.y).toBeGreaterThan(previousTop)
    expect(explanation.y).toBeCloseTo(action.y, 0)
    expect(explanation.x).toBeGreaterThan(action.x)
    expect(explanation.height).toBeGreaterThan(1)
    previousTop = action.y
  }
  for (const group of ['sections', 'special']) {
    const heading = panel.locator(`[data-sync-policy-group=${group}]`)
    const label = panel.locator(`[data-policy-label=${group}]`).first()
    await expect(heading).toHaveCSS('padding-left', '8px')
    const left = await heading.evaluate(node => {
      const range = document.createRange()
      range.selectNodeContents(node)
      return range.getBoundingClientRect().left
    })
    expect(Math.abs(left - (await label.boundingBox()).x)).toBeLessThan(1)
  }
}

test('Bookazine policy inspection keeps the saved Feature untouched', async ({
  page,
}) => {
  test.setTimeout(100000)
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.route('**/setFeatureLocationSyncPolicy*', route => route.abort())
  await page.goto('/admin/features/elnBook00009#location', {
    waitUntil: 'domcontentloaded',
  })
  const trigger = page.getByRole('button', {
    name: 'Future update policy',
    exact: true,
  })
  await trigger.click({ timeout: 30000 })
  const panel = page.locator('[data-sync-policy-content]')
  await expect(panel.locator('[data-link-local=address]')).toBeVisible({
    timeout: 30000,
  })
  await expect(panel.locator('[data-link-local=coordinates]')).toHaveCount(0)
  await expect(panel.getByText('Default policy', { exact: true })).toBeVisible()
  const box = await trigger.boundingBox()
  expect((await panel.boundingBox()).y).toBeGreaterThanOrEqual(box.y + box.height - 1)
  expect(await panel.evaluate(node => node.scrollTop)).toBe(0)
  await checkPolicyLayout(panel)
  await panel
    .locator('[data-policy-columns]')
    .getByRole('button', { name: 'SaanSeoi' })
    .hover()
  await expect(page.getByRole('tooltip')).toContainText(
    'Place details imported from SaanSeoi',
  )
  await panel.locator('h2').hover()
  await expect(page.getByRole('tooltip')).toBeHidden()
  await panel.getByRole('button', { name: 'Edit', exact: true }).click()
  await checkPolicyLayout(panel)
  const picker = panel.locator(
    '[data-policy-cell=community-address] [data-policy-action]',
  )
  await picker.click()
  await page.getByRole('option', { name: 'Update', exact: true }).click()
  await expect(picker).toHaveAttribute('data-policy-action', 'follow')
  await expect(
    panel.locator('[data-policy-cell=saanseoi-address] [data-policy-action]'),
  ).toHaveAttribute('data-policy-action', 'default')
  await panel.getByRole('button', { name: 'Cancel' }).click()
  await expect(panel.getByText('Default policy', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
})

test('a dirty Feature stages the policy without submitting or losing edits', async ({
  page,
}) => {
  test.setTimeout(100000)
  await page.setViewportSize({ width: 1680, height: 1020 })
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.route('**/setFeatureLocationSyncPolicy*', route => route.abort())
  await page.goto('/admin/features/elnBook00011#location', {
    waitUntil: 'domcontentloaded',
  })
  await page
    .getByRole('button', { name: 'Edit', exact: true })
    .click({ timeout: 30000 })
  const number = page.getByPlaceholder('25', { exact: true }).first()
  await number.fill('12')
  const trigger = page.getByRole('button', { name: 'Future update policy' })
  const panel = page.locator('[data-sync-policy-content]')
  await trigger.click()
  const edit = panel.getByRole('button', { name: 'Edit', exact: true })
  await edit.click()
  const cell = panel.locator(
    '[data-policy-cell=community-address] [data-policy-action]',
  )
  const action =
    (await cell.getAttribute('data-policy-action')) === 'review' ? 'follow' : 'review'
  await cell.click()
  await page
    .getByRole('option', {
      name: action === 'follow' ? 'Update' : 'Review',
      exact: true,
    })
    .click()
  await panel.getByRole('button', { name: 'Apply to draft' }).click()
  await expect(panel).toBeHidden()
  await expect(number).toHaveValue('12')
  await trigger.click()
  await edit.click()
  await expect(cell).toHaveAttribute('data-policy-action', action)
  await page.keyboard.press('Escape')
})

test('390px link editor isolates source choices, saves sparse rules and resets to live defaults', async ({
  page,
}) => {
  test.setTimeout(90000)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/src/lib/api/location.remote.ts*', route =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
 let custom={}
 export async function getFeatureLocationSyncPolicy(){return {canEdit:true,link:{custom,version:'v1',customized:['address']},source:document.body.dataset.source || 'default',policy:{version:1,coordinates:{mode:'withinDistance',maxMetres:25},address:'review',unit:'review',establishment:'review',relocation:'fixed',sameSources:true}}}
 export async function setFeatureLocationSyncPolicy(input){custom=input.custom;document.body.dataset.saved=JSON.stringify(input)}
 `,
    }),
  )
  await page.route('**/__policy.html', route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><script>globalThis.__sveltekit_dev={env:{}}</script></head><body class="bits-theme"><form id="app"></form><script type="module" src="/src/tests/fixtures/featureSyncPolicyCheck.ts"></script></body></html>',
    }),
  )
  await page.goto('/__policy.html')
  const trigger = page.getByRole('button', { name: 'Future update policy' })
  const panel = page.locator('[data-sync-policy-content]')
  await trigger.click({ timeout: 45000 })
  const edit = panel.getByRole('button', { name: 'Edit', exact: true })
  const level = panel.locator('[data-sync-policy-source]')
  await expect(level).toHaveText('Hype default')
  await expect(level.locator('svg')).toHaveCount(0)
  const headers = panel.locator('[data-policy-columns]')
  const source = headers.getByRole('button', { name: 'SaanSeoi' })
  const community = headers.getByRole('button', { name: 'Community' })
  const tip = page.getByRole('tooltip')
  await source.press('Enter')
  await expect(tip).toContainText('Place details imported from SaanSeoi')
  await page.keyboard.press('Escape')
  await expect(tip).toBeHidden()
  await community.tap()
  await expect(tip).toContainText('Edits and corrections')
  await community.tap()
  await expect(tip).toBeHidden()
  await expect(source).toHaveText('SaanSeoi imports')
  await expect(source.locator('span')).toHaveCSS('mask-image', /saanseoi\.svg/)
  await expect(
    panel.getByRole('button', { name: 'Help · Future update policy' }),
  ).toHaveCount(0)
  const help = panel.locator('[data-policy-help]')
  await expect(help).toHaveCount(2)
  await expect(panel.getByText('Accept a newly matched address')).toHaveCount(0)
  for (const button of await help.all()) {
    const text = page.locator(`[id="${await button.getAttribute('aria-controls')}"]`)
    await expect(text).toBeHidden()
    await button.press('Enter')
    await expect(text).toBeVisible()
    await button.press('Space')
    await expect(text).toBeHidden()
  }
  await checkPolicyLayout(panel)
  await edit.click()
  await checkPolicyLayout(panel)
  await help.first().tap()
  await expect(panel.getByText(/Other update rules still apply/)).toBeVisible()
  await help.first().tap()
  await expect(panel.getByText(/Other update rules still apply/)).toBeHidden()
  const address = panel.locator(
    '[data-policy-cell=community-address] [data-policy-action]',
  )
  const marker = panel.locator(
    '[data-policy-cell=saanseoi-coordinates] [data-policy-action]',
  )
  await expect(address).toHaveText(/Default\s*Review/)
  await expect(marker).toHaveText(/Default\s*Update ≤ 25 m/)
  expect(await panel.evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(
    true,
  )
  await address.press('Enter')
  const options = page.getByRole('option')
  await expect(options).toHaveText([
    /Default\s*Review/,
    'Update',
    'Replace',
    'Review',
    'Ignore',
  ])
  for (const item of await options.all())
    await expect(item.locator('svg').first()).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(address).toHaveAttribute('data-policy-action', 'follow')
  await expect(address).toBeFocused()
  await address.tap()
  await page.getByRole('option', { name: 'Replace', exact: true }).tap()
  await expect(address).toHaveAttribute('data-policy-action', 'replace')
  await marker.tap()
  await expect(options.first()).toHaveText(/Default\s*Update ≤ 25 m/)
  await page.getByRole('option', { name: 'Update within limit' }).tap()
  await expect(panel.getByRole('spinbutton')).toHaveValue('25')
  await expect(panel.getByRole('switch')).toHaveCount(2)
  for (const origin of ['community', 'saanseoi']) {
    const cell = panel.locator(`[data-policy-cell=${origin}-acceptMissing]`)
    const toggle = cell.getByRole('switch')
    const reset = cell.getByRole('button')
    await expect(cell).toHaveText('No')
    await expect(reset).toHaveCount(0)
    await toggle.click()
    await expect(cell).toHaveText('Yes')
    await expect(reset).toBeVisible()
    await toggle.press('Space')
    await expect(cell).toHaveText('No')
    await expect(reset).toBeVisible()
    await reset.click()
    await expect(reset).toHaveCount(0)
    await expect(toggle).not.toBeChecked()
    if (origin === 'community') await toggle.click()
  }
  await panel.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(panel).toBeHidden()
  expect(JSON.parse(await page.locator('body').getAttribute('data-saved'))).toEqual({
    featureId: 'fixture',
    version: 'v1',
    custom: {
      community: { address: 'replace', acceptMissing: true },
      saanseoi: { coordinates: { mode: 'withinDistance', maxMetres: 25 } },
    },
  })
  await trigger.click()
  await expect(panel.getByText('Custom policy', { exact: true })).toBeVisible()
  await expect(level).toHaveText('Hype default')
  expect(await panel.evaluate(node => node.scrollTop)).toBe(0)
  await edit.click()
  await address.click()
  await options.first().click()
  await expect(address).toHaveAttribute('data-policy-action', 'default')
  await expect(address).toHaveText(/Default\s*Review/)
  await panel.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(panel).toBeHidden()
  expect(
    JSON.parse(await page.locator('body').getAttribute('data-saved')).custom.community,
  ).toEqual({ acceptMissing: true })

  await page.setViewportSize({ width: 1440, height: 1000 })
  for (const [source, label] of [
    ['organisation', 'Organisation default'],
    ['project', 'Project default'],
  ]) {
    await page.evaluate(value => (document.body.dataset.source = value), source)
    await trigger.click()
    await expect(level).toHaveText(label)
    await expect(level.locator('svg')).toHaveCount(1)
    const title = panel.locator('h2')
    await expect(title).toHaveText('Custom policy')
    const box = await title.boundingBox()
    const badge = await level.boundingBox()
    expect(badge.x).toBeGreaterThan(box.x + box.width)
    expect(badge.y).toBeLessThan(box.y + box.height)
    await page.keyboard.press('Escape')
    await expect(panel).toBeHidden()
  }
})
