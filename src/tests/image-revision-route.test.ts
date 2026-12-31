// @vitest-environment node
// TESTS
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { database, readPin, getObject, getDerived, putDerived, authorizePreview } =
  vi.hoisted(() => ({
    database: { get: vi.fn(async () => ({ n: 0 })) },
    readPin: vi.fn(),
    getObject: vi.fn(),
    getDerived: vi.fn(),
    putDerived: vi.fn(),
    authorizePreview: vi.fn(),
  }))
vi.mock('$app/env', async original => ({ ...(await original<object>()), dev: true }))
vi.mock('#lib/api/index.js', () => ({
  getDatabaseWithoutAuth: vi.fn(async () => ({ db: database })),
}))
vi.mock('#lib/db/services/imageRevisionDelivery.js', async original => ({
  ...(await original<object>()),
  readImageRevisionAddress: readPin,
}))
vi.mock('#lib/images/storage.js', async original => ({
  ...(await original<object>()),
  getOriginalsBucketForStage: () => ({ get: getObject }),
  getDerivedBucketForStage: () => ({ get: getDerived, put: putDerived }),
}))
vi.mock('#lib/api/services/authz/feature.js', () => ({
  authorizeFeatureAdminReadForProbe: authorizePreview,
}))
vi.mock('#lib/db/services/feature.js', () => ({
  probeFeatureQuery: vi.fn(async () => ({ id: 'f' })),
}))
vi.mock('#lib/db/services/user.js', () => ({ getUserRoles: vi.fn(async () => []) }))
vi.mock('#lib/db/services/featureCommandScope.js', async () => {
  const { sql } = await import('drizzle-orm')
  return { buildFeatureCommandScopeGuard: () => sql`1` }
})
import { GET } from '../routes/api/images/revisions/[revision]/+server'

const bytes = new Uint8Array([1, 2, 3])
const request = () =>
  GET({
    params: { revision: 'r1' },
    locals: { platform: {} },
    url: new URL('https://example.test/api/images/revisions/r1'),
  } as never)
beforeEach(async () => {
  vi.clearAllMocks()
  getDerived.mockResolvedValue(null)
  authorizePreview.mockReturnValue({ allowed: false })
  const hash = Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
    n => n.toString(16).padStart(2, '0'),
  ).join('')
  readPin.mockResolvedValue({
    revisionId: 'r1',
    imageId: 'i1',
    storageNamespace: 'local',
    storageKey: 'exact/key',
    contentHash: hash,
    mediaType: 'image/png',
    byteSize: bytes.length,
    metadata: {},
  })
  getObject.mockResolvedValue({
    size: bytes.length,
    arrayBuffer: async () => bytes.buffer,
  })
})
describe('immutable image HTTP delivery', () => {
  it('reads local ELN originals alongside hosted development bindings', async () => {
    const storageKey = 'h/cgczhk/eln/local/digest'
    readPin.mockResolvedValue({ ...(await readPin()), storageKey })
    const get = vi.fn().mockResolvedValue({
      size: bytes.length,
      arrayBuffer: async () => bytes.buffer,
    })
    const response = await GET({
      params: { revision: 'r1' },
      locals: { platform: { env: { LOCAL_EXTERIOR_COMPARISONS: { get } } } },
      url: new URL('https://example.test/api/images/revisions/r1'),
    } as never)
    expect(response.status).toBe(200)
    expect(get).toHaveBeenCalledWith(storageKey)
    expect(getObject).not.toHaveBeenCalled()
  })
  it('delivers a discovered image without a session or feature authorization', async () => {
    const response = await request()
    expect(response.status).toBe(200)
    expect(authorizePreview).not.toHaveBeenCalled()
    expect(readPin).toHaveBeenCalledOnce()
    expect(response.headers.get('cache-control')).toBe(
      'public, max-age=31536000, immutable',
    )
  })
  it('transforms verified bytes with the pinned rotation without rechecking viewer permissions', async () => {
    const pin = await readPin()
    readPin.mockResolvedValue({ ...pin, metadata: { renderRotation: 90 } })
    const binding = {
      fetch: vi.fn(
        async () =>
          new Response('transformed', { headers: { 'content-type': 'image/webp' } }),
      ),
    }
    const response = await GET({
      params: { revision: 'r1' },
      locals: { platform: { env: { ASSET_TRANSFORMER: binding } } },
      url: new URL(
        'https://example.test/api/images/revisions/r1?t=c_fit,w_100&rotation=270&source=https://untrusted.test',
      ),
    } as never)
    const [target, init] = binding.fetch.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ]
    expect(new URL(target).search).toBe('?t=c_fit%2Cw_100')
    expect(init.method).toBe('POST')
    expect(init.headers).toEqual({
      'content-type': 'image/png',
      'x-revision-render-rotation': '90',
    })
    expect(new Uint8Array(init.body as ArrayBuffer)).toEqual(bytes)
    expect(await response.text()).toBe('transformed')
    expect(readPin).toHaveBeenCalledTimes(2)
    expect(response.headers.get('cache-control')).toBe(
      'public, max-age=31536000, immutable',
    )
  })
  it('initializes a request database and delivers only verified exact bytes with immutable browser caching', async () => {
    const response = await request()
    expect(readPin).toHaveBeenCalledWith(database, 'r1')
    expect(getObject).toHaveBeenCalledWith('exact/key')
    expect(response.headers.get('cache-control')).toBe(
      'public, max-age=31536000, immutable',
    )
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes)
  })
  it.each(['size', 'digest'])(
    'refuses changed object %s without falling back to another version',
    async mismatch => {
      getObject.mockResolvedValue({
        size: mismatch === 'size' ? 4 : 3,
        arrayBuffer: async () => new Uint8Array([4, 5, 6]).buffer,
      })
      await expect(request()).rejects.toMatchObject({ status: 409 })
      expect(getObject).toHaveBeenCalledTimes(1)
    },
  )
  it('recovers mirrored Feature gallery originals on a development transformer outage', async () => {
    const pin = {
      ...(await readPin()),
      storageKey: 'h/features/feature/photo',
      storageNamespace: 'production',
      metadata: { version: 1782042564043 },
    }
    readPin.mockResolvedValue(pin)
    const url = new URL(
      'https://example.test/api/images/revisions/r1?t=h_2048,w_2048&gravity=auto&quality=auto&format=auto',
    )
    const event = {
      params: { revision: 'r1' },
      locals: {
        platform: {
          env: {
            ASSET_TRANSFORMER: {
              fetch: async () => new Response(null, { status: 503 }),
            },
          },
        },
      },
      url,
      request: new Request(url, { headers: { 'sec-fetch-dest': 'image' } }),
    }
    const response = await GET(event as never)
    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe(url.pathname)
    expect(response.headers.get('cache-control')).toBe('no-store')
    await expect(
      GET({ ...event, request: new Request(url) } as never),
    ).rejects.toMatchObject({ status: 503 })
    readPin.mockResolvedValue({
      ...pin,
      metadata: { ...pin.metadata, renderRotation: 90 },
    })
    await expect(GET(event as never)).rejects.toMatchObject({ status: 503 })
  })
  it('recovers a local task gallery image only for default unrotated display requests', async () => {
    const pin = {
      ...(await readPin()),
      storageKey: 'h/tasks/task/photo',
      metadata: { version: 1 },
    }
    readPin.mockResolvedValue(pin)
    const url = new URL(
      'https://example.test/api/images/revisions/r1?t=c_fit,h_1024,w_1024&feature=f',
    )
    const event = {
      params: { revision: 'r1' },
      locals: { platform: {} },
      url,
      request: new Request(url, { headers: { 'sec-fetch-dest': 'image' } }),
    }
    const response = await GET(event as never)
    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe(url.pathname)
    expect(response.headers.get('cache-control')).toBe('no-store')
    readPin.mockResolvedValue({ ...pin, metadata: { renderRotation: 90 } })
    await expect(GET(event as never)).rejects.toMatchObject({ status: 503 })
    readPin.mockResolvedValue({ ...pin, storageNamespace: 'production' })
    await expect(GET(event as never)).rejects.toMatchObject({ status: 503 })
  })
  it('lets installed Recorder clients follow a temporary original URL when local thumbnail rendering is unavailable', async () => {
    const pin = await readPin()
    readPin.mockResolvedValue({
      ...pin,
      storageKey: 'h/features/f/recorder/u/photo',
      metadata: { version: 1 },
    })
    const url = new URL(
      'https://example.test/api/images/revisions/r1?t=c_fit,w_320,h_320',
    )
    const event = {
      params: { revision: 'r1' },
      locals: { platform: {} },
      url,
      request: new Request(url, { headers: { 'sec-fetch-dest': 'image' } }),
    }
    const response = await GET(event as never)
    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe(url.pathname)
    expect(response.headers.get('cache-control')).toBe('no-store')
    // A raw original cannot stand in for explicitly edited pixels.
    readPin.mockResolvedValue({
      ...pin,
      storageKey: 'h/features/f/recorder/u/photo',
      metadata: { version: 1, renderRotation: 90 },
    })
    await expect(GET(event as never)).rejects.toMatchObject({ status: 503 })
  })
  it.each(['c_fill,h_256,w_256', 'c_fit,h_1024,w_1024', 'h_2048,w_2048'])(
    'recovers local Recorder gallery display %s when the transformer is offline',
    async transform => {
      const pin = await readPin()
      readPin.mockResolvedValue({
        ...pin,
        storageKey: 'h/features/f/recorder/u/photo',
        metadata: { version: 1 },
      })
      const url = new URL('https://example.test/api/images/revisions/r1')
      url.search = new URLSearchParams({
        feature: 'f',
        v: '1',
        t: transform,
        format: 'auto',
        quality: 'auto',
        gravity: 'auto',
      }).toString()
      const event = {
        params: { revision: 'r1' },
        locals: { platform: {} },
        url,
        request: new Request(url, { headers: { 'sec-fetch-dest': 'image' } }),
      }
      const response = await GET(event as never)
      expect(response.status).toBe(307)
      expect(response.headers.get('location')).toBe(url.pathname)
      url.searchParams.set('format', 'png')
      await expect(GET(event as never)).rejects.toMatchObject({ status: 503 })
    },
  )
  it('recovers a production Recorder display request when decoding exhausts Worker memory', async () => {
    const pin = await readPin()
    readPin.mockResolvedValue({
      ...pin,
      storageNamespace: 'production',
      storageKey: 'h/features/f/recorder/u/photo',
      metadata: { version: 1 },
    })
    const url = new URL(
      'https://example.test/api/images/revisions/r1?t=c_fill,h_256,w_256',
    )
    const binding = {
      fetch: vi.fn().mockRejectedValue(new Error('Worker exceeded memory limit.')),
    }
    const event = {
      params: { revision: 'r1' },
      locals: { platform: { env: { ASSET_TRANSFORMER: binding } } },
      url,
      request: new Request(url, { headers: { 'sec-fetch-dest': 'image' } }),
    }
    const response = await GET(event as never)
    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe(url.pathname)
    expect(response.headers.get('cache-control')).toBe('no-store')
    binding.fetch.mockRejectedValue(new Error('unrelated failure'))
    await expect(GET(event as never)).rejects.toThrow('unrelated failure')
  })
  it('does not read storage when the exact revision does not exist', async () => {
    readPin.mockResolvedValue(null)
    await expect(request()).rejects.toMatchObject({ status: 404 })
    expect(getObject).not.toHaveBeenCalled()
  })
})

describe('existing thumbnail cache delivery', () => {
  it('repairs a rotated gallery revision from verified bytes and serves the next request from R2', async () => {
    const pin = await readPin()
    readPin.mockResolvedValue({
      ...pin,
      storageNamespace: 'production',
      metadata: { version: 1, renderRotation: 90 },
    })
    const fetch = vi.fn().mockRejectedValue(new Error('Worker exceeded memory limit.'))
    const output = vi.fn(async (_options: unknown) => ({
      contentType: () => 'image/webp',
      image: () => new Response('repaired pixels').body,
    }))
    const transform = vi.fn().mockReturnThis()
    let received: Uint8Array | undefined
    const input = vi.fn((stream: ReadableStream<Uint8Array>) => ({
      transform,
      output: async (options: unknown) => {
        received = new Uint8Array(await new Response(stream).arrayBuffer())
        return output(options)
      },
    }))
    const event = {
      params: { revision: 'r1' },
      locals: {
        platform: { env: { ASSET_TRANSFORMER: { fetch }, REVISION_IMAGES: { input } } },
      },
      url: new URL(
        'https://example.test/api/images/revisions/r1?t=c_fill,h_256,w_256&rotation=180',
      ),
    }
    const first = await GET(event as never)
    expect(await first.text()).toBe('repaired pixels')
    expect(received).toEqual(bytes)
    expect(transform.mock.calls).toEqual([
      [{ rotate: 90 }],
      [{ width: 256, height: 256, fit: 'cover', gravity: 'auto' }],
    ])
    expect(output).toHaveBeenCalledWith({ format: 'image/webp', quality: 75 })
    const [key, body, options] = putDerived.mock.calls[0]
    expect(key).toBe('image-revisions/r1/c_fill,h_256,w_256.webp')
    expect(options).toEqual({
      onlyIf: { etagDoesNotMatch: '*' },
      httpMetadata: { contentType: 'image/webp' },
    })
    getDerived.mockImplementation(async requested =>
      requested === key
        ? { body, size: body.byteLength, httpMetadata: options.httpMetadata }
        : null,
    )
    const second = await GET(event as never)
    expect(second.headers.get('x-image-cache')).toBe('r2-derived-hit')
    expect(await second.text()).toBe('repaired pixels')
    expect(fetch).toHaveBeenCalledOnce()
    expect(input).toHaveBeenCalledOnce()
    expect(getObject).toHaveBeenCalledOnce()
  })
  it('streams the exact prerender without reading originals, transforming or repeating authorization', async () => {
    const pin = await readPin()
    readPin.mockReset().mockResolvedValue({ ...pin, metadata: { version: 7 } })
    getDerived.mockResolvedValue({
      body: new TextEncoder().encode('cached thumbnail'),
      size: 16,
      httpMetadata: { contentType: 'image/webp' },
    })
    const response = await GET({
      params: { revision: 'r1' },
      locals: { platform: {} },
      url: new URL(
        'https://example.test/api/images/revisions/r1?t=c_fill,h_256,w_256&v=999',
      ),
    } as never)
    expect(await response.text()).toBe('cached thumbnail')
    expect(getDerived).toHaveBeenCalledWith(
      'exact/key/v7/c_fill,w_256,h_256,g_auto,q_auto,f_webp',
    )
    expect(getObject).not.toHaveBeenCalled()
    expect(readPin).toHaveBeenCalledOnce()
    expect(response.headers.get('x-image-cache')).toBe('r2-derived-hit')
  })

  it('renders the exact source when the requested cached version is absent', async () => {
    const pin = await readPin()
    readPin.mockResolvedValue({ ...pin, metadata: { version: 7 } })
    const binding = {
      fetch: vi.fn(
        async () =>
          new Response('rendered', { headers: { 'content-type': 'image/webp' } }),
      ),
    }
    const response = await GET({
      params: { revision: 'r1' },
      locals: { platform: { env: { ASSET_TRANSFORMER: binding } } },
      url: new URL('https://example.test/api/images/revisions/r1?t=c_fill,h_256,w_256'),
    } as never)
    expect(await response.text()).toBe('rendered')
    expect(getDerived).toHaveBeenCalledOnce()
    expect(getObject).toHaveBeenCalledWith('exact/key')
    expect(binding.fetch).toHaveBeenCalledOnce()
  })

  it('does not expose cached thumbnails when the revision address does not exist', async () => {
    readPin.mockResolvedValue(null)
    await expect(
      GET({
        params: { revision: 'r1' },
        locals: { platform: {} },
        url: new URL(
          'https://example.test/api/images/revisions/r1?t=c_fill,h_256,w_256',
        ),
      } as never),
    ).rejects.toMatchObject({ status: 404 })
    expect(getDerived).not.toHaveBeenCalled()
    expect(getObject).not.toHaveBeenCalled()
  })
})
