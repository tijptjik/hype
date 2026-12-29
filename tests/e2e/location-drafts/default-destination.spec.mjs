import { expect, test } from '@playwright/test'
test('project save destination stages separately from incoming location rules', async ({
  page,
}) => {
  await page.route('**/__project-policy.html', route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><script>globalThis.__sveltekit_dev={env:{}}</script></head><body class="bits-theme"><div id="app"></div><script type="module" src="/src/tests/fixtures/locationSourcePolicyCheck.ts"></script></body></html>',
    }),
  )
  await page.goto('/__project-policy.html')
  const shared = page.getByRole('radio', { name: 'Shared location' })
  const internal = page.getByRole('radio', { name: 'Feature override' })
  const draft = page.locator('[data-draft]')
  await expect(shared).toBeChecked()
  await internal.check()
  await expect(shared).not.toBeChecked()
  const staged = JSON.parse(await draft.textContent())
  expect(staged.policy.defaultSaveDestination).toBe('internal')
  expect(staged.policy.address).toBe('review')
  expect(staged.policy.community).toBeUndefined()
  await shared.check()
  await expect(draft).toHaveText('')
  await page
    .getByRole('checkbox', { name: 'Same policy for community changes' })
    .check()
  await internal.check()
  expect(JSON.parse(await draft.textContent()).policy).toMatchObject({
    sameSources: true,
    defaultSaveDestination: 'internal',
  })
  await page.getByRole('button', { name: 'Toggle editing' }).click()
  await expect(shared).toBeChecked()
  await expect(internal).toBeDisabled()
})
