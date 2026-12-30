// TESTS
import { test, expect } from '@playwright/test'

for (const width of [1800, 390]) {
  test('The Bee Sting roles in a ' + width + 'px panel', async ({ page }) => {
    test.setTimeout(90000)
    // The admin shell blocks viewports below 1200px. Exercise a narrow Fields panel inside it.
    await page.setViewportSize({ width: 1800, height: 1000 })
    await page.goto('/admin')
    await expect(page).toHaveURL(/\/admin\/features/)
    expect(
      (await (await page.request.get('/api/auth/get-session')).json()).user.id,
    ).toBe('hype-local-agent-admin')
    await page.goto('/admin/features/elnBook00009#fields')
    const people = page.getByRole('region', { name: 'People', exact: true })
    await expect(people.getByText('Paul Murray', { exact: true })).toBeVisible({
      timeout: 45000,
    })
    await expect(people.getByText(/^Dr\.? Moonyoung Hong$/)).toBeVisible()
    await expect(people.getByText('Select a name to read their bio.')).toBeVisible()
    const fields = page.locator('[data-facet-id=fields]:visible')
    const toggles = fields
      .locator('.bits-feature-section-header')
      .getByRole('button', { name: 'Multilingual', exact: true })
    await expect(toggles).toHaveCount(2)
    await expect(fields.locator('[data-locale-toolbar]')).toHaveCount(0)
    const roles = people.locator('article')
    await expect(roles).toHaveCount(2)
    if (width < 1200)
      await people.evaluate((node, size) => {
        node.style.width = size + 'px'
      }, width)
    await people.scrollIntoViewIfNeeded()
    const sizes = await roles.evaluateAll(items =>
      items.map(item => {
        const { x, y, width } = item.getBoundingClientRect()
        return {
          x,
          y,
          width,
          parent: item.parentElement!.clientWidth,
          overflow: item.scrollWidth - item.clientWidth,
        }
      }),
    )
    for (const size of sizes) {
      expect(size.overflow).toBeLessThanOrEqual(1)
      expect(size.width).toBeLessThanOrEqual(size.parent + 1)
    }
    if (width > 640) {
      expect(sizes[0].y).toBe(sizes[1].y)
      expect(sizes[1].x - sizes[0].x).toBeLessThan(sizes[0].width + 5)
    } else expect(sizes[0].x).toBe(sizes[1].x)
    await page.screenshot({ path: test.info().outputPath('people-' + width + '.png') })
    const profile = people.getByRole('link', {
      name: /Open shared profile for Paul Murray/,
    })
    await expect(profile).toHaveAttribute(
      'href',
      '/admin/people/eln-author-elnBook00009',
    )
    await expect(profile).not.toHaveAttribute('target', '_blank')
    const documentRoot = await page.locator('html').elementHandle()
    await profile.click()
    await expect(
      page.locator('[data-person-viewer="eln-author-elnBook00009"]'),
    ).toBeVisible({ timeout: 30000 })
    expect(await documentRoot?.evaluate(node => node.isConnected)).toBe(true)
    await page.goBack()
    await expect(
      people.getByRole('button', { name: 'Paul Murray', exact: true }),
    ).toHaveAttribute('aria-expanded', 'false')
    const authorDot = people
      .getByRole('group', { name: /^Author/ })
      .first()
      .locator('[data-appearance-override]')
    await expect(authorDot).toHaveCount(0)
    const performer = people.getByRole('button', { name: /^Dr\.? Moonyoung Hong$/ })
    const group = people.getByRole('group', { name: /^Performer/ }).first()
    await expect(group.locator('[data-appearance-override]')).toHaveCount(1)
    await performer.press('Enter')
    await expect(group.locator('[data-appearance-field=name]')).toHaveCount(0)
    const original = group.locator('[data-original-field="Title and name"]')
    await original.focus()
    await expect(
      page.locator('[data-provider-tooltip] [data-provider-value]'),
    ).toHaveText('Dr. Moonyoung Hong')
    await original.press('Escape')
    await expect(
      people.getByRole('button', { name: /^(Reset|Remove|Change|Save)/ }),
    ).toHaveCount(0)
    await expect(group.locator('[data-appearance-field=bio]')).toHaveCount(1)
    await toggles.first().click()
    await expect(authorDot).toHaveCount(1)
    await expect(
      group.locator('[data-appearance-field=bio][lang=zh-hant]'),
    ).toContainText('洪文榮博士')
    await expect(
      group.locator('[data-appearance-field=bio][lang=zh-hans]'),
    ).toContainText('洪文荣博士')
    await expect(group.getByText('Changed', { exact: true })).toHaveCount(0)
    await expect(toggles.last()).toHaveAttribute('aria-expanded', 'true')
    await expect(
      fields.locator('.bits-feature-section-header [data-locale-toolbar]'),
    ).toHaveCount(2)
    await toggles.last().click()
    await expect(authorDot).toHaveCount(0)
    await expect(toggles.first()).toHaveAttribute('aria-expanded', 'false')
  })
}

test('legacy profile links open the dedicated authorized profile and edits cancel', async ({
  page,
}) => {
  test.setTimeout(180000)
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/admin\/features/)
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/people?project=vGBvWfSZNELM&person=eln-author-elnBook00009')
  await expect(page).toHaveURL(/\/admin\/people\/eln-author-elnBook00009$/, {
    timeout: 60000,
  })
  const profile = page.locator('[data-person-viewer="eln-author-elnBook00009"]')
  await expect(profile.getByRole('heading', { name: 'Paul Murray' })).toBeVisible({
    timeout: 60000,
  })
  const toolbar = profile.locator('[data-locale-toolbar]')
  const english = toolbar.locator('[data-locale=en]')
  const bio = profile.locator('[data-appearance-field=bio][lang=en] p')
  await expect(toolbar.locator('[data-locale]')).toHaveText(['EN'])
  await expect(english).toBeVisible()
  await expect(bio).toBeVisible()
  const imageBox = (await profile
    .getByRole('img', { name: 'Paul Murray' })
    .boundingBox())!
  const gap = (await bio.boundingBox())!.x - imageBox.x - imageBox.width
  expect(gap).toBeGreaterThan(19)
  expect(gap).toBeLessThan(29)
  await page.getByRole('button', { name: 'Edit', exact: true }).first().click()
  await expect(profile.getByText(/Project images|Private email/)).toHaveCount(0)
  await expect(profile.locator('input[type=email]')).toHaveCount(0)
  const biography = profile.locator('[data-profile-field=description]')
  const links = profile.getByText('Links and socials', { exact: true })
  await expect(biography).toBeVisible()
  await expect(links).toBeVisible()
  expect((await biography.boundingBox())!.y).toBeLessThan(
    (await links.boundingBox())!.y,
  )
  const title = profile.locator('[data-profile-field=name]')
  const portrait = profile.getByRole('button', { name: 'Choose or paste a portrait' })
  const multilingual = profile.getByRole('button', { name: 'Multilingual' })
  const contributor = profile.getByText('Contributed by', { exact: false })
  expect((await multilingual.boundingBox())!.x).toBeLessThan(
    (await contributor.boundingBox())!.x,
  )
  await multilingual.click()
  await expect(toolbar.locator('[data-locale]')).toHaveText(['EN'])
  const photo = (await portrait.boundingBox())!
  expect((await title.boundingBox())!.y - photo.y - photo.height).toBeLessThan(36)
  await multilingual.click()
  await profile.getByRole('button', { name: 'Name', exact: true }).click()
  await profile
    .getByRole('textbox', { name: 'Name', exact: true })
    .fill('Unsaved local edit')
  await expect(
    page.getByRole('button', { name: 'Save', exact: true }).first(),
  ).toBeEnabled()
  await page.getByRole('button', { name: 'Reset', exact: true }).first().click()
  await page.getByRole('button', { name: 'Cancel', exact: true }).first().click()
  await expect(profile.getByRole('heading', { name: 'Paul Murray' })).toBeVisible()
  await expect(profile.getByText('Unsaved local edit')).toHaveCount(0)
  // Stub only the command result so the toast test cannot change the local profile.
  await page.route('**/_app/remote/*/savePerson', route =>
    route.fulfill({
      json: {
        type: 'result',
        data: JSON.stringify([{ _: 1 }, 'eln-author-elnBook00009']),
      },
    }),
  )
  await page.getByRole('button', { name: 'Edit', exact: true }).first().click()
  await profile.getByRole('button', { name: 'Name', exact: true }).click()
  await profile.getByRole('textbox', { name: 'Name', exact: true }).fill('Toast check')
  await page.getByRole('button', { name: 'Save', exact: true }).first().click()
  await expect(
    page.locator('[data-sonner-toast]').getByText('Profile saved'),
  ).toBeVisible()
  await expect(profile.getByText('Profile saved')).toHaveCount(0)
})

test('shared performer has a portrait, directory breadcrumb and linked read-only appearances', async ({
  page,
}) => {
  expect((await page.goto('/admin'))?.ok()).toBe(true)
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/people/eln-reader-elnBook00009')
  await expect(
    page.getByRole('link', { name: 'People', exact: true }).first(),
  ).toHaveAttribute('href', '/admin/people')
  const profile = page.locator('[data-person-viewer]')
  await expect(
    profile.getByRole('img', { name: /Moonyoung Hong/ }).first(),
  ).toHaveJSProperty('complete', true)
  await expect
    .poll(() =>
      profile
        .locator('img')
        .first()
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(0)
  await expect(profile.locator('a[href^="/admin/layers/"]')).toHaveCount(0)
  await expect(profile.getByText('Performer', { exact: true })).toBeVisible()
  await expect(profile.getByRole('link', { name: /The Bee Sting/ })).toHaveAttribute(
    'href',
    '/admin/features/elnBook00009#fields',
  )
  await expect(
    profile.getByText(/Event listing|Choose a listing|layer-vli8/),
  ).toHaveCount(0)
})

test('contributor policy, real cover and a name-only feature credit', async ({
  page,
}) => {
  test.setTimeout(180000)
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/admin\/features/)
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/people/eln-reader-elnBook00011')
  const profile = page.locator('[data-person-viewer]')
  await expect(profile.getByText('Contributed by', { exact: false })).toBeVisible({
    timeout: 60000,
  })
  await expect(profile.getByText('EU National Institutes for Culture')).toBeVisible()
  const chips = profile.locator('[data-locale-toolbar] [data-locale]')
  const labels = ['EN', '繁中', '简中']
  await expect(chips).toHaveText(labels)
  const names = profile.locator('[data-appearance-field=name]:not([inert] *)')
  await expect(names).toHaveCount(2)
  await chips.first().click()
  await expect(chips.first()).toHaveAttribute('aria-pressed', 'false')
  await expect(names).toHaveCount(2)
  await chips.nth(1).click()
  await expect(names).toHaveCount(1)
  await chips.nth(1).click()
  await chips.first().click()
  await expect(names).toHaveCount(2)
  await page.screenshot({ path: test.info().outputPath('profile-locales.png') })
  const lock = profile.getByRole('button', { name: /Anyone who can edit a project/ })
  await lock.hover()
  const tooltip = page.getByRole('tooltip').filter({ hasText: /Anyone who can edit/ })
  await expect(tooltip).toBeVisible()
  await lock.click()
  await expect(profile.locator('[popover]')).toHaveCount(0)
  await page.mouse.move(0, 0)
  await lock.press('Tab')
  await page.keyboard.press('Shift+Tab')
  await expect(lock).toBeFocused()
  await expect(tooltip).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Edit', exact: true }).first().click()
  await profile.getByRole('button', { name: 'Multilingual' }).click()
  await expect(chips).toHaveText(labels)
  await page.getByRole('button', { name: 'Cancel', exact: true }).first().click()
  await expect(chips).toHaveText(labels)
  await expect(names).toHaveCount(2)
  const cover = profile.locator('a[href="/admin/features/elnBook00011#fields"] img')
  await cover.scrollIntoViewIfNeeded()
  const columns = await cover.evaluate(
    img => getComputedStyle(img.closest('ul')!).gridTemplateColumns.split(' ').length,
  )
  expect(columns).toBe(4)
  await expect(cover).toBeVisible()
  await expect
    .poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0)
  await page.goto('/admin/features/eln2027BookCZ#fields')
  const people = page.getByRole('region', { name: 'People', exact: true })
  const name = 'Tereza Veverka Novická'
  await expect(people.getByText(name, { exact: true })).toBeVisible({ timeout: 45000 })
  await expect(people.getByRole('button', { name, exact: true })).toHaveCount(0)
  await expect(
    people.getByRole('link', { name: 'Open shared profile for ' + name }),
  ).toBeVisible()
})

test('admins can stage and discard the People permission', async ({ page }) => {
  test.setTimeout(90000)
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/admin\/features/)
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/organisations/eunic#advanced')
  const control = page.getByLabel('Permit others to edit our contributed people', {
    exact: true,
  })
  await expect(control).toBeVisible({ timeout: 30000 })
  await expect(control).toHaveAttribute('aria-checked', 'true')
  await page.getByRole('button', { name: 'Edit', exact: true }).first().click()
  await control.click()
  await expect(control).toHaveAttribute('aria-checked', 'false')
  await expect(
    page.getByRole('button', { name: 'Save', exact: true }).first(),
  ).toBeEnabled()
  await page.getByRole('button', { name: 'Reset', exact: true }).first().click()
  await expect(control).toHaveAttribute('aria-checked', 'true')
})
