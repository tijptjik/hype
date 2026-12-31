// TESTING
import { expect, test } from '@playwright/test'

// Only the disposable user persona can run this profile mutation.
test('Auto-Translate with AI survives ordinary reloads in both directions', async ({
  page,
}) => {
  test.setTimeout(200000)
  const readSession = async () => {
    const { user } = await (await page.request.get('/api/auth/get-session')).json()
    expect(user.id).toBe('hype-local-agent-user')
    return user.preferences.allowMachineTranslation
  }
  const openLanguage = async () => {
    await page
      .getByText('Language / 語言', { exact: true })
      .first()
      .click({ timeout: 50000 })
    await page.getByText('Advanced', { exact: true }).first().click()
    const toggle = page.locator('[role=switch][id$=allowMachineTranslation]')
    await expect(toggle).toBeVisible()
    return toggle
  }

  await page.goto('/?panel=settings', { waitUntil: 'domcontentloaded' })
  const initial = await readSession()
  expect(typeof initial).toBe('boolean')
  const toggle = await openLanguage()
  await expect(toggle).toHaveAttribute('aria-checked', String(initial))

  // Read the session normally throughout. The app must refresh its own cached cookie.
  for (const enabled of [!initial, initial]) {
    const saved = page.waitForResponse(response =>
      response.url().includes('updateUserProfile'),
    )
    await toggle.click()
    expect((await saved).status()).toBe(200)
    await expect(toggle).toBeEnabled({ timeout: 15000 })
    await expect(toggle).toHaveAttribute('aria-checked', String(enabled))
    expect(await readSession()).toBe(enabled)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await openLanguage()
    await expect(toggle).toHaveAttribute('aria-checked', String(enabled))
    expect(await readSession()).toBe(enabled)
  }
})
