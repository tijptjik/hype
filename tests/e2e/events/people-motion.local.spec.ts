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
              const first = panel.querySelector('[data-profile-field-header]')
              const header = first?.getBoundingClientRect().height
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
              return {
                opening,
                before,
                after: sizes(),
                durations,
                bar: [...new Set(bar)],
                starts: [...new Set(starts)],
                sources,
                header,
                endHeader: first?.getBoundingClientRect().height,
              }
            }, person)
            console.log({ person, edit, width, reduced, ...report })
            expect(report.starts.length).toBeLessThanOrEqual(1)
            expect(report.header).toBe(report.endHeader)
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
