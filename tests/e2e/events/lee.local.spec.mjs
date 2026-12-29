// PLAYWRIGHT
import { test, expect } from '@playwright/test'
test('Czechia professional profile link in editor and listing', async ({ page }) => {
  test.setTimeout(80000)
  expect((await page.goto('/admin')).ok()).toBeTruthy()
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/people')
  await page
    .getByPlaceholder('Search people')
    .filter({ visible: true })
    .fill('jason-eng-hun-lee')
  await page.getByRole('button', { name: /Jason Eng Hun Lee/ }).click()
  await page.getByText('Social links', { exact: true }).click()
  const url = 'https://scholars.hkbu.edu.hk/en/persons/JASLEE/'
  await expect(page.getByLabel('Professional profile', { exact: true })).toHaveValue(
    url,
  )
  await page.goto('/event-preview/eln/2024/czechia')
  await expect(
    page.getByRole('link', { name: /Professional profile/ }),
  ).toHaveAttribute('href', url)
  await expect(page.getByText(/Read by Jason Eng Hun Lee/).first()).toBeVisible()
})
