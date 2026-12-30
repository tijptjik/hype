// TESTING
import { expect, test } from '@playwright/test'

// Use a synthetic clipboard so the test never reads or overwrites the desktop clipboard.
async function paste(page, image = true) {
  return page.evaluate(async includeImage => {
    const clipboardData = new DataTransfer()
    if (includeImage) {
      const canvas = document.createElement('canvas')
      const blob = await new Promise(resolve => canvas.toBlob(resolve))
      clipboardData.items.add(new File([blob], 'paste.png', { type: 'image/png' }))
    } else {
      clipboardData.setData('text/plain', 'Photo credit')
    }
    const event = new ClipboardEvent('paste', {
      clipboardData,
      bubbles: true,
      cancelable: true,
    })
    document.body.dispatchEvent(event)
    return event.defaultPrevented
  }, image)
}

test('Field Report accepts window image paste only in the photo panel', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.goto('/features/0LExB3h863yz', { waitUntil: 'domcontentloaded' })
  const session = await (await page.request.get('/api/auth/get-session')).json()
  expect(session.user.id).toBe('hype-local-agent-user')
  const actions = page.getByRole('button', { name: 'Feature actions' })
  await expect(actions).toBeVisible({ timeout: 60000 })
  expect(await paste(page)).toBe(false)
  await actions.click()
  await page.getByText('Add Photo', { exact: true }).last().click()
  const gallery = page.locator('[data-feature-card-gallery]')
  await expect(gallery.getByRole('button', { name: 'Upload' })).toBeVisible()
  await page.screenshot({
    path: process.env.DEV_RUNNER_ARTIFACTS + '/field-report.png',
  })
  expect(await paste(page, false)).toBe(false)
  expect(await paste(page)).toBe(true)
  await expect(gallery.locator('img[src^="blob:"]').first()).toBeVisible()
  expect(await paste(page)).toBe(true)
  await expect(gallery).toContainText(/2\s*\/\s*2/)
})
