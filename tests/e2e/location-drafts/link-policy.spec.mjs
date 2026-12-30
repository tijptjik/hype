import { expect, test } from '@playwright/test'

test.use({ hasTouch: true })

// Check the overlapping pixels, since an obscured portal still passes toBeVisible.
async function checkTooltipStack(tip) {
  await expect
    .poll(() =>
      tip.evaluate(node => {
        const panel = document
          .querySelector('[data-sync-policy-content]')
          ?.getBoundingClientRect()
        if (!panel) return false
        const rect = node.getBoundingClientRect()
        const left = Math.max(rect.left, panel.left)
        const right = Math.min(rect.right, panel.right)
        const top = Math.max(rect.top, panel.top)
        const bottom = Math.min(rect.bottom, panel.bottom)
        return (
          right > left &&
          bottom > top &&
          node.contains(
            document.elementFromPoint((left + right) / 2, (top + bottom) / 2),
          )
        )
      }),
    )
    .toBe(true)
}

async function checkPolicyLayout(panel) {
  const footer = panel.locator('footer')
  if (await footer.count()) {
    const imbalance = await footer.evaluate(node => {
      const button = node.querySelector('button').getBoundingClientRect()
      const rect = node.getBoundingClientRect()
      return (
        button.top -
        rect.top -
        (rect.bottom - button.bottom) -
        parseFloat(getComputedStyle(node.parentElement).paddingBottom)
      )
    })
    expect(Math.abs(imbalance)).toBeLessThanOrEqual(1)
  }
  await expect(
    panel.getByRole('heading', { name: 'How should we handle updates?' }),
  ).toBeVisible()
  await expect(panel.locator('h3')).toHaveCSS('text-align', 'center')
  await expect(
    panel.locator('[data-sync-policy-group], [data-policy-help]'),
  ).toHaveCount(0)
  await expect(panel.locator('[data-policy-label]')).toHaveCount(5)
  const actions = panel.locator('[data-policy-actions] dt')
  await expect(actions).toHaveText(['Replace', 'Update', 'Review', 'Ignore'])
  await expect(actions.locator('svg')).toHaveCount(4)
  const descriptions = panel.locator('[data-policy-actions] dd')
  await expect(descriptions).toHaveCount(4)
  await expect(descriptions.first()).toHaveText(
    'Apply changes and clear affected overrides.',
  )
  await expect(descriptions.first().locator('strong')).toHaveText(
    'and clear affected overrides',
  )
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
  await expect(panel.locator('[data-sync-policy-shared]').last()).toHaveCSS(
    'border-bottom-width',
    '0px',
  )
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
  const header = panel
    .locator('[data-policy-columns]')
    .getByRole('button', { name: 'SaanSeoi', exact: true })
  await header.scrollIntoViewIfNeeded()
  await panel.locator('h2').hover()
  await header.hover()
  await expect(page.getByRole('tooltip')).toContainText(
    'Place details imported from SaanSeoi',
  )
  await checkTooltipStack(page.getByRole('tooltip'))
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
 import { DEFAULT_PROJECT_LOCATION_POLICY } from '/src/lib/locations/model.ts'
 let custom={}
 export async function getFeatureLocationSyncPolicy(){return {canEdit:true,link:{custom:document.body.dataset.defaults ? {} : custom,version:'v1',customized:['address']},source:document.body.dataset.source || 'default',policy:document.body.dataset.defaults ? DEFAULT_PROJECT_LOCATION_POLICY : {version:1,coordinates:{mode:'withinDistance',maxMetres:25},address:'review',unit:'review',establishment:'review',relocation:'fixed',sameSources:true}}}
 export async function setFeatureLocationSyncPolicy(input){custom=input.custom;document.body.dataset.saved=JSON.stringify(input)}
 `,
    }),
  )
  await page.route('**/__policy.html*', route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><script>globalThis.__sveltekit_dev={env:{}}</script></head><body class="bits-theme"><form id="app"></form><script type="module" src="/src/tests/fixtures/featureSyncPolicyCheck.ts"></script></body></html>',
    }),
  )
  await page.goto('/__policy.html?refresh')
  const pending = page.getByRole('button', { name: 'Future update policy' })
  await expect(pending).toBeDisabled({ timeout: 30000 })
  await page.getByRole('button', { name: 'Finish refresh' }).click()
  await pending.click()
  await expect(page.getByText(/settings changed in another session/i)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeDisabled()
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
  await page.keyboard.press('Tab')
  await source.focus()
  await expect(source).toBeFocused()
  await expect(tip).toContainText('Place details imported from SaanSeoi')
  await checkTooltipStack(tip)
  await page.keyboard.press('Escape')
  await expect(tip).toBeHidden()
  await community.tap()
  await expect(tip).toContainText('Edits and corrections')
  await checkTooltipStack(tip)
  await community.tap()
  await expect(tip).toBeHidden()
  await expect(source).toHaveText('SaanSeoi')
  await expect(community).toHaveText('Community')
  await expect(source.locator('span')).toHaveCSS('mask-image', /saanseoi\.svg/)
  await expect(
    panel.getByRole('button', { name: 'Help · Future update policy' }),
  ).toHaveCount(0)
  await expect(
    panel.getByText(
      /Fill empty sections|Business or venue moves|Accept a newly matched address/,
    ),
  ).toHaveCount(0)
  await checkPolicyLayout(panel)
  await edit.click()
  await checkPolicyLayout(panel)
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
    'Replace',
    'Update',
    'Review',
    'Ignore',
  ])
  for (const item of await options.all())
    await expect(item.locator('svg').first()).toBeVisible()
  await page.keyboard.press('ArrowDown')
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
  await expect(panel.getByRole('switch')).toHaveCount(0)
  await panel.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(panel).toBeHidden()
  expect(JSON.parse(await page.locator('body').getAttribute('data-saved'))).toEqual({
    featureId: 'fixture',
    version: 'v1',
    custom: {
      community: { address: 'replace' },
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
  ).toBeUndefined()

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
  await page.evaluate(() => {
    document.body.dataset.defaults = 'true'
    delete document.body.dataset.source
  })
  await trigger.click()
  await edit.click()
  for (const key of [
    'establishment',
    'address',
    'unit',
    'coordinates',
    'communications',
  ]) {
    for (const origin of ['saanseoi', 'community']) {
      const expected =
        origin === 'saanseoi'
          ? key === 'communications'
            ? 'Update'
            : 'Review'
          : key === 'communications'
            ? 'Replace'
            : 'Update'
      const picker = panel.locator(
        `[data-policy-cell=${origin}-${key}] [data-policy-action]`,
      )
      await expect(picker).toHaveAttribute('data-policy-action', 'default')
      await expect(picker).toHaveText(new RegExp('Default\\s*' + expected))
    }
  }
})

test('policy actions retain contrast and edit geometry across themes and widths', async ({
  page,
}) => {
  test.setTimeout(110000)
  await page.route('**/src/lib/api/location.remote.ts*', route =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
 import {DEFAULT_PROJECT_LOCATION_POLICY} from '/src/lib/locations/model.ts'
 export async function getFeatureLocationSyncPolicy(){return {canEdit:true,source:'default',link:{custom:{community:{address:'fixed'}},version:'v1',customized:[]},policy:{...DEFAULT_PROJECT_LOCATION_POLICY,coordinates:{mode:'withinDistance',maxMetres:25}}}}
 export async function setFeatureLocationSyncPolicy(){throw Error('Read-only fixture')}
 `,
    }),
  )
  const panel = page.locator('[data-sync-policy-content]')
  const bounds = () =>
    panel.evaluate(root =>
      [
        root,
        ...root.querySelectorAll(
          'h2,h3,[data-policy-columns],[data-sync-policy-shared],footer',
        ),
      ].map(node => {
        const { x, y, width, height } = node.getBoundingClientRect()
        return [x, y, width, height]
      }),
    )
  for (const [width, theme] of [
    [1440, 'hype-light'],
    [390, 'hype-dark'],
  ]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1160 })
    for (const fixture of ['featureSyncPolicyCheck', 'locationSourcePolicyCheck']) {
      const url = '/__' + fixture + width + '.html'
      await page.route('**' + url, route =>
        route.fulfill({
          contentType: 'text/html',
          body: `<html lang="en" data-theme="${theme}"><head><meta name="viewport" content="width=device-width,initial-scale=1"><script>globalThis.__sveltekit_dev={env:{}}</script></head><body class="bits-theme"><div id="app"></div><script type="module" src="/src/tests/fixtures/${fixture}.ts"></script></body></html>`,
        }),
      )
      await page.goto(url)
      if (fixture === 'featureSyncPolicyCheck') {
        await page
          .getByRole('button', { name: 'Future update policy' })
          .click({ timeout: 45000 })
        const edit = panel.getByRole('button', { name: 'Edit', exact: true })
        await expect(edit).toBeVisible()
        await page.evaluate(() => document.fonts.ready)
        const before = await bounds()
        await edit.click()
        await expect(panel.locator('[data-policy-action]')).toHaveCount(10)
        const after = await bounds()
        console.log(theme, width, JSON.stringify({ before, after }))
        expect(after).toEqual(before)
        await expect(
          panel.locator(
            '[data-policy-cell=community-address] [data-policy-mode=fixed]',
          ),
        ).toBeVisible()
        await panel
          .locator('[data-policy-cell=saanseoi-address] [data-policy-action]')
          .click()
        await expect(
          page.getByRole('option').first().locator('[data-policy-mode=review]'),
        ).toBeVisible()
      } else {
        await page.locator('#place-address').click({ timeout: 45000 })
      }
      await expect(page.getByRole('option').last()).toBeVisible()
      const palette = await page.locator('[data-policy-mode]').evaluateAll(nodes => {
        const values = {}
        const rgb = value =>
          value
            .match(/[\d.]+/g)
            .slice(0, 3)
            .map(Number)
        const lum = value =>
          rgb(value).reduce(
            (sum, v, i) =>
              sum +
              [0.2126, 0.7152, 0.0722][i] *
                (v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4),
            0,
          )
        for (const node of nodes) {
          const mode = node.dataset.policyMode
          const color = getComputedStyle(node).color
          const bg = getComputedStyle(node).getPropertyValue('--color-panel').trim()
          const probe = document.createElement('span')
          probe.style.color = bg
          node.append(probe)
          const background = lum(getComputedStyle(probe).color)
          probe.remove()
          const foreground = lum(color)
          const ratio =
            (Math.max(background, foreground) + 0.05) /
            (Math.min(background, foreground) + 0.05)
          if (
            ratio < 4.5 ||
            getComputedStyle(node.querySelector('svg')).color !== color ||
            (values[mode] && values[mode] !== color)
          )
            throw Error(JSON.stringify({ mode, color, background, ratio }))
          values[mode] = color
        }
        return values
      })
      console.log(theme, fixture, palette)
      expect(
        new Set(['replace', 'follow', 'review', 'fixed'].map(mode => palette[mode]))
          .size,
      ).toBe(4)
      await page.keyboard.press('Escape')
      if (fixture === 'locationSourcePolicyCheck') {
        await page.getByRole('button', { name: 'Toggle editing' }).click()
        await expect(page.locator('[data-policy-mode]')).toHaveCount(10)
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      ).toBe(true)
    }
  }
})

test('Bookazine keeps the structured editors when Unit is removed and previews a shared reset without saving', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.setViewportSize({ width: 1920, height: 1280 })
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 45000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/features/elnBook00009#location', {
    waitUntil: 'domcontentloaded',
  })
  await page
    .getByRole('button', { name: 'Edit', exact: true })
    .click({ timeout: 35000 })
  const unit = page.locator('#address-en-unitExpression:visible').first()
  await expect(unit).toHaveValue('G07', { timeout: 30000 })
  const display = page
    .locator('[data-location-groups] textarea[aria-label="Display address"]')
    .first()
  const initial = await display.inputValue()
  const address = page.locator('[data-address-section]:visible').first()
  const components = address.locator(
    '[data-address-editor=buildingName], [data-address-editor=blockExpression], [data-address-editor=streetName], [data-address-editor=buildingNumberExpression]',
  )
  const values = () =>
    components.locator('input').evaluateAll(nodes => nodes.map(node => node.value))
  await expect(components.first()).toBeVisible()
  const before = await values()
  for (const action of ['Clear', 'Remove']) {
    await page
      .getByRole('button', { name: action + ': Unit', exact: true })
      .press('Enter')
    await expect(address.locator('[data-address-onboarding]')).toHaveCount(0)
  }
  await expect(unit).toHaveCount(0)
  expect(await values()).toEqual(before)
  await expect(display).toHaveValue(initial.replace(/^Shop G07, /, ''))
  const reset = page.locator('[data-restore=location]:visible').first()
  await reset.click()
  await expect(reset).toHaveAttribute('aria-pressed', 'true')
  const toolbar = page.locator('[data-linked-fields-toolbar]:visible').first()
  await toolbar.getByRole('button', { name: 'Sections', exact: true }).click()
  await toolbar.getByRole('button', { name: 'Local overrides' }).click()
  await expect(page.locator('[data-position-part=location]:visible')).toHaveCount(0)
  await expect(page.locator('[data-address-group]:visible')).toHaveCount(0)
  await toolbar.getByRole('button', { name: 'Shared', exact: true }).click()
  await expect(reset).toBeVisible()
  await expect(address.locator('[data-address-onboarding]')).toHaveCount(0)
  await toolbar.getByRole('button', { name: 'Shared', exact: true }).click()
  await reset.click()
  await expect(display).toHaveValue(initial.replace(/^Shop G07, /, ''))
  await page.getByRole('button', { name: 'Reset', exact: true }).click()
  await expect(unit).toHaveValue('G07')
  await expect(display).toHaveValue(initial)
})
