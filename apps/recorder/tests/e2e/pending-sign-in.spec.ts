import { join } from 'node:path'
import { expect, test } from '@playwright/test'
// RECORDER
import { openBundle } from './bundle'

test('pending sign-in replaces the main action and cancellation clears it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    Object.defineProperty(window, 'isTauri', { value: true })
    window.RecorderSignIn = { onmessage: null, postMessage: () => {} }
    let read = false
    Object.defineProperty(window, '__TAURI_INTERNALS__', {
      value: {
        invoke: async (command: string) => {
          if (command === 'plugin:opener|open_url') {
            document.documentElement.dataset.opened = 'true'
            return
          }
          if (command === 'plugin:http|fetch') {
            read = false
            return 1
          }
          if (command === 'plugin:http|fetch_send')
            return {
              status: 200,
              statusText: 'OK',
              url: location.href,
              headers: [['content-type', 'application/json']],
              rid: 1,
            }
          if (command === 'plugin:http|fetch_read_body') {
            if (read) return [1]
            read = true
            const bytes = new TextEncoder().encode(
              JSON.stringify({ type: 'result', data: '[{"_":1},null]' }),
            )
            return [...bytes, 0]
          }
          if (command.startsWith('plugin:http|fetch_cancel')) return
          throw new Error(command)
        },
      },
    })
  })
  await openBundle(page)
  const signIn = page.getByRole('button', { name: 'Sign in with HYPE', exact: true })
  await expect(signIn).toBeVisible()
  await expect(page.getByText('Kowloon', { exact: false })).toHaveCount(0)
  await page
    .locator('[data-recorder-sign-in] img')
    .evaluate((el: HTMLImageElement) => el.decode())
  await page.screenshot({
    path: join(process.env.DEV_RUNNER_ARTIFACTS!, 'chinese-top-right.png'),
  })
  const bounds = await signIn.boundingBox()
  await signIn.click()
  await expect(page.locator('html')).toHaveAttribute('data-opened', 'true')
  const cancel = page.getByRole('button', { name: 'Cancel sign-in', exact: true })
  await expect(cancel).toBeVisible()
  await expect(signIn).toHaveCount(0)
  expect(await cancel.boundingBox()).toEqual(bounds)
  await page.reload()
  await expect(cancel).toBeVisible()
  await expect(page.locator('button')).toHaveCount(1)
  await page.screenshot({
    path: join(process.env.DEV_RUNNER_ARTIFACTS!, 'pending-cancel.png'),
  })
  await cancel.click()
  await expect(signIn).toBeVisible()
  expect(
    await page.evaluate(() => localStorage.getItem('recorder.sign-in.v1')),
  ).toBeNull()
  await page.reload()
  await expect(signIn).toBeVisible()
})
