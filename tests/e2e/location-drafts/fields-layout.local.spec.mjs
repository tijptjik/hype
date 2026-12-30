import { test, expect } from '@playwright/test'
test('Grand Hotel Europa fields preserve geometry and transparent surfaces', async ({
  page,
}) => {
  test.setTimeout(175000)
  page.setDefaultTimeout(35000)
  await page.setViewportSize({ width: 1680, height: 1050 })
  await page.goto('/admin', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/features/, { timeout: 50000 })
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
  await page.goto('/admin/features/elnBook00010#fields', {
    waitUntil: 'domcontentloaded',
  })
  const fields = page.locator('[data-facet-id=fields]:visible')
  const cards = fields.locator('[data-translated-property]')
  await expect(cards.first()).toBeVisible({ timeout: 45000 })
  const button = name => page.getByRole('button', { name, exact: true }).first()
  const measure = async () => {
    await fields.evaluate(async () => {
      await document.fonts.ready
      await new Promise(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      )
    })
    return fields.evaluate(root => {
      const rect = node => {
        const { x, y, width, height } = node.getBoundingClientRect()
        return [x, y, width, height].map(Math.round)
      }
      const out = {}
      for (const [i, el] of Array.from(
        root.querySelectorAll('.bits-feature-field,[data-translated-property]'),
      ).entries()) {
        const id = el.dataset.translatedProperty ?? i
        out[id] = rect(el)
        const label = el.querySelector('strong,.bits-form__label')
        if (label) out[id + 'L'] = rect(label)
        const values = el.querySelectorAll(
          '[data-field-value],section>a,section>div>a,textarea[inputmode=url],[data-link-value],section article[data-locale]>div:first-child,.bits-feature-field__control',
        )
        values.forEach((n, j) => {
          out[id + 'V' + j] = rect(n)
        })
      }
      for (let n = root; n; n = n.parentElement)
        if (
          n.scrollHeight > n.clientHeight + 2 &&
          ['auto', 'scroll'].includes(getComputedStyle(n).overflowY)
        ) {
          out.scroll ??= []
          out.scroll.push(n.scrollTop)
        }
      return out
    })
  }
  const diffs = []
  for (const multi of [false, true]) {
    if (multi)
      await fields
        .getByRole('button', { name: 'Multilingual', exact: true })
        .last()
        .click()
    await cards.last().scrollIntoViewIfNeeded()
    const read = await measure()
    await button('Edit').click()
    await expect(cards.locator('textarea').first()).toBeVisible({ timeout: 22000 })
    const edit = await measure()
    const colors = await fields.evaluate(root => [
      ...new Set(
        [...root.querySelectorAll('.bits-form__control-wrap,textarea,input')]
          .filter(e => e.getClientRects().length)
          .map(e => getComputedStyle(e).backgroundColor),
      ),
    ])
    await button('Cancel').click()
    await expect(cards.locator('textarea')).toHaveCount(0)
    const after = await measure()
    for (const [id, box] of Object.entries(read))
      for (const next of [edit, after])
        if (!next[id] || box.some((n, i) => Math.abs(n - next[id][i]) > 1))
          diffs.push([id, box, next[id]])
    expect.soft(colors).toEqual(['rgba(0, 0, 0, 0)'])
  }
  expect(diffs).toEqual([])
})
