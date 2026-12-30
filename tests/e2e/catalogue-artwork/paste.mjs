import { expect } from '@playwright/test'

/** Exercise both clipboard paths with a synthetic file and intercept storage writes. */
export async function checkLogoPaste(page, target, library) {
  const endpoint = '**/*uploadIdentityCatalogueLogo*'
  const path = '/api/identity-catalogue/logos/abc12345-1234-1234-1234-123456789abc'
  await page.route(endpoint, route =>
    route.fulfill({
      json: { type: 'result', data: JSON.stringify([{ _: 1 }, { logo: 2 }, path]) },
    }),
  )
  try {
    const prevented = await target.evaluate(async node => {
      const paste = data =>
        !node.dispatchEvent(
          new ClipboardEvent('paste', {
            clipboardData: data,
            bubbles: true,
            cancelable: true,
          }),
        )
      const text = new DataTransfer()
      text.setData('text/plain', 'Brand name')
      const image = new DataTransfer()
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 512
      const blob = await new Promise(resolve => canvas.toBlob(resolve))
      image.items.add(new File([blob], 'test.png', { type: 'image/png' }))
      return [paste(text), paste(image)]
    })
    expect(prevented).toEqual([false, true])
    await expect(library.locator('[data-artwork-slot="logo"] img')).toHaveAttribute(
      'src',
      path,
    )
    const classification = library.getByLabel('Artwork type for logo', { exact: true })
    await expect(classification).toHaveValue('')
    await classification.selectOption('brand-mark')
    await expect(classification).toHaveValue('brand-mark')
  } finally {
    await page.unroute(endpoint)
  }
}
