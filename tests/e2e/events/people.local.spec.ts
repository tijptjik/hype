// TESTS
import { test, expect } from '@playwright/test'
test('ELN people inherit, edit one language, reset and select a coauthor', async ({
  page,
}) => {
  test.setTimeout(90000)
  expect((await page.goto('/admin'))?.ok()).toBe(true)
  expect(new URL(page.url()).pathname).toMatch(/^\/admin(?:\/|$)/)
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/features/eln2027BookCZ#fields')
  const section = page.getByRole('region', { name: 'People', exact: true })
  await expect(
    section.getByText('Tereza Veverka Novická', { exact: true }),
  ).toBeVisible({ timeout: 30000 })
  const author = section.getByRole('group', { name: /^Author/ }).first()
  const name = author.getByRole('button', { name: 'Zuzana Brabcová', exact: true })
  await expect(section.locator('input,textarea,select')).toHaveCount(0)
  await expect(
    section.getByRole('button', { name: /^(Add |Change|Remove|Save )/ }),
  ).toHaveCount(0)
  await expect(name.locator('img')).toBeVisible()
  await name.press('Enter')
  await expect(name).toHaveAttribute('aria-expanded', 'true')
  await expect(author.locator('p').first()).toBeVisible()
  await expect(author.locator('textarea,input')).toHaveCount(0)
  await name.press('Space')
  await expect(name).toHaveAttribute('aria-expanded', 'false')
  await page.getByRole('button', { name: 'Edit', exact: true }).first().click()
  await expect(author.getByRole('button', { name: 'Add Author' })).toBeVisible()
  await expect(author.getByPlaceholder('Search people')).toHaveCount(0)
  await name.click()
  await expect(
    // The translation bar remains mounted but inert during its height transition.
    author
      .locator('[data-profile-field=name] [data-profile-field-header]')
      .getByRole('button'),
  ).toHaveCount(0)
  await author.getByRole('button', { name: 'Title', exact: true }).click()
  await author.getByRole('searchbox', { name: 'Search titles' }).fill('教授')
  await author.getByRole('button', { name: /^Prof\s*教授/ }).click()
  await expect(
    author.getByRole('button', { name: 'Prof Zuzana Brabcová', exact: true }),
  ).toBeVisible()
  const toggles = page
    .locator('[data-facet-id=fields]:visible')
    .getByRole('button', { name: 'Multilingual', exact: true })
  await expect(toggles).toHaveCount(2)
  await toggles.first().click()
  await expect(toggles.last()).toHaveAttribute('aria-expanded', 'true')
  for (const lang of ['en', 'zh-hant', 'zh-hans']) {
    const row = author.locator('[data-name-locale="' + lang + '"]')
    const first = lang === 'en' ? '[data-title-locale]' : '[data-inline-locale-row]'
    const last = lang === 'en' ? '[data-inline-locale-row]' : '[data-title-locale]'
    expect(
      await row.evaluate(
        (root, [first, last]) =>
          Boolean(
            root
              .querySelector(first)!
              .compareDocumentPosition(root.querySelector(last)!) &
              Node.DOCUMENT_POSITION_FOLLOWING,
          ),
        [first, last],
      ),
    ).toBe(true)
  }
  await author.getByRole('button', { name: 'Title', exact: true }).focus()
  await page.keyboard.press('Tab')
  await expect(author.locator('[data-original-field="Title"]')).toBeFocused()
  await expect(author.locator('[data-linked-title="zh-hant"]')).toHaveText('教授')
  await expect(author.locator('[data-linked-title="zh-hans"]')).toHaveText('教授')
  await expect(author.getByRole('button', { name: 'Title', exact: true })).toHaveCount(
    1,
  )
  await author.getByRole('button', { name: 'Reset Title', exact: true }).click()
  await author.getByRole('button', { name: 'Biography', exact: true }).click()
  const bio = author.locator('textarea[aria-label="Biography"]')
  const original = await bio.inputValue()
  const chinese = author.locator('textarea[aria-label="Biography · 繁中"]')
  const inherited = await chinese.inputValue()
  await bio.fill('Appearance only')
  await expect(chinese).toHaveValue(inherited)
  const dot = author.locator('[data-original-field="Biography"]')
  await dot.focus()
  await expect(
    page.locator('[data-provider-tooltip] [data-provider-value]'),
  ).toContainText(original || 'No value on the profile')
  await dot.press('Escape')
  await expect(section.getByRole('button', { name: /^Save/ })).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Save', exact: true }).first(),
  ).toBeEnabled()
  await author.getByRole('button', { name: 'Reset Biography', exact: true }).click()
  await expect(bio).toHaveValue(original)
  await toggles.last().click()
  await expect(toggles.first()).toHaveAttribute('aria-expanded', 'false')
  await expect(chinese.locator('xpath=ancestor::*[@inert][1]')).toHaveCount(1)
  for (const url of ['https://one.example', 'https://two.example']) {
    await author.getByRole('button', { name: 'Add', exact: true }).click()
    await author.getByLabel('Social URL').fill(url)
    await author.getByLabel('Social URL').press('Enter')
  }
  await name.click()
  await name.click()
  await expect(author.getByText('one.example', { exact: true })).toBeVisible()
  await expect(author.getByText('two.example', { exact: true })).toBeVisible()
  await author.getByRole('button', { name: 'Add Author' }).click()
  await author.getByPlaceholder('Search people').fill('Tereza')
  await author.getByRole('button', { name: /^Tereza Veverka/ }).click()
  await expect(author.getByRole('button', { name: /^Tereza Veverka/ })).toHaveAttribute(
    'aria-expanded',
    'true',
  )
  await expect(author.getByRole('button', { name: 'Remove', exact: true })).toHaveCount(
    0,
  )
  await author.getByRole('button', { name: /^Tereza Veverka/ }).click()
  await author.getByRole('button', { name: /^Remove Tereza/ }).click()
  await expect(name).toHaveAttribute('aria-expanded', 'false')
  await expect(author.getByRole('button', { name: /^Tereza Veverka/ })).toHaveCount(0)
  await expect(name).toBeVisible()
  await page.getByRole('button', { name: 'Reset', exact: true }).first().click()
  await name.click()
  await expect(author.getByText('one.example', { exact: true })).toHaveCount(0)
  await expect(author.getByText('two.example', { exact: true })).toHaveCount(0)
})
