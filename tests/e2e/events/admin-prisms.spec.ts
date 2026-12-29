// PLAYWRIGHT
import { expect, test } from '@playwright/test'

// The disposable ELN fixture contains a complete three-level hierarchy.
test('admin panel restores the actual selection across indexes, history and reload', async ({
  page,
}) => {
  test.setTimeout(150000)
  await page.setViewportSize({ width: 1440, height: 1000 })
  expect((await page.goto('/admin/events?keep=ok#details'))?.ok()).toBe(true)
  expect(new URL(page.url()).pathname).toBe('/admin/events')
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  const pins = [
    ['Organisations', 'KpeoIsOhgyP-', 'prismOrganisation'],
    ['Projects', 'vGBvWfSZNELM', 'prismProject'],
    ['Layers', 'zJJawV9ay56p', 'prismLayer'],
  ] as const
  const button = (name: string, id: string) =>
    page
      .getByRole('region', { name, exact: true })
      .locator(`[data-resource-id="${id}"] button[aria-pressed]`)
      .first()
  const assertPins = async () => {
    for (const [name, id, key] of pins) {
      await expect
        .poll(() => new URL(page.url()).searchParams.getAll(key))
        .toEqual([id])
      await expect(button(name, id)).toHaveAttribute('aria-pressed', 'true', {
        timeout: 20000,
      })
    }
  }
  await expect(page.getByLabel('Results: 82')).toBeVisible({ timeout: 30000 })
  const history = await page.evaluate(() => window.history.length)
  for (const [name, id, key] of pins) {
    await button(name, id).click({ timeout: 15000 })
    await expect.poll(() => new URL(page.url()).searchParams.getAll(key)).toEqual([id])
  }
  await assertPins()
  await expect(page.getByLabel('Results: 81')).toBeVisible({ timeout: 20000 })
  expect(new URL(page.url()).searchParams.get('keep')).toBe('ok')
  expect(new URL(page.url()).hash).toBe('#details')
  expect(await page.evaluate(() => window.history.length)).toBe(history)
  await page.reload()
  await assertPins()
  await expect(page.locator('[data-event-item^="feature:"]')).toHaveCount(9)
  for (const resource of ['People', 'Features']) {
    await page.getByRole('button', { name: 'All views' }).click()
    await page.getByRole('link', { name: resource, exact: true }).click()
    await expect
      .poll(() => new URL(page.url()).pathname)
      .toBe('/admin/' + resource.toLowerCase())
    await assertPins()
    const count = page.locator('output[aria-label^="Results: "]').first()
    await expect(count).toHaveAttribute('aria-label', /^Results: [1-9]\d*$/, {
      timeout: 20000,
    })
    const label = await count.getAttribute('aria-label')
    await page.reload()
    await assertPins()
    await expect(count).toHaveAttribute('aria-label', label ?? '', { timeout: 20000 })
  }
  for (const [name, id, key] of [...pins].reverse()) {
    await button(name, id).click()
    await expect.poll(() => new URL(page.url()).searchParams.has(key)).toBe(false)
  }
  await expect.poll(() => new URL(page.url()).searchParams.has('mapPrisms')).toBe(false)
  await page.goBack()
  await assertPins()
  await page.goForward()
  await expect(button(pins[0][0], pins[0][1])).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(() => new URL(page.url()).searchParams.has('mapPrisms')).toBe(false)
})

test('direct admin URLs sanitize inaccessible, duplicate and malformed pins and retain multiple layers', async ({
  page,
}) => {
  test.setTimeout(80000)
  await page.setViewportSize({ width: 1440, height: 960 })
  const params = new URLSearchParams({
    mapPrisms: '1',
    project: 'route',
    prismOrganisation: 'unavailable46',
    prismProject: 'vGBvWfSZNELM',
  })
  for (const id of ['zJJawV9ay56p', '0bf1RYWdpaAt', '0bf1RYWdpaAt', 'a/b', 'missing46'])
    params.append('prismLayer', id)
  expect((await page.goto('/admin/events?' + params + '#keep'))?.ok()).toBe(true)
  expect(new URL(page.url()).pathname).toBe('/admin/events')
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await expect(page.getByLabel('Results: 81')).toBeVisible({ timeout: 30000 })
  const url = new URL(page.url())
  expect(url.hash).toBe('#keep')
  expect(url.searchParams.get('project')).toBe('route')
  expect(url.searchParams.has('prismOrganisation')).toBe(false)
  expect(url.searchParams.getAll('prismLayer')).toEqual([
    'zJJawV9ay56p',
    '0bf1RYWdpaAt',
  ])
  const pin = page
    .locator('[data-resource-id="zJJawV9ay56p"] button[aria-pressed=true]')
    .first()
  await pin.click()
  await expect(page.getByText('No events match your selection.')).toBeVisible()
  await page.reload()
  await expect(page.getByText('No events match your selection.')).toBeVisible({
    timeout: 20000,
  })
  expect(new URL(page.url()).searchParams.getAll('prismLayer')).toEqual([
    '0bf1RYWdpaAt',
  ])
})
