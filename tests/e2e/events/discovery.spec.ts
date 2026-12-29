// TESTS
import { expect, test } from '@playwright/test'

// Requires the disposable scripts/events/fixture.py admin persona.
for (const width of [1440, 390]) {
  test(
    'Index self-publication, venue and cancellation at ' + width + 'px',
    async ({ page }) => {
      test.setTimeout(120000)
      page.setDefaultTimeout(15000)
      await page.setViewportSize({ width, height: 900 })
      const admin = await page.goto('/admin')
      expect(admin?.ok()).toBe(true)
      expect(new URL(page.url()).pathname).toMatch(/^\/admin(?:\/|$)/)
      expect(
        (await (await page.request.get('/api/auth/get-session')).json()).user.id,
      ).toBe('hype-local-agent-admin')
      await page.goto('/events')
      const name = 'Disposable rave ' + width + ' ' + Date.now()
      await page.getByText('Submit a listing', { exact: true }).click()
      await page
        .getByRole('combobox', { name: 'Venue', exact: true })
        .selectOption({ index: 1 })
      await page.getByLabel('Title', { exact: true }).fill(name)
      await page.getByLabel('Organiser', { exact: true }).fill('Fixture')
      await page.getByLabel('Start').fill('2099-01-01T22:00')
      await page.getByLabel('End').fill('2099-01-02T01:00')
      await page.getByRole('button', { name: 'Publish listing' }).click()
      const row = page
        .locator('div')
        .filter({ has: page.locator('span').filter({ hasText: name }) })
        .last()
      await expect(row).toContainText('published')
      const link = page.getByRole('link', { name, exact: true })
      await expect(link).toBeVisible()
      await link.click()
      await expect(page.locator('article')).toContainText(name)
      const article = page.locator('article')
      await article.getByRole('button', { name: 'Register free' }).click()
      await expect(article.getByRole('button', { name: 'Withdraw' })).toBeVisible()
      await row.getByRole('button', { name: 'Edit', exact: true }).click()
      await page.getByLabel('End', { exact: true }).fill('2099-01-03T01:00')
      await page.getByLabel('Start', { exact: true }).fill('2099-01-02T22:00')
      await page.getByRole('button', { name: 'Publish listing' }).click()
      await expect(article).toContainText('2099-01-02 22:00')
      await page.reload()
      await article.getByRole('button', { name: 'Withdraw' }).click()
      await expect(article.getByRole('button', { name: 'Register free' })).toBeVisible()
      await row.getByRole('button', { name: 'Cancel listing' }).click()
      await expect(link).toHaveCount(0)
      await expect(row).toContainText('cancelled')
    },
  )
}

test('five acts, programme day coverage and separate workshop reservations', async ({
  page,
}) => {
  test.setTimeout(150000)
  page.setDefaultTimeout(18000)
  const admin = await page.goto('/admin')
  expect(admin?.ok()).toBe(true)
  expect(new URL(page.url()).pathname).toMatch(/^\/admin(?:\/|$)/)
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/events')
  const name = 'Lighting ' + Date.now()
  const form = page.locator('main form')
  const publish = async (title: string, start: string, end: string) => {
    await form.getByLabel('Title', { exact: true }).fill(title)
    await form.getByLabel('Start', { exact: true }).fill('2099-04-04T' + start)
    await form.getByLabel('End', { exact: true }).fill('2099-04-04T' + end)
    await form.getByRole('button', { name: 'Publish listing' }).click()
  }
  await page.getByText('Submit a listing', { exact: true }).click()
  await form.getByRole('combobox', { name: 'Category' }).selectOption('arts')
  await form.getByRole('combobox', { name: 'Venue' }).selectOption({ index: 1 })
  await form.getByLabel('Organiser').fill('Test')
  await publish(name, '18:00', '21:00')
  const parent = page
    .locator('div')
    .filter({ has: page.locator('span').filter({ hasText: name }) })
    .last()
  const article = page.locator('article').filter({ hasText: name })
  await expect(article).toContainText('Running order')
  for (let i = 0; i < 5; i++) {
    await parent.getByRole('button', { name: 'Add act' }).click()
    await form
      .getByRole('combobox', { name: 'Access' })
      .selectOption(i === 0 ? 'reservation' : 'included')
    await publish('Act ' + i, '18:' + i + '0', '18:' + i + '5')
    await expect(article).toContainText('Act ' + i)
  }
  await expect(article).toContainText('Break')
  await expect(article).toContainText('Register for the programme first')
  await article.getByRole('combobox', { name: 'Register for' }).selectOption('days')
  await article.getByRole('checkbox', { name: '2099-04-04' }).check()
  await article.getByRole('button', { name: 'Register free' }).click()
  await expect(
    article.getByText('Admission included in your registration', { exact: true }),
  ).toHaveCount(4)
  await article.getByRole('button', { name: 'Reserve a seat' }).click()
  await expect(
    article.getByRole('button', { name: 'Withdraw', exact: true }),
  ).toHaveCount(2)
  await parent.getByRole('button', { name: 'Cancel listing' }).click()
  await expect(article).toHaveCount(0)
  await expect(parent).toContainText('cancelled')
})
