// TESTING
import { expect, test } from '@playwright/test'

// Run against an ELN snapshot with scripts/eln/history.py rehearsed on it.
for (const [book, map, total] of [
  ['eln2027Slot04', 'zJJawV9ay56p', 9],
  ['eln2027Slot07', 'zJJawV9ay56p', 9],
  ['eln2024Spot001', 'lvWu_dCwiVZt', 6],
  ['eln2025Book004', '0bf1RYWdpaAt', 9],
  ['elnBook00002', 'vli8hfmD-XEZ', 10],
])
  test(`Book Readings gallery, programme and credits ${book}`, async ({ page }) => {
    test.setTimeout(165000)
    const shot = async name =>
      // biome-ignore lint/suspicious/noUndeclaredEnvVars: managed runner artifacts
      page.screenshot({ path: `${process.env.DEV_RUNNER_ARTIFACTS}/${name}.png` })
    const body = page.locator('[data-card-content="book-readings"]')
    const gallery = page.locator('[data-feature-card-gallery]')
    const performer = body.getByRole('button', { name: /Attila/ })
    async function open(id, layer, count) {
      await page.goto('/features/' + id + '?prismLayer=' + layer, {
        waitUntil: 'domcontentloaded',
      })
      await expect(body.locator('[data-reading-time]')).toHaveCount(count, {
        timeout: 30000,
      })
      await expect(
        body.getByText('Reading times · HKT · 10 min each', { exact: true }),
      ).toBeVisible()
      await expect(body.locator('[data-reading-time]')).toHaveText(
        Array(count).fill(/^\d{2}:\d{2}$/),
      )
      await expect(body.getByText('Reading in English')).toBeVisible()
      await expect(body.getByText('Translator', { exact: true })).toHaveCount(0)
      await expect(body.getByRole('link', { name: /Hardcover/ })).toHaveAttribute(
        'href',
        /^https:\/\/hardcover\.app\//,
      )
      await expect(body.locator('#feature-card-portal image').first()).toHaveAttribute(
        'href',
        /^\/flags\//,
      )
    }
    async function aligned() {
      await expect
        .poll(
          () =>
            page.evaluate(() => {
              const a = document
                .querySelector('#feature-card-portal')
                ?.getBoundingClientRect()
              const b = document
                .querySelector('[data-feature-id="eln2027Slot04"]')
                ?.getBoundingClientRect()
              return a && b
                ? Math.hypot(
                    a.left + a.width / 2 - b.left - b.width / 2,
                    a.top + a.height / 2 - b.top - b.height / 2,
                  )
                : Infinity
            }),
          { timeout: 12000 },
        )
        .toBeLessThan(2)
    }
    async function decoded(locator) {
      await expect
        .poll(() => locator.evaluateAll(images => images.some(i => i.naturalWidth > 0)))
        .toBe(true)
    }
    async function switchPortrait() {
      await performer.click()
      await expect(performer).toHaveAttribute('aria-pressed', 'true', { timeout: 5000 })
      await decoded(gallery.getByAltText(/Attila/))
      await expect(body.locator('[data-reading-text]')).not.toContainText(
        'Florian Herscht',
      )
      await expect(body.locator('[data-reading-text]')).not.toBeEmpty()
      await shot('portrait-' + page.viewportSize().width)
      await gallery
        .getByRole('button', { name: /Back to book/ })
        .click({ timeout: 5000 })
      await expect(body.locator('[data-reading-text]')).toContainText('Florian Herscht')
      await decoded(gallery.locator('img'))
    }
    await page.setViewportSize({ width: 1440, height: 900 })
    await open(book, map, total)
    expect(
      (await (await page.request.get('/api/auth/get-session')).json()).user.id,
    ).toBe('hype-local-agent-user')
    if (book === 'eln2027Slot04') {
      await expect(body).toContainText('New Directions · 2024')
      await expect(body.getByRole('link', { name: /Bookazine/ })).toHaveAttribute(
        'href',
        /^https:\/\/bookazine\.com\.hk\/products\//,
      )
      await decoded(body.getByRole('button', { name: /Krasznahorkai/ }).locator('img'))
      await decoded(performer.locator('img'))
      await decoded(gallery.locator('img'))
      await aligned()
      await expect(
        body.getByRole('link', { name: /Hardcover/ }).locator('img'),
      ).toHaveJSProperty('naturalWidth', 64)
      await shot('desktop')
      // A failed derivative must still display the approved portrait via its original.
      const portraitPath = await performer
        .locator('img')
        .evaluate(node => new URL(node.src).pathname)
      await page.route(
        url =>
          url.pathname === portraitPath &&
          url.searchParams.get('t') === 'c_fit,h_1024,w_1024',
        route => route.fulfill({ status: 503 }),
        { times: 1 },
      )
      await switchPortrait()
      await page.setViewportSize({ width: 390, height: 844 })
      await aligned()
      await expect(body.getByText('February 20, 2027', { exact: true })).toHaveCount(1)
      await expect(body.locator('[data-reading-time]').last()).toHaveText('22:00')
      await shot('mobile')
      await switchPortrait()
      await body.getByRole('link', { name: /Hardcover/ }).scrollIntoViewIfNeeded()
      await shot('more')
    } else if (book === 'eln2027Slot07') {
      await expect(body.getByRole('link', { name: /Bookazine/ })).toHaveCount(0)
      await expect(body.getByRole('listitem')).toHaveCount(3)
      await body.getByRole('button', { name: /Show all/ }).click({ timeout: 5000 })
      await expect(body.getByRole('listitem')).toHaveCount(6)
      await body.getByRole('button', { name: /Show fewer/ }).click({ timeout: 5000 })
      await expect(body.getByRole('listitem')).toHaveCount(3)
    }
  })

// Compare real pointer delivery with a standard public Feature at the same viewport.
test.describe('portal handoff', () => {
  test.use({ hasTouch: true })
  for (const mobile of [false, true]) {
    for (const [id, scope] of [
      ['eln2027Slot04', 'prismLayer=zJJawV9ay56p'],
      ['LMEjvwaAsa5P', 'mapPrisms=1&prismProject=hkghostsigns&prismLayer=7akti7OImSFg'],
    ]) {
      test(`portal handoff ${id} ${mobile ? 'touch' : 'mouse'}`, async ({ page }) => {
        await page.setViewportSize(
          mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
        )
        await page.goto(`/features/${id}?${scope}`, { waitUntil: 'domcontentloaded' })
        expect(
          (await (await page.request.get('/api/auth/get-session')).json()).user.id,
        ).toBe('hype-local-agent-user')
        const portal = page.locator('#feature-card-portal')
        await expect(portal).toBeVisible()
        const check = async () =>
          expect
            .poll(
              async () =>
                page.evaluate(id => {
                  const a = document
                    .querySelector('#feature-card-portal')
                    ?.getBoundingClientRect()
                  const b = document
                    .querySelector('[data-feature-id="' + id + '"]')
                    ?.getBoundingClientRect()
                  if (!a || !b || a.width < 100) return false
                  const x = a.left + a.width / 2,
                    y = a.top + a.height / 2
                  return (
                    Math.hypot(x - b.left - b.width / 2, y - b.top - b.height / 2) <
                      2 && Boolean(document.elementFromPoint(x, y)?.closest('#map'))
                  )
                }, id),
              { timeout: 10000 },
            )
            .toBe(true)
        await check()
        if (id === 'eln2027Slot04') {
          const card = page.locator('[data-card-content="book-readings"]')
          await card.getByRole('button', { name: 'Read more' }).click({ timeout: 5000 })
          await portal.scrollIntoViewIfNeeded()
          await check()
          await card.getByRole('button', { name: 'Read less' }).click({ timeout: 5000 })
          await portal.scrollIntoViewIfNeeded()
          await check()
        }
        await page.evaluate(() =>
          document.addEventListener(
            'pointerdown',
            event => {
              const target = event.target
              document.body.dataset.portalHit = target.closest('#map')
                ? event.pointerType
                : 'blocked'
            },
            { once: true, capture: true },
          ),
        )
        const rect = await portal.boundingBox()
        const x = rect.x + rect.width / 2,
          y = rect.y + rect.height / 2
        if (mobile) await page.touchscreen.tap(x, y)
        else await page.mouse.click(x, y)
        await expect(page.locator('body')).toHaveAttribute(
          'data-portal-hit',
          mobile ? 'touch' : 'mouse',
          { timeout: 3000 },
        )
      })
    }
  }
})

for (const [id, title, photos] of [
  ['eln2027BookDE', 'Hey, Good Morning, How Are You?', 1],
  ['eln2027BookCZ', 'Ceilings', 0],
]) {
  test(`reading poster at narrow widths: ${id}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto(`/features/${id}?prismLayer=zJJawV9ay56p`, {
      waitUntil: 'domcontentloaded',
    })
    const body = page.locator('[data-card-content="book-readings"]')
    const heading = body.getByRole('heading', { name: title, exact: true })
    await expect(heading).toHaveCount(1)
    await expect(body.locator('[data-reading-time]')).toHaveCount(9)
    await expect(body.locator('button[aria-pressed] img')).toHaveCount(photos)
    const info = body.locator('[data-feature-info-trigger]')
    await expect(info).toHaveCount(1)
    const cover = body.locator('[data-feature-card-gallery]')
    await expect
      .poll(() =>
        cover
          .locator('img')
          .evaluateAll(items => items.some(item => item.naturalWidth > 0)),
      )
      .toBe(true)
    for (const width of [360, 390, 1440]) {
      await page.setViewportSize({
        width,
        height: width === 360 ? 800 : width === 390 ? 844 : 900,
      })
      await expect
        .poll(() => body.evaluate(node => node.scrollWidth - node.clientWidth))
        .toBeLessThanOrEqual(1)
      // Check the actual glyph bounds against the poster. Serif descenders may extend below the CSS line box.
      await expect
        .poll(() =>
          heading.evaluate(node => {
            const range = document.createRange()
            range.selectNodeContents(node)
            const glyphs = range.getBoundingClientRect()
            const header = node
              .closest('[data-card-content]')
              .querySelector(':scope > div')
              .getBoundingClientRect()
            return (
              glyphs.left >= header.left &&
              glyphs.right <= header.right &&
              glyphs.top >= header.top &&
              glyphs.bottom <= header.bottom &&
              getComputedStyle(node).overflow === 'visible'
            )
          }),
        )
        .toBe(true)
      await expect
        .poll(
          () =>
            page.evaluate(id => {
              const portal = document
                .querySelector('#feature-card-portal')
                .getBoundingClientRect()
              const marker = document
                .querySelector(`[data-feature-id="${id}"]`)
                ?.getBoundingClientRect()
              return marker
                ? Math.hypot(
                    portal.left + portal.width / 2 - marker.left - marker.width / 2,
                    portal.top + portal.height / 2 - marker.top - marker.height / 2,
                  )
                : Infinity
            }, id),
          { timeout: 10000 },
        )
        .toBeLessThan(2)
      await expect
        .poll(
          async () =>
            (await info.boundingBox()).y -
            (await cover.boundingBox()).y -
            (await cover.boundingBox()).height,
        )
        .toBeGreaterThan(0)
      await page.screenshot({
        // biome-ignore lint/suspicious/noUndeclaredEnvVars: managed runner evidence
        path: `${process.env.DEV_RUNNER_ARTIFACTS}/${id}-${width}.png`,
      })
    }
    await info.click({ timeout: 5000 })
    await expect(page.getByRole('dialog').last()).toBeVisible({ timeout: 5000 })
  })
}
