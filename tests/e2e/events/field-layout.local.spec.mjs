// PLAYWRIGHT
import { test, expect } from '@playwright/test'

// Read-only check against the managed ELN fixture.
test('ELN translated labels, hint and locale alignment', async ({ page }) => {
  test.setTimeout(90000)
  await page.setViewportSize({ width: 1920, height: 1080 })
  expect((await page.goto('/admin')).ok()).toBeTruthy()
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/features/eln2027Slot04')
  await page.getByRole('button', { name: 'Fields', exact: true }).click()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  const awards = page.getByRole('textbox', { name: 'Awards', exact: true }).first()
  await expect(awards).toHaveAccessibleDescription('One item per line')
  const toggle = page.getByRole('button', { name: 'Multilingual', exact: true }).last()
  const cards = page
    .locator('article.bits-form__i18n-card')
    .filter({ has: page.locator('[aria-describedby$="-hint"]') })
  async function check(n) {
    await expect(cards).toHaveCount(n)
    await page.waitForTimeout(450)
    const rows = await cards.evaluateAll(nodes =>
      nodes.map(node => ({
        x: node.offsetLeft,
        y: node.getBoundingClientRect().y,
        grid: getComputedStyle(node).gridRow,
        fields: [...node.querySelectorAll('textarea,input:not([type=hidden])')].map(
          e => {
            const l = e.labels[0]
            return [
              l?.textContent,
              e.getBoundingClientRect().y,
              l?.closest('div.flex.items-center')?.querySelector('svg') != null,
              getComputedStyle(l).fontSize,
            ]
          },
        ),
      })),
    )
    console.log(JSON.stringify(rows))
    for (const r of rows) {
      for (const f of r.fields) expect(f.slice(2)).toEqual([true, '12px'])
      for (const other of rows.filter(o => o.y === r.y))
        expect(other.fields.map(f => f[1])).toEqual(r.fields.map(f => f[1]))
    }
    if (n > 1) expect(rows[0].y).toEqual(rows[1].y)
  }
  await check(1)
  await toggle.click()
  await check(3)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect
    .poll(() => cards.evaluateAll(nodes => nodes.map(e => e.offsetLeft)))
    .toEqual([0, 0, 0])
  await expect(awards).toHaveAccessibleDescription('One item per line')
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.getByRole('button', { name: 'Remove Simplified Chinese' }).click()
  await check(2)
  await toggle.click()
  await check(1)
})
