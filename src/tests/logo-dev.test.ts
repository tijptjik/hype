// TESTING
import { it, expect, vi } from 'vitest'
// SERVICES
import {
  lookupBrandLogos,
  selectedLogo,
  logoPreview,
} from '#lib/api/services/logoDev.server.js'
import { contactSources } from '#lib/locations/contactSources.js'
import {
  selectedCatalogueLogo,
  IdentityCatalogueContentSchema,
} from '#lib/locations/identityCatalogue.js'
const keys = {
  LOGO_DEV_PUBLISHABLE_KEY: 'pk_example',
  LOGO_DEV_SECRET_KEY: 'sk_example',
}
it('uses v2 server authorization and restricts previews to validated domains', async () => {
  const request = vi.fn(async () =>
    Response.json({
      data: [
        {
          name: 'Sample',
          domain: 'sample.test',
          logo_url: 'https://ignored.test',
          extra: keys.LOGO_DEV_SECRET_KEY,
        },
        { name: 'bad', domain: 'other.test/path' },
      ],
    }),
  )
  const result = await lookupBrandLogos('Sample & More', keys, request)
  expect(request).toHaveBeenCalledWith(
    new URL('https://api.logo.dev/v2/search?q=Sample+%26+More&limit=5'),
    expect.objectContaining({
      headers: { Authorization: 'Bearer sk_example' },
      redirect: 'error',
    }),
  )
  expect(result).toEqual([
    {
      name: 'Sample',
      domain: 'sample.test',
      preview:
        'https://img.logo.dev/sample.test?token=pk_example&format=png&size=512&fallback=404',
    },
  ])
  expect(logoPreview('test.test?x', keys)).toBeNull()
  expect(
    logoPreview('sample.test', { LOGO_DEV_PUBLISHABLE_KEY: 'sk_example' }),
  ).toBeNull()
})
it('fails closed without keys or on provider errors and distinguishes empty results', async () => {
  const request = vi.fn(async () => Response.json({ data: [] }))
  expect(await lookupBrandLogos('Test', {}, request)).toBeNull()
  expect(request).not.toHaveBeenCalled()
  expect(await lookupBrandLogos('Test', keys, request)).toEqual([])
  expect(
    await lookupBrandLogos(
      'Test',
      keys,
      async () => new Response(null, { status: 429 }),
    ),
  ).toBeNull()
  expect(
    await selectedLogo('sample.test', keys, async () => new Response('invalid')),
  ).toBeNull()
  expect(
    await selectedLogo(
      'sample.test',
      keys,
      async () =>
        new Response(new Uint8Array(1048577), {
          headers: { 'content-type': 'image/png' },
        }),
    ),
  ).toBeNull()
})
it('retains attribution without signing data in selected artwork', () => {
  const value = IdentityCatalogueContentSchema.parse({
    i18n: { en: { name: 'Sample' }, 'zh-Hant': { name: '' }, 'zh-Hans': { name: '' } },
    ...selectedCatalogueLogo(
      '/api/identity-catalogue/logos/' + crypto.randomUUID(),
      'sample.test',
    ),
  })
  expect(value.artwork?.logo.attribution).toBe('Logo.dev · sample.test')
  expect(JSON.stringify(value)).not.toContain('token=')
})
it('reserves normalized matches before pairing changed phone rows', () => {
  const a = '+85223456789',
    b = '+85221234567'
  expect(contactSources(['2123 4567', '2345-6789'], [a, b], true)).toEqual([b, a])
  expect(contactSources(['2123 4568', '2345-6789', '2123 4569'], [a, b], true)).toEqual(
    [b, a, undefined],
  )
})
