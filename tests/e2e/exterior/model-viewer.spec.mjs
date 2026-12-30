// NODE
import { readFile } from 'node:fs/promises'
// PLAYWRIGHT
import { expect, test } from '@playwright/test'

test('renders the Recorder wall fixture with the installed Three.js and model-viewer', async ({
  page,
}) => {
  const admin = await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  expect(admin.ok()).toBeTruthy()
  await expect(page).toHaveURL(/\/admin(?:\/features)?\/?$/)
  const session = await (await page.request.get('/api/auth/get-session')).json()
  expect(session.user.id).toBe('hype-local-agent-admin')

  // Exercise the renderer without depending on a particular local D1 or R2 snapshot.
  const wall = await readFile('apps/recorder/tests/fixtures/comparison-wall.glb')
  await page.evaluate(async data => {
    const { REVISION } = await import('/src/tests/fixtures/modelViewerCheck.ts')
    const viewer = document.createElement('model-viewer')
    viewer.dataset.revision = REVISION
    viewer.id = 'wall-preview'
    viewer.style.cssText =
      'position:fixed;inset:0;width:400px;height:400px;z-index:99999'
    viewer.cameraControls = true
    viewer.src = `data:model/gltf-binary;base64,${data}`
    document.body.append(viewer)
  }, wall.toString('base64'))
  const viewer = page.locator('#wall-preview')
  await expect(viewer).toHaveJSProperty('loaded', true, { timeout: 30000 })
  expect(await viewer.evaluate(model => model.getDimensions().x)).toBeGreaterThan(0)
  await viewer.evaluate(model => {
    model.autoRotate = true
  })
  await expect
    .poll(() => viewer.evaluate(model => model.turntableRotation), {
      timeout: 15000,
    })
    .not.toBe(0)
})
