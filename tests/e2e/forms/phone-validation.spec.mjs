// PLAYWRIGHT
import { expect, test } from '@playwright/test'

test('only the invalid phone row is highlighted until corrected', {
  tag: ['@mobile', '@smoke'],
}, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 })
  await page.route('**/__phone-validation.html', route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<html><head><script>globalThis.__sveltekit_dev={env:{}}</script></head><body><div id="app"></div><script type="module" src="/src/tests/fixtures/phoneValidationCheck.ts"></script></body></html>',
    }),
  )
  await page.goto('/__phone-validation.html')
  const invalid = page.locator('#shared-1')
  await invalid.focus()
  await invalid.dispatchEvent('invalid')
  const errors = page.locator('.bits-form__field--error')
  await expect(errors).toHaveCount(1)
  await invalid.fill('+31413379222')
  await page.getByRole('button', { name: 'Next field' }).click()
  await expect(errors).toHaveCount(0)
})
