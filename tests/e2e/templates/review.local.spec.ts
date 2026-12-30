// TESTS
import { expect, test } from '@playwright/test'

test('template locale refresh and save review without publication', async ({
  page,
}) => {
  test.setTimeout(180000)
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/admin\/features/)
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  // Only the preview may reach the server. Guard both publication endpoints.
  const writes: string[] = []
  await page.route(
    /\/(publishDisplayTemplate|regenerateDisplayTemplate|setFeatureDisplayTemplate)(\?|$)/,
    async route => {
      writes.push(route.request().url())
      await route.abort()
    },
  )
  await page.goto(
    '/admin/templates?feature=elnBook00011&template=eln-2027-books-v1&edit=true',
  )
  const tags = page.locator('[data-template-locale]')
  await expect(tags).toHaveText(['EN', '繁中', '简中'], { timeout: 60000 })
  const preview = page.locator('[data-template-preview]')
  await expect(preview.locator('output').first()).toBeVisible({ timeout: 30000 })
  for (const reduced of [false, true]) {
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' })
    const chip = tags.nth(reduced ? 0 : 1)
    await chip.scrollIntoViewIfNeeded()
    const top = () =>
      preview
        .locator('output')
        .first()
        .evaluate(
          el =>
            el.getBoundingClientRect().top -
            el.closest('[data-template-preview]')!.getBoundingClientRect().top,
        )
    const initial = await top()
    await chip.click()
    await expect(chip).toHaveAttribute('aria-busy', 'true')
    expect(await chip.evaluate(el => getComputedStyle(el).animationName)).toBe(
      reduced ? 'none' : 'pulse',
    )
    await expect(preview).toHaveAttribute('aria-busy', 'true')
    expect(await top()).toBe(initial)
    await expect(preview).toHaveAttribute('aria-busy', 'false', { timeout: 30000 })
    expect(await top()).toBe(initial)
    await expect(page.getByText(/Updating examples/)).toHaveCount(0)
  }
  await page.getByRole('button', { name: 'Edit expression as text' }).click()
  const text = page.locator('textarea:visible').first()
  await text.fill('Preview ' + (await text.inputValue()))
  await page.getByRole('button', { name: 'Save', exact: true }).first().click()
  const dialog = page.getByRole('dialog')
  await expect(
    dialog.getByText('Features with title changes: 1', { exact: true }),
  ).toBeVisible({ timeout: 30000 })
  await expect(dialog.getByText(/Preview .*Visible/i)).toBeVisible()
  await dialog.getByRole('radio').last().check()
  await expect(dialog.getByRole('button', { name: 'Regenerate' })).toBeEnabled({
    timeout: 60000,
  })
  console.log(await dialog.innerText())
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toHaveCount(0)
  expect(await text.inputValue()).toMatch(/^Preview /)
  expect(writes).toEqual([])
})
