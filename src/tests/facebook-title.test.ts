import { expect, it, vi } from 'vitest'
import { facebookTitle } from '#lib/locations/facebookTitle.server.js'
it('uses public Open Graph labels and never follows a login redirect', async () => {
  const request = vi.fn(
    async () =>
      new Response(
        '<title>Facebook</title><meta property="og:title" content="Gallery &amp; Arts | Facebook">',
        { headers: { 'content-type': 'text/html' } },
      ),
  )
  expect(await facebookTitle('12345', request)).toBe('Gallery & Arts')
  expect(request).toHaveBeenCalledWith(
    'https://www.facebook.com/12345',
    expect.objectContaining({ redirect: 'manual', credentials: 'omit' }),
  )
  expect(
    await facebookTitle('12345', async () =>
      Response.redirect('https://www.facebook.com/login/'),
    ),
  ).toBeNull()
  expect(
    await facebookTitle(
      'example',
      async () =>
        new Response('<title>Log in to Facebook</title>', {
          headers: { 'content-type': 'text/html' },
        }),
    ),
  ).toBeNull()
  for (const key of ['..', '//localhost', 'example?next=foo', 'a/b'])
    expect(await facebookTitle(key, request)).toBeNull()
  expect(request).toHaveBeenCalledTimes(1)
})
