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
    await page.getByRole('button', { name: 'Edit', exact: true }).first().click()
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
    const before = await measure()
    console.log(id, before, await header.innerText())
    if (id !== 'rx81h67xsLkz') continue
    await header.getByRole('button', { name: 'Use location name' }).click()
    await expect(header.getByRole('button', { name: 'Customize title' })).toBeVisible()
    await page.waitForTimeout(500)
    const after = await measure()
    console.log(id, after, await header.innerText())
    expect(after).toEqual(before)
  }
})
