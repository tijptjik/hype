import { expect, test } from '@playwright/test'

test('an administrator can invite a new address and withdraw the pending invitation', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.goto('/admin/users')
  const identity = await (await page.request.get('/api/auth/get-session')).json()
  expect(identity?.user?.id).toBe('hype-local-agent-admin')
  await expect(page).toHaveURL(/\/admin\/users$/)
  const search = page.getByPlaceholder('Search users').filter({ visible: true })
  await search.fill('agent-admin@hype.invalid')
  await expect(
    page.getByText('Local agent admin', { exact: true }).first(),
  ).toBeVisible()
  const invite = page.getByRole('button', { name: 'Invite to join Hype' })
  await expect(invite).toHaveCount(0)
  const address = `invitation-browser-${Date.now()}@example.invalid`
  await search.fill(address)
  await invite.click()
  await expect(page.getByText(`Invite ${address} to Hype`)).toBeVisible()
  await page.getByRole('button', { name: 'Send invitation' }).click()
  await expect(page.getByText(`Invitation sent to ${address}.`)).toBeVisible()
  await page.reload()
  await search.fill(address)
  await expect(
    page.getByText(`Pending invitation for ${address}`, { exact: false }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Withdraw invitation' }).click()
  await expect(page.getByText('Invitation withdrawn.')).toBeVisible()
  await expect(invite).toBeVisible()
})

test('project members can be invited with a selected role', async ({ page }) => {
  test.setTimeout(120000)
  await page.goto('/admin/projects/eln#core')
  const identity = await (await page.request.get('/api/auth/get-session')).json()
  expect(identity?.user?.id).toBe('hype-local-agent-admin')
  await expect(page).toHaveURL(/\/admin\/projects\/eln/)
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  const address = `project-browser-${Date.now()}@example.invalid`
  await page.getByPlaceholder('Add users').fill(address)
  await page.getByRole('button', { name: 'Invite to join Hype' }).click()
  await page
    .getByRole('combobox', { name: 'Role', exact: true })
    .selectOption('translator')
  await page.getByRole('button', { name: 'Send invitation' }).click()
  await expect(
    page.getByText(`Pending invitation for ${address} · translator`),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Withdraw invitation' }).click()
  await expect(page.getByText('Invitation withdrawn.')).toBeVisible()
})
