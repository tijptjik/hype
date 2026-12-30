import { test, expect } from '@playwright/test'

test('address steps keep labels and unchanged locales still in both directions', async ({
  page,
}) => {
  await page.route('**/__step.html', route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<main data-facet-id="location"><div data-address-details></div></main>',
    }),
  )
  await page.goto('/__step.html')
  for (const reduced of [false, true]) {
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' })
    for (const direction of ['next', 'previous']) {
      const motion = await page.evaluate(async direction => {
        const { captureAddressStep } = await import(
          '/src/lib/bits/patterns/forms/formFeatureAddress/addressStep.ts'
        )
        const root = document.body
        const details = root.querySelector('[data-address-details]')
        const street = number =>
          `<section data-address-block="street"><h3>Street</h3><dl><div data-address-part="name"><dt>Name</dt><dd lang="en"><span>Main</span></dd></div><div data-address-part="number"><dt>Number</dt><dd lang="en"><span>${number}</span></dd></div></dl></section>`
        details.innerHTML =
          street(1) + '<section data-address-block="unit">Unit</section>'
        const show = captureAddressStep(root, direction)
        details.innerHTML =
          street(2) + '<section data-address-block="building">Building</section>'
        show()
        const animations = document.getAnimations()
        const result = animations.map(a => [
          a.effect.target.textContent,
          a.effect.getKeyframes().map(frame => frame.transform || frame.opacity),
        ])
        await Promise.all(animations.map(a => a.finished))
        return result
      }, direction)
      const x = direction === 'next' ? 14 : -14
      if (reduced) expect(motion).toEqual([])
      else {
        expect(motion).toHaveLength(3)
        expect(motion).toContainEqual(['2', ['0.55', '1']])
        expect(motion).toContainEqual(['Building', [`translateX(${x}px)`, 'none']])
        expect(motion).toContainEqual(['Unit', ['none', `translateX(${-x}px)`]])
      }
      await expect(page.locator('[inert]')).toHaveCount(0)
    }
  }
})
