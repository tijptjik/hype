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
  await expect(page.getByText(/Read by Jason Lee/).first()).toBeVisible()
})

test('2024 performer credits inherit shared biographies', async ({ page }) => {
  for (const [country, name, excerpt] of [
    [
      'germany',
      'Yik-Sau Chung',
      'Yik-Sau Chung is an actor, dancer, theatre-maker and teacher',
    ],
    ['czechia', 'Jason Lee', 'Jason Eng Hun Lee is a Senior Lecturer'],
    ['italy', 'Rachel Smith', 'Rachel Smith is an artist, storyteller and educator.'],
    [
      'france',
      'Angela Yu',
      'Angela Yu is a Hong Kong poet who writes in Chinese, English and French.',
    ],
  ]) {
    await page.goto('/event-preview/eln/2024/' + country)
    await expect(
      page.getByText('Read by ' + name, { exact: true }).first(),
    ).toBeVisible()
    await expect(page.getByText(excerpt)).toBeVisible()
  }
})
