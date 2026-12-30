// TESTS
import { expect, test } from '@playwright/test'

for (const person of [true, false]) {
  test((person ? 'Person' : 'Feature') + ' multilingual motion', async ({ page }) => {
    test.setTimeout(240000)
    await page.setViewportSize({ width: 1800, height: 1000 })
    await page.goto('/admin')
    await expect(page).toHaveURL(/\/admin\/features/)
    expect(
      (await (await page.request.get('/api/auth/get-session')).json()).user.id,
    ).toBe('hype-local-agent-admin')
    await page.goto(
      person
        ? '/admin/people/eln-reader-elnBook00011'
        : '/admin/features/elnBook00009#core',
    )
    const root = page
      .locator(
        person ? '[data-person-viewer]' : '[data-feature-profile-editor]:visible',
      )
      .first()
    const toggle = root.getByRole('button', { name: 'Multilingual', exact: true })
    await expect(toggle).toBeVisible({ timeout: 60000 })
    for (const edit of [false, true]) {
      if (edit)
        await page.getByRole('button', { name: 'Edit', exact: true }).first().click()
      for (const width of [1250, 600]) {
        await root.evaluate((el, w) => (el.style.width = w + 'px'), width)
        await toggle.scrollIntoViewIfNeeded()
        for (const reduced of width === 600 ? [false, true] : [false]) {
          await page.emulateMedia({
            reducedMotion: reduced ? 'reduce' : 'no-preference',
          })
          await page.waitForTimeout(500)
          for (let pass = 0; pass < 2; pass++) {
            const report = await toggle.evaluate(async (button, person) => {
              const panel = button.closest(
                person ? '[data-person-viewer]' : '[data-feature-profile-editor]',
              )!
              const rows = Array.from(panel.querySelectorAll('[data-locale-row]'))
              const strip = () =>
                panel.querySelector('[data-locale-toolbar] [id$="-strip"]')
              const opening = button.getAttribute('aria-expanded') !== 'true'
              const sizes = () => rows.map(el => el.getBoundingClientRect().height)
              const before = sizes()
              // Capture native transitions even when Chrome coalesces frames under load.
              const durations = rows.map(() => 0)
              const starts: number[] = []
              const bar: number[] = []
              const record = () => {
                for (const animation of strip()?.getAnimations() ?? []) {
                  bar.push(Number(animation.effect?.getTiming().duration))
                }
                rows.forEach((row, index) => {
                  for (const animation of row.getAnimations()) {
                    if (
                      animation instanceof CSSTransition &&
                      animation.transitionProperty === 'grid-template-rows'
                    ) {
                      durations[index] = Number(animation.effect?.getTiming().duration)
                      if (animation.startTime != null)
                        starts.push(Number(animation.startTime))
                    }
                  }
                })
              }
              const ended = (event: Event) => {
                if (
                  !(event instanceof TransitionEvent) ||
                  event.propertyName !== 'grid-template-rows'
                )
                  return
                const i = rows.indexOf(event.target as Element)
                if (i >= 0) durations[i] = event.elapsedTime * 1000
              }
              panel.addEventListener('transitionend', ended)
              const observer = new MutationObserver(record)
              observer.observe(panel, {
                subtree: true,
                attributes: true,
                childList: true,
              })
              button.click()
              await new Promise(requestAnimationFrame)
              record()
              await new Promise(requestAnimationFrame)
              record()
              observer.disconnect()
              const sources = panel.querySelectorAll('[data-title-source]').length
              await Promise.allSettled(
                panel
                  .getAnimations({ subtree: true })
                  .filter(a => a.effect?.getTiming().iterations === 1)
                  .map(a => a.finished),
              )
              await new Promise(requestAnimationFrame)
              panel.removeEventListener('transitionend', ended)
              return {
                opening,
                before,
                after: sizes(),
                durations,
                bar: [...new Set(bar)],
                starts: [...new Set(starts)],
                sources,
              }
            }, person)
            console.log({ person, edit, width, reduced, ...report })
            expect(report.starts.length).toBeLessThanOrEqual(1)
            const changed = report.before.flatMap((height, i) =>
              height === report.after[i] ? [] : [i],
            )
            expect(changed.length).toBeGreaterThanOrEqual(2)
            for (const i of changed) {
              expect(report.opening ? report.before[i] : report.after[i]).toBe(0)
              expect(report.durations[i]).toBe(reduced ? 0 : 200)
            }
            expect(report.bar.some(ms => ms === 180)).toBe(!reduced)
            if (!person && !report.opening) expect(report.sources).toBeGreaterThan(1)
          }
        }
      }
    }
  })
}

test('single-language location title stays compact without saving', async ({
  page,
}) => {
  test.setTimeout(240000)
  await page.setViewportSize({ width: 1800, height: 1000 })
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/admin\/features/)
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  for (const id of ['elnBook00011', 'mFLy9h39PuC4', 'rx81h67xsLkz']) {
    await page.goto('/admin/features/' + id + '#core')
    const root = page.locator('[data-feature-profile-editor]:visible').first()
    const title = root.locator('[data-profile-field=title]')
    await expect(title).toBeVisible({ timeout: 60000 })
    const toggle = root.getByRole('button', { name: 'Multilingual', exact: true })
    if ((await toggle.getAttribute('aria-expanded')) === 'true') await toggle.click()
    const header = title.locator('[data-profile-field-header]')
    await expect(header.locator('[data-i18n-source-bar]')).toBeHidden()
    const measure = () =>
      title.evaluate(el => {
        const header = el.querySelector('[data-profile-field-header]')!
        const row = el.querySelector('[data-profile-locale]:not([inert])')!
        return [header, row, el].map(node => node.getBoundingClientRect().height)
      })
    await page.waitForTimeout(500)
    const alignment = () =>
      header.evaluate(el => {
        const label = el.querySelector('h3')!.getBoundingClientRect()
        const badge = el
          .querySelector('[data-title-source] > span > span')!
          .getBoundingClientRect()
        return [
          label.y,
          badge.y + badge.height / 2 - label.y - label.height / 2,
          badge.x - label.right,
        ]
      })
    // The initial profile map fits once, before the user enters Edit.
    const visual = page.locator('.bits-feature-editor__visual').first()
    const mapHeight = () => visual.evaluate(el => el.getBoundingClientRect().height)
    await expect
      .poll(
        async () => {
          const start = await mapHeight()
          await page.waitForTimeout(650)
          return start === (await mapHeight())
        },
        { timeout: 20000 },
      )
      .toBe(true)
    const initialMap = await mapHeight()
    const read = await measure()
    const offsets = await alignment()
    await page.getByRole('button', { name: 'Edit', exact: true }).first().click()
    const checkTitleActions = async (bulk = false) => {
      const group = header.locator('[data-title-source] > div')
      await expect(group).toHaveCSS('column-gap', '16px')
      const actions = group.locator('button, a')
      await expect(actions).toHaveCount(id === 'elnBook00011' || bulk ? 3 : 2)
      if (id === 'elnBook00011') {
        await expect(actions.first()).toHaveAccessibleName('Base name')
        await expect(actions.nth(1)).toHaveAccessibleName('Edit template')
        await expect(actions.last()).toHaveAccessibleName('Use custom')
      }
      await page.mouse.move(1, 1)
      for (const action of await actions.all()) {
        await expect(action.locator('svg')).toBeVisible()
        await expect(action).toHaveCSS('column-gap', '6px')
        await expect(action).toHaveCSS('text-transform', 'uppercase')
        await expect(action).toHaveCSS('text-decoration-line', 'none')
        await action.hover()
        await expect(action).toHaveCSS('text-decoration-line', 'underline')
        await page.mouse.move(1, 1)
        await action.focus()
        await page.keyboard.press('Tab')
        await page.keyboard.press('Shift+Tab')
        await expect(action).toBeFocused()
        await expect(action).toHaveCSS('text-decoration-line', 'underline')
        await action.blur()
      }
    }
    const link = header.getByRole('link', { name: 'Edit template' })
    if (id === 'elnBook00011') await expect(link).toBeVisible({ timeout: 20000 })
    await page.waitForTimeout(500)
    const before = await measure()
    console.log('read/edit', id, read, before, offsets, await alignment())
    console.log('map heights', initialMap, await mapHeight())
    expect(await alignment()).toEqual(offsets)
    expect(Math.abs(offsets[1])).toBeLessThanOrEqual(1)
    expect(offsets[2]).toBe(8)
    expect(before).toEqual(read)
    if (id === 'elnBook00011') {
      const custom = header.getByRole('button', { name: 'Use custom' })
      const restore = header.getByRole('button', { name: 'Use template' })
      await expect(link).toHaveAttribute('href', /template=eln-2027-books-v1/)
      await checkTitleActions()
      await custom.click()
      await expect(link).toHaveCount(0)
      await expect(custom).toHaveCount(0)
      const input = title.getByRole('textbox').first()
      await expect(input).toHaveValue(/visible/i)
      await input.fill('Unsaved check')
      await input.press('Enter')
      await expect(restore).toBeVisible()
      await header.getByRole('button', { name: 'Apply to all' }).click()
      await restore.click()
      await expect(link).toBeVisible()
      await expect(custom).toBeVisible()
      await expect(restore).toHaveCount(0)
      await expect(title.locator('[data-profile-locale]:not([inert])')).toContainText(
        /visible/i,
      )
      await expect(title).not.toContainText('Unsaved check')
    }
    console.log(id, before, await header.innerText())
    if (id !== 'rx81h67xsLkz') continue
    const actions = header.locator('[data-title-source] > div button')
    // Reloading a saved mixed record must not reinstate a previous bulk offer.
    await expect(title.getByRole('button', { name: 'Apply to all' })).toHaveCount(0)
    const customize = header.getByRole('button', { name: 'Use custom' })
    if (await customize.isVisible()) {
      await customize.click()
      await title.getByRole('textbox').first().press('Enter')
    }
    await expect(actions).toHaveText([/see location/i, /use location/i])
    const glyph = (action: typeof actions) => action.locator('svg').innerHTML()
    const linkGlyph = await glyph(actions.first())
    expect(linkGlyph).not.toEqual(await glyph(actions.last()))
    await checkTitleActions()
    await header.getByRole('button', { name: 'Use location' }).click()
    await expect(actions).toHaveText([/see location/i, /^custom$/i, /apply to all/i])
    await checkTitleActions(true)
    await customize.click()
    await title.getByRole('textbox').first().press('Enter')
    await expect(actions).toHaveText([/see location/i, /use location/i])
    await header.getByRole('button', { name: 'Use location' }).click()
    await page.waitForTimeout(500)
    const after = await measure()
    console.log(id, after, await header.innerText())
    expect(after).toEqual(before)
    console.log('map heights', initialMap, await mapHeight())
    expect(await alignment()).toEqual(offsets)
    // The first switch is local. Only the explicit follow-up restores sibling titles.
    await toggle.click()
    const rows = title.locator('[data-title-source]:visible')
    await expect(rows).toHaveCount(3)
    await expect(rows.nth(1)).toContainText(/custom/i)
    expect(
      await glyph(rows.nth(1).getByRole('button', { name: 'See location' })),
    ).toEqual(linkGlyph)
    await expect(rows.nth(2)).toContainText(/custom/i)
    const sources = title.locator('[data-profile-sources]')
    await expect(sources.first()).toBeVisible()
    const apply = title.getByRole('button', { name: 'Apply to all' })
    const checkBulkOrder = async (inverse: string) => {
      for (const width of [1280, 1800]) {
        await page.setViewportSize({ width, height: 1000 })
        await page.waitForTimeout(500)
        const reverse = rows.first().getByRole('button', { name: inverse })
        await expect(reverse).toBeVisible()
        const left = await reverse.boundingBox()
        const right = await apply.boundingBox()
        if (!left || !right) throw new Error('Missing title actions')
        expect(left.y).toEqual(right.y)
        expect(left.x + left.width).toBeLessThan(right.x)
        await expect(rows.first()).toHaveCSS('height', '28px')
      }
    }
    await expect(apply).toHaveCount(1)
    await checkBulkOrder('Use custom')
    await rows.first().getByRole('button', { name: 'Apply to all' }).click()
    await expect(apply).toHaveCount(0)
    await expect(rows.first().getByRole('button', { name: 'Use custom' })).toBeVisible()
    await expect(sources).toHaveCount(0)
    for (const row of await rows.all())
      await expect(row).toContainText(/from location/i)
    await expect(title).toContainText('Shopping Centre')
    await expect(title).toContainText('購物中心')
    await expect(title).toContainText('购物中心')
    await rows.first().getByRole('button', { name: 'Use custom' }).click()
    await expect(apply).toHaveCount(1)
    await expect(
      rows.first().getByRole('button', { name: 'Use location' }),
    ).toBeVisible()
    const customInput = title.getByRole('textbox').first()
    await customInput.fill('Keep this edited name')
    await customInput.press('Enter')
    await checkBulkOrder('Use location')
    await rows.first().getByRole('button', { name: 'Apply to all' }).click()
    await expect(apply).toHaveCount(0)
    await expect(title.getByRole('button', { name: 'Use location' })).toHaveCount(3)
    await expect(title).toContainText('Keep this edited name')
    await expect(title).toContainText('購物中心')
    await expect(title).toContainText('购物中心')
  }
})

test('title translation follows editable language overrides without saving', async ({
  page,
}) => {
  test.setTimeout(180000)
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/admin\/features/)
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/features/elnBook00011#core')
  const root = page.locator('[data-feature-profile-editor]:visible').first()
  const title = root.locator('[data-profile-field=title]')
  await expect(title).toBeVisible({ timeout: 60000 })
  await page.getByRole('button', { name: 'Edit', exact: true }).first().click()
  const toggle = root.getByRole('button', { name: 'Multilingual', exact: true })
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click()
  const row = title.locator('[data-title-source]:visible').first()
  const edit = row.getByRole('link', { name: 'Edit template' })
  await expect(edit).toHaveAttribute('title', 'Edit template', { timeout: 20000 })
  await expect(edit.locator('svg')).toBeVisible()
  const sources = title.locator('[data-profile-sources]')
  await expect(sources).toHaveCount(0)
  const base = row.getByRole('button', { name: 'Base name', exact: true })
  const authored = title.getByRole('textbox', { name: /Base name/ })
  // Compare every source, control and locale track relative to the title section.
  const geometry = () =>
    title.evaluate(element => {
      const origin = element.getBoundingClientRect()
      return Array.from(
        element.querySelectorAll(
          '[data-title-source], [data-title-source] button, [data-title-source] a, [data-inline-locale-row]',
        ),
      ).map(node => {
        const box = node.getBoundingClientRect()
        return [box.x - origin.x, box.y - origin.y, box.width, box.height]
      })
    })
  for (const width of [1280, 1800]) {
    await page.setViewportSize({ width, height: 1000 })
    await base.scrollIntoViewIfNeeded()
    await page.waitForTimeout(500)
    const before = await geometry()
    await base.click()
    await expect(base).toBeDisabled()
    await expect(authored).toBeFocused()
    await expect(
      title.getByRole('button', { name: 'Base name', exact: true }).nth(1),
    ).toBeEnabled()
    expect(await geometry()).toEqual(before)
    const original = await authored.inputValue()
    await authored.fill('Discard this base')
    await authored.press('Escape')
    await expect(base).toBeEnabled()
    expect(await geometry()).toEqual(before)
    await base.click()
    await expect(authored).toHaveValue(original)
    await title.getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(base).toBeEnabled()
    expect(await geometry()).toEqual(before)
  }
  const beforeAccept = await geometry()
  await base.click()
  await authored.fill('Temporary authored name')
  await title.getByRole('button', { name: 'Accept base name' }).click()
  await expect(authored).toHaveCount(0, { timeout: 20000 })
  await expect(base).toBeEnabled()
  expect(await geometry()).toEqual(beforeAccept)
  await expect(sources).toHaveCount(0)
  await base.click()
  await expect(authored).toHaveValue('Temporary authored name')
  await authored.press('Escape')
  const rows = title.locator('[data-title-source]:visible')
  const apply = title.getByRole('button', { name: 'Apply to all' })
  await expect(apply).toHaveCount(0)
  await row.getByRole('button', { name: 'Use custom' }).click()
  await expect(apply).toHaveCount(1)
  await expect(row.getByRole('button', { name: 'Use template' })).toBeVisible()
  await expect(sources.first()).toBeVisible()
  const input = title.getByRole('textbox').first()
  await input.fill('')
  await input.press('Enter')
  await expect(sources.first()).toBeVisible()
  await rows.nth(1).getByRole('button', { name: 'Use custom' }).click()
  await expect(apply).toHaveCount(1)
  await expect(row.getByRole('button', { name: 'Use template' })).toBeVisible()
  const second = title.getByRole('textbox').last()
  await second.fill('Preserve this draft')
  await second.press('Enter')
  await rows.nth(1).getByRole('button', { name: 'Apply to all' }).click()
  await expect(apply).toHaveCount(0)
  await expect(title).toContainText('Preserve this draft')
  await expect(title.getByRole('button', { name: 'Use template' })).toHaveCount(3)
  for (const source of await rows.all()) {
    await source.getByRole('button', { name: 'Use template' }).click()
    await expect(apply).toHaveCount(0)
  }
  await expect(sources).toHaveCount(0)
  await expect(edit).toBeVisible()
})
