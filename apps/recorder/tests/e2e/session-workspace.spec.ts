// NODE
import { createHash } from 'node:crypto'
import { readFileSync, existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
// PLAYWRIGHT
import { expect, test, type Page } from '@playwright/test'

/** Serve a known part hierarchy and capture receipts in the isolated browser test.
 * @param page Managed Chrome page. @param withRecord Initial records and location scenario.
 * @returns Mutable server fixtures for testing subsequent revalidation.
 */
async function useLocationFixture(
  page: Page,
  withRecord:
    | boolean
    | 'grouped'
    | 'geography'
    | 'photoStacks'
    | 'stackFallbacks'
    | 'premises' = false,
) {
  // Match the wire serializer from the installed SvelteKit package in isolated Bun workspaces.
  const fromKit = createRequire(
    createRequire(import.meta.url).resolve('@sveltejs/kit/package.json'),
  )
  const { parse, stringify } = await import(fromKit.resolve('devalue'))
  const records: {
    id: string
    title: string
    featureId: string
    locationId?: string
    pin?: object
    identifierTags?: string[]
    archived?: boolean
    thumbnailRevision?: string
    photoRevisions?: string[]
    updatedAt?: string
  }[] = []
  const sessions = [
    'North tower survey',
    'West tower survey',
    ...Array.from({ length: 12 }, (_, i) => 'Survey ' + (i + 3)),
  ].map((name, i) => ({
    id: String(i),
    name,
    projectImageRevision: 'project-logo',
    updatedAt: '2026-01-01',
    completed: false,
    captureIssue: null,
    layers: [{ id: 'layer', name: 'Survey' }],
    defaultLayerId: 'layer',
  }))
  const polygon = {
    type: 'Polygon',
    coordinates: [
      [
        [0, 0],
        [100, 0],
        [100, 100],
        [0, 100],
        [0, 0],
      ],
    ],
  }
  const layer = (...properties: Record<string, unknown>[]) => ({
    type: 'FeatureCollection',
    features: properties.map(properties => ({
      type: 'Feature',
      geometry: properties.unit_id
        ? {
            type: 'Polygon',
            coordinates: [
              [
                [40, 40],
                [60, 40],
                [60, 60],
                [40, 60],
                [40, 40],
              ],
            ],
          }
        : polygon,
      properties,
    })),
  })
  const texture = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGM4oWEDAALoAS2IQFllAAAAAElFTkSuQmCC',
    'base64',
  )
  // The placement fixture uses a local tile to avoid depending on the external basemap service.
  await page.route('https://mapapi.geodata.gov.hk/**', route =>
    route.fulfill({ body: texture, contentType: 'image/png' }),
  )
  const exterior = '/api/location-exterior/north/11111111-1111-4111-8111-111111111111/'
  const arcadeAsset = '22222222-2222-4222-8222-222222222222'
  const arcadeExterior = '/api/location-exterior/arcade/' + arcadeAsset + '/'
  const model = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [
      { primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, material: 0 }] },
    ],
    buffers: [{ uri: 'mesh.bin', byteLength: 60 }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 36 },
      { buffer: 0, byteOffset: 36, byteLength: 24 },
    ],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 3,
        type: 'VEC3',
        min: [0, 0, 0],
        max: [1, 1, 0],
      },
      { bufferView: 1, componentType: 5126, count: 3, type: 'VEC2' },
    ],
    materials: [
      { doubleSided: true, pbrMetallicRoughness: { baseColorTexture: { index: 0 } } },
    ],
    textures: [{ source: 0 }],
    images: [{ uri: 'wall.png' }],
  }
  await page.route('**' + exterior + 'placement.json*', route =>
    route.fulfill({
      json: {
        comparisonFile: null,
        alignments: {
          '11111111-1111-4111-8111-111111111111': {
            revision: 1,
            lines: [
              {
                id: 'ground',
                elevation: 0,
                locked: true,
                designation: { type: 'ground' },
              },
              { id: 'roof', elevation: 1, locked: true },
            ],
          },
        },
      },
    }),
  )
  // The smaller east-facing wall is the reviewed front of this original-only model.
  await page.route('**' + arcadeExterior + 'placement.json*', route =>
    route.fulfill({
      json: {
        comparisonFile: null,
        alignments: {
          [arcadeAsset]: { revision: 1, frontViewId: 'view-2', lines: [] },
        },
      },
    }),
  )
  await page.route('**' + arcadeExterior + 'assembly.gltf', route =>
    route.fulfill({
      json: {
        ...model,
        scenes: [{ nodes: [0, 1] }],
        nodes: [
          ...model.nodes,
          { mesh: 0, rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2], scale: [0.8, 1, 1] },
        ],
      },
    }),
  )
  await page.route('**' + exterior + 'assembly.gltf', route =>
    route.fulfill({ json: model }),
  )
  await page.route('**/api/location-exterior/*/*/mesh.bin', route =>
    route.fulfill({
      body: Buffer.from(
        new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1]).buffer,
      ),
    }),
  )
  await page.route('**/api/location-exterior/*/*/wall.png', route =>
    route.fulfill({ body: texture, contentType: 'image/png' }),
  )
  const bundle =
    withRecord === 'geography'
      ? readFileSync(
          join(
            process.cwd(),
            'apps/recorder/tests/fixtures/geography/17-kai-tak.bundle',
          ),
          'utf8',
        )
      : JSON.stringify({
          schemaVersion: 1,
          documents: [],
          data: {
            retrievedAt: '2026-01-01',
            coordinateSpace: 'image-pixels',
            connections: [],
            venue_polygon: layer({}),
            level_polygon: layer(
              {
                level_id: 'g',
                level_ordinal: 0,
                level_name_en: 'Ground',
                north_clockwise_degrees: 0,
                image_width: 100,
                image_height: 100,
                image_url: 'data:image/png;base64,' + texture.toString('base64'),
              },
              { level_id: 'upper', level_ordinal: 1, level_name_en: 'Upper' },
            ),
            unit_polygon: layer({
              level_id: 'g',
              unit_id: 'lift-unit',
              unit_category: 'elevator',
              unit_unitnumbername: 'L2',
              unit_address_en: 'Lift 2, G/F, 12 Kai Tak Road',
              canonical_location_id: 'lift',
            }),
            opening_line: layer(),
            amenity_point: layer(),
            occupant_point: layer(),
          },
        })
  const hash = createHash('sha256').update(bundle).digest('hex')
  const map = { id: 'north-tower', name: 'North Tower', hash, unitId: null }
  await page.route('**/api/premises-maps/north-tower/releases/' + hash, route =>
    route.fulfill({ body: bundle, contentType: 'application/json' }),
  )
  const editor = {
    id: '',
    title: 'Survey 1',
    annotation: '',
    description: '',
    photoRevisions: [] as string[],
    revisionId: 'revision-1',
    version: 1,
    modifiedAt: '2026-11-24',
    editable: true,
    status: {
      featureType: 'object',
      isVisitable: true,
      isIntangible: false,
      isDraft: true,
      isPendingReview: true,
    },
    types: [
      { id: 'object', label: 'Object', kind: 'object' },
      { id: 'place', label: 'Place', kind: 'place' },
    ],
    fields: [
      {
        id: 'vitality',
        key: 'Condition',
        type: 'classifier',
        component: 'SelectField',
        dataType: 'text',
        cardinality: 'one',
        values: [
          { id: 'poor', value: 'Heavily Deteriorated', icon: 'condition-deteriorated' },
          { id: 'weathered', value: 'Weathered', icon: 'condition-weathered' },
          { id: 'good', value: 'Well Preserved', icon: 'condition-preserved' },
        ],
      },
      {
        id: 'materials',
        key: 'Materials',
        type: 'classifier',
        component: 'SelectField',
        dataType: 'text',
        cardinality: 'many',
        values: [
          { id: 'metal', value: 'Metal', icon: 'material-metal' },
          { id: 'glass', value: 'Acrylic', icon: 'material-acrylic' },
          { id: 'wood', value: 'Wood', icon: 'material-wood' },
          {
            id: 'mixed',
            value: 'mixed',
            i18n: { en: { value: 'Mixed materials' } },
            icon: 'material-mixed',
          },
        ],
      },
      ...['Characters', 'Calligrapher'].map(label => ({
        id: label.toLowerCase() + '-field',
        key: label.toLowerCase(),
        type: 'specifier',
        component: 'InputField',
        dataType: 'text',
        i18n: { en: { label } },
      })),
      {
        id: 'notes',
        key: 'notes',
        type: 'specifier',
        component: 'TextareaField',
        dataType: 'text',
      },
      {
        id: 'count',
        key: 'count',
        type: 'specifier',
        component: 'InputField',
        dataType: 'number',
      },
      {
        id: 'hours',
        key: 'hours',
        type: 'specifier',
        component: 'TimeRangeField',
        dataType: 'timeRange',
        timeMaxHour: 36,
      },
      {
        id: 'phone',
        key: 'phone',
        type: 'specifier',
        component: 'PhoneField',
        dataType: 'text',
      },
      {
        id: 'links',
        key: 'links',
        type: 'specifier',
        component: 'LinkField',
        dataType: 'link',
      },
    ],
    values: {
      vitality: 'good',
      materials: ['metal'],
      notes: null,
      count: null,
      hours: null,
      phone: null,
      links: null,
    },
  }
  const locations = [
    {
      id: 'lift',
      name: 'Lift 2',
      kind: 'building_part',
      premises: null,
      building: {
        exteriorUrl: exterior + 'assembly.gltf',
        id: 'north',
        name: 'North Tower',
        kind: 'building',
        address: '12 Kai Tak Road',
        streetName: 'Kai Tak Road',
        addressSortKey: 'Kai Tak Road 12',
        maps: [map],
        point: [114.191934, 22.32897],
      },
      maps: [{ ...map, unitId: 'lift-unit' }],
      point: [114.191934, 22.32897],
      iconPath: 'M4 8h16v14H4zM12 8v14',
    },
    {
      id: 'unmapped',
      name: 'Unnamed Building',
      address: '2 Kai Tak Road',
      addressSortKey: 'Kai Tak Road 2',
      kind: 'building',
      premises: null,
      building: null,
      exteriorUrl: null,
      maps: [],
      point: null,
      iconPath: null,
    },
    {
      id: 'east',
      name: 'Unnamed Building',
      kind: 'building',
      address: '1 Lung Kong Road',
      addressSortKey: 'Lung Kong Road 1',
      building: null,
      premises: null,
      maps: [],
      point: null,
    },
    {
      id: 'arcade',
      name: 'Arcade',
      exteriorUrl: arcadeExterior + 'assembly.gltf',
      kind: 'building',
      address: '',
      addressSortKey: '',
      building: null,
      premises: null,
      maps: [],
      point: null,
    },
  ]
  if (withRecord === 'premises')
    locations.push({
      ...locations[1],
      id: 'estate',
      name: 'Estate grounds',
      kind: 'premises',
    })
  if (withRecord === 'photoStacks') {
    for (let i = 0; i < 36; i++) {
      const id = 'photo-' + (i + 1)
      records.push({
        id,
        featureId: id,
        title: 'Photo ' + (i + 1),
        identifierTags: ['#' + (i + 1)],
        thumbnailRevision: id,
        photoRevisions: i === 0 ? [id, 'second-photo-of-one'] : [id],
        pin: { realm: 'exterior', point: [i < 32 ? 114.17 : 114.17024, 22.31] },
      })
    }
    editor.id = 'photo-32'
    editor.title = 'Photo 32'
  } else if (withRecord === 'stackFallbacks') {
    editor.id = '62f87cbf-9c70-4530-b2ae-9a18d8b26416'
    const pin = { realm: 'exterior', point: [114.17, 22.31] }
    records.push(
      { id: editor.id, featureId: editor.id, title: editor.id, pin },
      {
        id: 'retry',
        featureId: 'retry',
        title: 'Retry photo',
        thumbnailRevision: 'retry',
        pin,
      },
    )
  } else if (withRecord) {
    editor.id = 'survey-record'
    records.push({ id: editor.id, title: editor.title, featureId: 'survey-feature' })
  }
  if (withRecord === 'grouped') {
    records[0].updatedAt = '2026-11-01T00:00:00Z'
    const placements = [
      { locationId: 'unmapped' },
      {
        locationId: 'lift',
        pin: { realm: 'interior', mapId: map.id, hash, floorId: 'g' },
      },
      {
        locationId: 'north',
        pin: {
          realm: 'exterior',
          surface: 'facade',
          floorId: 'gf',
          floorLabel: 'Ground floor',
        },
      },
      {
        locationId: 'north',
        pin: { realm: 'interior', mapId: map.id, hash, floorId: 'upper' },
      },
      {
        locationId: 'north',
        pin: { realm: 'exterior', surface: 'facade', floorLabel: 'M/F' },
      },
    ]
    for (const [i, placement] of placements.entries()) {
      records.push({
        ...placement,
        id: 'r' + i,
        featureId: 'f' + i,
        title: 'Capture ' + (i + 2),
        updatedAt: '2026-11-0' + (i === 1 ? 8 : i + 2) + 'T00:00:00Z',
      })
    }
  }
  const account = {
    id: 'device-user',
    name: 'Researcher',
    email: 'researcher@example.test',
    image: '/icon.png',
  }
  const uploads = new Map<string, string>()
  let interrupted = false
  await page.route('**/api/images/revisions/*', route => {
    const url = new URL(route.request().url())
    const firstRevision = editor.photoRevisions[0]
    if (url.searchParams.has('t') && url.pathname.endsWith('/' + firstRevision))
      return route.fulfill({ status: 503 })
    return route.fulfill({ body: texture, contentType: 'image/png' })
  })
  await page.route('**/api/recorder/records/*/photos/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const name = url.searchParams.get('filename')!
    expect(url.pathname.split('/')[4]).toBe(editor.id)
    expect(request.method()).toBe('PUT')
    expect(request.postDataBuffer()).toEqual(texture)
    expect(['first.png', 'gallery.png', 'last.png']).toContain(name)
    if (uploads.has(name)) {
      expect(name).toBe('last.png')
      expect(uploads.get(name)).toBe(url.pathname)
    } else {
      uploads.set(name, url.pathname)
      editor.photoRevisions.push(url.pathname.split('/').at(-1)!)
      editor.version++
    }
    // Lose the last acknowledgement after acceptance, then recognize the retry.
    if (name === 'last.png' && !interrupted) {
      interrupted = true
      await route.fulfill({ status: 503 })
    } else {
      await route.fulfill({ json: editor })
    }
  })
  await page.route('**/_app/remote/**', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const method = url.pathname.split('/').at(-1)
    if (method === 'recorderLocations')
      await new Promise(resolve => setTimeout(resolve, 500))
    const data: Record<string, unknown> = {
      recorderAccount: account,
      recorderSessions: sessions,
      recorderLocations: locations,
      recorderIndex: records.map(row => ({
        ...row,
        actionRevision: { revisionId: editor.revisionId, version: editor.version },
        thumbnailRevision:
          row.thumbnailRevision ??
          (row.id === editor.id ? (editor.photoRevisions[0] ?? null) : null),
      })),
      recorderFilters: {
        layers: { layer: { fields: editor.fields, types: editor.types } },
        records: records
          .filter(row => row.featureId)
          .map(row => ({
            ...editor,
            layerId: 'layer',
            id: row.id,
            title: row.title,
          })),
      },
      recorderEditor: editor,
    }
    if (method === 'recordFeature') {
      const payload = parse(
        Buffer.from(request.postDataJSON().payload, 'base64url').toString(),
      )
      expect(payload.sessionId).toBe(sessions[0].id)
      expect(payload.layerId).toBe('layer')
      if (payload.placement.spatialRealm === 'exterior') {
        expect(payload.placement.pin).toMatchObject({
          surface: 'facade',
          percent: [expect.any(Number), expect.any(Number)],
          depth: expect.any(Number),
          floorId: 'ground',
          alignmentRevision: 1,
        })
        // Reopen an older stored placement that predates mesh depth.
        delete payload.placement.pin.depth
      } else
        expect(payload.placement).toMatchObject({
          spatialRealm: 'interior',
          locationId: 'lift',
          pin: {
            realm: 'interior',
            mapId: map.id,
            hash,
            floorId: 'g',
            unitId: 'lift-unit',
            unitLocationId: 'lift',
            unitAddress: 'Lift 2, G/F, 12 Kai Tak Road',
            percent: [expect.any(Number), expect.any(Number)],
            point: [expect.any(Number), expect.any(Number)],
          },
        })
      records.push({
        identifierTags: ['E', '#001'],
        ...payload.placement,
        id: payload.id,
        featureId: 'feature-' + payload.id,
        title: 'Survey ' + (records.length + 1),
      })
      editor.id = payload.id
      data.recordFeature = payload.id
    }
    if (method === 'duplicateRecorderRecord') {
      const input = parse(
        Buffer.from(request.postDataJSON().payload, 'base64url').toString(),
      )
      const original = records.find(row => row.id === input.sourceId)
      expect(original).toBeDefined()
      records.push({
        ...original!,
        id: input.id,
        featureId: 'feature-' + input.id,
        identifierTags: ['#002'],
      })
      editor.id = input.id
      data.duplicateRecorderRecord = input.id
    }
    if (method === 'manageRecorder') {
      const input = parse(
        Buffer.from(request.postDataJSON().payload, 'base64url').toString(),
      )
      const index = records.findIndex(row => row.id === input.id)
      expect(index).toBeGreaterThanOrEqual(0)
      expect(input).toMatchObject({
        revisionId: editor.revisionId,
        version: editor.version,
      })
      if (input.action === 'delete') records.splice(index, 1)
      else records[index].archived = input.action === 'archive'
      data.manageRecorder = undefined
    }
    if (method === 'removeRecorderPhoto') {
      const input = parse(
        Buffer.from(request.postDataJSON().payload, 'base64url').toString(),
      )
      expect(input).toMatchObject({
        id: editor.id,
        revisionId: editor.revisionId,
        version: editor.version,
      })
      expect(editor.photoRevisions).toContain(input.photoRevision)
      editor.photoRevisions = editor.photoRevisions.filter(
        id => id !== input.photoRevision,
      )
      editor.version++
      data.removeRecorderPhoto = editor
    }
    if (method === 'saveRecorder') {
      const payload = parse(
        Buffer.from(request.postDataJSON().payload, 'base64url').toString(),
      )
      expect(payload.id).toBe(editor.id)
      if (payload.placement)
        Object.assign(records.find(row => row.id === payload.id)!, payload.placement)
      const { annotationEdit: annotation, ...edits } = payload
      if (annotation) {
        expect(annotation.previous).toBe(editor.annotation)
        editor.annotation = annotation.value
      }
      Object.assign(editor, edits, { version: editor.version + 1 })
      data.saveRecorder = editor
    }
    if (!method || !Object.hasOwn(data, method))
      throw new Error('Unexpected Recorder remote call')
    await route.fulfill({
      json: { type: 'result', data: stringify({ _: data[method] }) },
    })
  })
  return { account, sessions, records, editor, map }
}

/** Verify the local admin persona used by the managed Recorder browser tests.
 * @param page Managed Chrome page. @returns Once the identity and admin access are confirmed.
 */
async function verifyAdmin(page: Page): Promise<void> {
  await page.request.get('/robots.txt', { headers: { accept: 'text/html' } })
  const admin = await page.request.get('/admin', { headers: { accept: 'text/html' } })
  expect(admin.ok()).toBe(true)
  expect(new URL(admin.url()).pathname).toMatch(/^\/admin(?:\/|$)/)
  expect((await (await page.request.get('/api/auth/get-session')).json()).user.id).toBe(
    'hype-local-agent-admin',
  )
}

/** Opens the bundled Recorder in Chrome with native requests routed through the test origin.
 * @param page Managed Chrome page. @returns Once the Recorder entry page is open.
 */
async function openNativeRecorder(page: Page): Promise<void> {
  await verifyAdmin(page)
  // Chrome shares the backend origin here; use its authenticated fetch in place of Tauri IPC.
  await page.addInitScript(() => {
    Object.defineProperty(window, 'isTauri', { value: true })
    window.RecorderSignIn = { onmessage: null, postMessage: () => {} }
    const browserFetch = window.fetch.bind(window)
    const requests = new Map<number, Response>()
    let serial = 0
    Object.defineProperty(window, '__TAURI_INTERNALS__', {
      value: {
        invoke: async (
          command: string,
          args: Uint8Array | { rid: number },
          options?: { headers?: Record<string, string> },
        ) => {
          if (command === 'plugin:opener|open_url') {
            // Record the Custom Tab request while Android has the approval screen in front.
            const tab = args as unknown as { url: string; with: string }
            document.documentElement.dataset.approvalMode = tab.with
            document.documentElement.dataset.approvalUrl = tab.url
            Object.defineProperty(document, 'hidden', {
              configurable: true,
              value: true,
            })
            return
          }
          if (command === 'plugin:http|fetch') {
            const config = JSON.parse(
              decodeURIComponent(options?.headers?.['client-config'] ?? ''),
            )
            const url = new URL(config.url)
            if (
              ![
                'https://hype.hk',
                'https://fi.tailb49776.ts.net:9443',
                'https://tiles.saanseoi.hk',
              ].includes(url.origin)
            )
              throw new Error('Unexpected native origin')
            const id = ++serial
            if (url.hostname === 'tiles.saanseoi.hk') {
              requests.set(id, await browserFetch(url.href))
            } else if (url.pathname === '/api/auth/sign-out') {
              requests.set(id, new Response())
            } else {
              const response = await browserFetch(url.pathname + url.search, {
                method: config.method,
                headers: config.headers,
                body: ['POST', 'PUT'].includes(config.method)
                  ? (args as Uint8Array<ArrayBuffer>)
                  : undefined,
              })
              requests.set(id, response)
            }
            return id
          }
          const { rid } = args as { rid: number }
          const response = requests.get(rid)
          if (command === 'plugin:http|fetch_send' && response)
            return {
              status: response.status,
              statusText: response.statusText,
              url: response.url,
              headers: [...response.headers],
              rid,
            }
          if (command === 'plugin:http|fetch_read_body' && response) {
            requests.delete(rid)
            const bytes = new Uint8Array(await response.arrayBuffer())
            const chunk = new Uint8Array(bytes.length + 1)
            chunk.set(bytes)
            return bytes.length ? chunk : [1]
          }
          if (command === 'plugin:http|fetch_read_body') return [1]
          if (command.startsWith('plugin:http|fetch_cancel')) {
            requests.delete(rid)
            return
          }
          throw new Error('Unexpected native command')
        },
      },
    })
  })
  const build = join(process.cwd(), 'apps/recorder/build')
  await page.route('**/preferences.js', route =>
    route.fulfill({
      path: join(build, 'preferences.js'),
      contentType: 'text/javascript',
    }),
  )
  await page.route('**/icon.png', route =>
    route.fulfill({ path: join(build, 'icon.png') }),
  )
  await page.route('**/_app/immutable/**', route =>
    route.fulfill({ path: join(build, new URL(route.request().url()).pathname) }),
  )
  await page.route(
    url => url.pathname === '/',
    route =>
      route.fulfill({ path: join(build, 'index.html'), contentType: 'text/html' }),
  )
  await page.goto('/')
}

test('completes same-phone sign-in and restores the account without a pairing code', async ({
  page,
  context,
}) => {
  await useLocationFixture(page)
  let exchanges = 0
  let interruptAccount = true
  await page.route('**/_app/remote/*/recorderAccount', route => {
    if (!exchanges)
      return route.fulfill({ json: { type: 'result', data: '[{"_":1},null]' } })
    if (interruptAccount) {
      interruptAccount = false
      return route.fulfill({ status: 503 })
    }
    return route.fallback()
  })
  // The test shares a local host with HYPE. Mirror the native transport origin at that host.
  await page.route('**/api/auth/recorder/exchange', async route => {
    const response = await route.fetch({
      headers: {
        ...route.request().headers(),
        origin: new URL(route.request().url()).origin,
      },
    })
    expect(response.ok()).toBe(true)
    exchanges++
    await route.fulfill({ response })
  })
  await openNativeRecorder(page)
  await page.getByRole('button', { name: 'Sign in with HYPE' }).click()
  const root = page.locator('html')
  await expect(root).toHaveAttribute('data-approval-mode', 'inAppBrowser')
  const target = new URL((await root.getAttribute('data-approval-url'))!)
  expect(target.pathname).toBe('/recorder/connect/app')
  expect(target.searchParams.has('user_code')).toBe(false)
  // Android may reclaim Recorder while the contributor is in the Custom Tab.
  await page.reload()
  await expect(page.getByRole('button', { name: 'Cancel sign-in' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sign in with HYPE' })).toHaveCount(0)
  const tab = await context.newPage()
  await tab.goto(target.pathname + target.search)
  await expect(tab.getByText(/match.*code/i)).toHaveCount(0)
  await tab.getByRole('button', { name: /Continue as Local agent admin/ }).click()
  const link = tab.getByRole('link', { name: 'Return to Recorder' })
  await expect(link).toHaveAttribute('href', /signin\/return\?.*code=/)
  const callback = (await link.getAttribute('href'))!
  await tab.close()
  // Supply the same one-shot message Android sends to the bundled main frame.
  await page.evaluate(value => {
    window.RecorderSignIn?.onmessage?.(new MessageEvent('message', { data: value }))
  }, callback)
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: 'Sessions' })).toBeVisible()
  expect(exchanges).toBe(1)
})

test('cancels same-phone sign-in and ignores late callbacks', async ({ page }) => {
  await useLocationFixture(page)
  await page.route('**/_app/remote/*/recorderAccount', route =>
    route.fulfill({ json: { type: 'result', data: '[{"_":1},null]' } }),
  )
  let exchanges = 0
  await page.route('**/api/auth/recorder/exchange', route => {
    exchanges++
    return route.fulfill({ status: 401 })
  })
  await openNativeRecorder(page)
  const signIn = page.getByRole('button', { name: 'Sign in with HYPE' })
  await signIn.click()
  const target = new URL(
    (await page.locator('html').getAttribute('data-approval-url'))!,
  )
  const state = target.searchParams.get('state')
  const deliver = (query: string) =>
    page.evaluate(value => {
      window.RecorderSignIn?.onmessage?.(new MessageEvent('message', { data: value }))
    }, 'hk.hype.recorder://signin/return?' + query)
  await deliver('state=unrelated&error=access_denied')
  await expect(page.getByRole('button', { name: 'Cancel sign-in' })).toBeVisible()
  await deliver('state=' + state + '&error=access_denied')
  await expect(signIn).toBeVisible()
  await signIn.click()
  await deliver('state=' + state + '&code=' + 'A'.repeat(43))
  await page.getByRole('button', { name: 'Cancel sign-in' }).click()
  await expect(signIn).toBeVisible()
  expect(exchanges).toBe(0)
})

for (const approve of [true, false]) {
  test(`returns to Recorder after ${approve ? 'approving' : 'declining'} a device request`, async ({
    page,
    baseURL,
  }) => {
    await verifyAdmin(page)
    // Exercise HYPE's approval page with a fresh short-lived grant for each decision.
    const grantResponse = await page.request.post('/api/auth/device/code', {
      headers: { origin: new URL(baseURL!).origin, 'x-hype-recorder': '1' },
      data: { client_id: 'hk.hype.recorder' },
    })
    expect(grantResponse.ok()).toBe(true)
    const { user_code } = await grantResponse.json()
    await page.goto(
      '/recorder/connect?user_code=' +
        encodeURIComponent(user_code) +
        '&return=recorder',
    )
    const decision = page.getByRole('button', {
      name: approve ? 'Connect device' : 'Decline',
    })
    await expect(decision).toBeVisible()
    const result = page.waitForResponse(response =>
      response.url().endsWith('/api/auth/device/' + (approve ? 'approve' : 'deny')),
    )
    await decision.click()
    expect((await result).ok()).toBe(true)
    await expect(
      page.getByRole('link', { name: 'Return to Recorder' }),
    ).toHaveAttribute('href', 'hk.hype.recorder://signin/return')
    await expect(decision).toBeHidden()
  })
}

test.describe('mobile building picker', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })

  test('sorts buildings by street and highlights the tapped address', async ({
    page,
  }) => {
    await useLocationFixture(page)
    await openNativeRecorder(page)
    await page.getByRole('button', { name: 'North tower survey' }).tap()
    await page.getByRole('button', { name: 'Location', exact: true }).tap()
    const building = page.getByRole('button', { name: 'Building', exact: true })
    await building.tap()
    const choices = page.getByRole('dialog', { name: 'Building' })
    const rows = choices.locator('button[aria-pressed]')
    await expect(rows).toHaveText([
      /Unnamed Building\s*2 Kai Tak Road/,
      /North Tower\s*12 Kai Tak Road/,
      /Unnamed Building\s*1 Lung Kong Road/,
      /Arcade/,
    ])
    await rows.first().tap()
    await expect(choices).toBeHidden()
    await expect(building).toContainText('2 Kai Tak Road')
    await building.tap()
    await expect(rows.first()).toHaveAttribute('aria-pressed', 'true')
    await expect(rows.last()).toHaveAttribute('aria-pressed', 'false')
    const themeArtifacts = process.env.DEV_RUNNER_ARTIFACTS
    if (themeArtifacts)
      await page.screenshot({ path: join(themeArtifacts, 'building-picker.png') })
    await page.touchscreen.tap(12, 12)
    await expect(choices).toBeHidden()
    await expect(building).toBeFocused()
    const interior = page.getByRole('button', { name: 'Interior', exact: true })
    const exterior = page.getByRole('button', { name: 'Exterior', exact: true })
    const buildingBox = (await building.boundingBox())!
    for (const mode of [interior, exterior]) {
      const box = (await mode.boundingBox())!
      expect(box.x).toBeGreaterThan(buildingBox.x + buildingBox.width)
      expect(box.y + box.height / 2).toBeCloseTo(buildingBox.y + buildingBox.height / 2)
      await expect(mode.locator('svg')).toBeVisible()
    }
    await interior.tap()
    await building.tap()
    await rows.nth(1).tap()
    await expect(interior).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText('North', { exact: true })).toBeVisible()
    await exterior.tap()
    await building.tap()
    await rows.first().tap()
    await expect(exterior).toHaveAttribute('aria-pressed', 'true')
    await page.reload()
    await page.getByRole('button', { name: 'North tower survey' }).tap()
    await page.getByRole('button', { name: 'Location', exact: true }).tap()
    await building.tap()
    await rows.first().tap()
    await expect(exterior).toHaveAttribute('aria-pressed', 'true')
  })
  test('keeps map modes disabled until a building is selected', async ({ page }) => {
    await useLocationFixture(page, 'premises')
    await openNativeRecorder(page)
    await page.evaluate(() => localStorage.setItem('recorder-last-realm', 'interior'))
    await page.getByRole('button', { name: 'North tower survey' }).tap()
    await page.getByRole('button', { name: 'Location', exact: true }).tap()
    const picker = page.getByRole('button', { name: 'Building', exact: true })
    const interior = page.getByRole('button', { name: 'Interior', exact: true })
    const exterior = page.getByRole('button', { name: 'Exterior', exact: true })
    const empty = page.getByText('Select a building to see its map.')
    await expect(empty).toBeVisible()
    await expect(interior).toBeDisabled()
    await expect(exterior).toBeDisabled()
    if (process.env.DEV_RUNNER_ARTIFACTS)
      await page.screenshot({
        path: join(process.env.DEV_RUNNER_ARTIFACTS, 'recorder-empty-map.png'),
      })
    await picker.tap()
    await page.getByRole('button', { name: /Estate grounds/ }).tap()
    await expect(interior).toBeDisabled()
    await expect(interior).toHaveAttribute('aria-pressed', 'false')
    await expect(exterior).toBeDisabled()
    await expect(empty).toBeVisible()
    await picker.tap()
    await page.getByRole('button', { name: /North Tower/ }).tap()
    await expect(interior).toBeEnabled()
    await expect(exterior).toBeEnabled()
    await expect(empty).toBeHidden()
    await expect(page.getByRole('button', { name: 'Floor plan' })).toBeVisible()
    await expect(
      page.getByText('North Tower', { exact: true }).filter({ visible: true }),
    ).toHaveCount(1)
    await expect(
      page.getByText('12 Kai Tak Road', { exact: true }).filter({ visible: true }),
    ).toHaveCount(1)
  })
  test('pinches and pans the plan and flicks between floors', async ({
    page,
    context,
  }) => {
    await useLocationFixture(page)
    await openNativeRecorder(page)
    await page.getByRole('button', { name: 'North tower survey' }).tap()
    await page.getByRole('button', { name: 'Location', exact: true }).tap()
    await page.getByRole('button', { name: 'Building', exact: true }).tap()
    await page
      .getByRole('dialog', { name: 'Building' })
      .getByRole('button', { name: /North Tower/ })
      .tap()
    await page.getByRole('button', { name: 'Interior', exact: true }).tap()
    const plan = page.getByRole('button', { name: 'Floor plan' })
    await expect(plan).toBeVisible()
    const cdp = await context.newCDPSession(page)
    const touch = (
      type: 'touchStart' | 'touchMove' | 'touchEnd',
      points: { x: number; y: number; id: number }[],
    ) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points })
    const bounds = await plan.boundingBox()
    const x = bounds!.x + bounds!.width / 2,
      y = bounds!.y + bounds!.height / 2
    const width = () =>
      plan.evaluate(el => (el as unknown as SVGSVGElement).viewBox.baseVal.width)
    await expect(plan).toHaveCSS('touch-action', 'none')
    const viewportScale = () => page.evaluate(() => window.visualViewport!.scale)
    const initialScale = await viewportScale()
    async function twistFloor(stacked: boolean): Promise<void> {
      const dx = 32,
        dy = 24,
        radius = 40
      const pivot = { x: Math.round(x - 17), y: Math.round(y + 13) }
      const level = plan.locator('[data-level]').last()
      const reference = await level.evaluate((el, pivot) => {
        const m = (el as unknown as SVGGraphicsElement).getScreenCTM()!
        const p = new DOMPoint(pivot.x, pivot.y).matrixTransform(m.inverse())
        return { x: p.x, y: p.y, angle: (Math.atan2(m.b, m.a) * 180) / Math.PI }
      }, pivot)
      const pose = () =>
        level.evaluate((el, p) => {
          const m = (el as unknown as SVGGraphicsElement).getScreenCTM()!
          const screen = new DOMPoint(p.x, p.y).matrixTransform(m)
          return {
            x: screen.x,
            y: screen.y,
            angle: (Math.atan2(m.b, m.a) * 180) / Math.PI,
          }
        }, reference)
      const points = (a: number, b: number) => [
        { x: pivot.x - a, y: pivot.y - b, id: 1 },
        { x: pivot.x + a, y: pivot.y + b, id: 2 },
      ]
      const fittedWidth = await width()
      await touch('touchStart', points(radius, 0))
      for (const sign of [1, -1, 0]) {
        await touch('touchMove', sign ? points(dx, sign * dy) : points(radius, 0))
        const degrees = (sign * Math.atan2(dy, dx) * 180) / Math.PI
        if (stacked) {
          const slider = page.getByRole('slider', { name: 'Rotation' })
          await expect
            .poll(async () => {
              const actual = Number(await slider.inputValue())
              return Math.abs(((actual - degrees + 540) % 360) - 180)
            })
            .toBeLessThan(1)
        } else {
          await expect
            .poll(async () => (await pose()).angle - reference.angle)
            .toBeCloseTo(degrees, 0)
          await expect
            .poll(async () => {
              const p = await pose()
              return Math.hypot(p.x - pivot.x, p.y - pivot.y)
            })
            .toBeLessThan(2)
        }
        expect(await width()).toBeCloseTo(fittedWidth, 2)
      }
      await touch('touchEnd', [])
    }
    await twistFloor(false)
    const before = await width()
    await touch('touchStart', [
      { x: x - 20, y, id: 1 },
      { x: x + 20, y, id: 2 },
    ])
    await touch('touchMove', [
      { x: x - 48, y, id: 1 },
      { x: x + 48, y, id: 2 },
    ])
    await touch('touchEnd', [])
    await expect.poll(width).toBeLessThan(before)
    expect(await viewportScale()).toBe(initialScale)
    const zoomed = await plan.getAttribute('viewBox')
    await touch('touchStart', [{ x, y, id: 1 }])
    await touch('touchMove', [{ x: x + 30, y: y + 12, id: 1 }])
    await touch('touchEnd', [])
    await expect(plan).not.toHaveAttribute('viewBox', zoomed!)
    const floor = page.getByRole('button', { name: 'Floor', exact: true })
    const rect = await floor.boundingBox()
    const point = { x: rect!.x + rect!.width / 2, y: rect!.y + rect!.height / 2, id: 1 }
    await touch('touchStart', [point])
    await touch('touchMove', [{ ...point, y: point.y - 32 }])
    await touch('touchEnd', [])
    await expect(floor).toContainText('Upper')
    await expect(page.getByRole('dialog', { name: 'Floor' })).toBeHidden()
    // Activate the chooser independently of Chrome's synthesized tap immediately after a native flick.
    await floor.press('Enter')
    await expect(page.getByRole('dialog', { name: 'Floor' })).toBeVisible()
    await page
      .getByRole('dialog', { name: 'Floor' })
      .getByRole('button', { name: 'ALL', exact: true })
      .tap()
    const upper = plan.locator('[data-level="upper"] > path').first()
    await expect(page.getByRole('button', { name: 'Zoom in' })).toHaveCount(0)
    await upper.tap()
    await expect(floor).toContainText('Upper')
    await expect(plan.locator('[data-level]')).toHaveCount(1)
    async function pinchOut(): Promise<void> {
      await touch('touchStart', [
        { x: x - 48, y, id: 1 },
        { x: x + 48, y, id: 2 },
      ])
      await touch('touchMove', [
        { x: x - 21, y, id: 1 },
        { x: x + 21, y, id: 2 },
      ])
      await touch('touchMove', [
        { x: x - 14, y, id: 1 },
        { x: x + 14, y, id: 2 },
      ])
      await touch('touchEnd', [])
    }
    await pinchOut()
    await expect(floor).toContainText('Upper')
    const sampled = await plan.evaluateHandle(element => {
      const upper = element.querySelector('[data-level="upper"]')!
      const frames: { transform: string; view: string }[] = []
      const observer = new MutationObserver(() => {
        const transform = upper.getAttribute('transform')
        const view = element.getAttribute('viewBox')
        if (transform && view) frames.push({ transform, view })
      })
      observer.observe(upper, { attributes: true, attributeFilter: ['transform'] })
      return { frames, stop: () => observer.disconnect() }
    })
    await pinchOut()
    await expect(floor).toContainText('ALL')
    await expect(plan.locator('[data-level]')).toHaveCount(2)
    await expect(page.getByRole('button', { name: 'Zoom in' })).toHaveCount(0)
    const frames = await sampled.evaluate(sample => {
      sample.stop()
      return sample.frames
    })
    if (
      !(await page.evaluate(
        () => matchMedia('(prefers-reduced-motion: reduce)').matches,
      ))
    ) {
      expect(new Set(frames.map(frame => frame.transform)).size).toBeGreaterThan(1)
      expect(new Set(frames.map(frame => frame.view)).size).toBeGreaterThan(1)
    }
    // Orbit the stack from the touch surface, then change layer spacing independently.
    const rotation = page.getByRole('slider', { name: 'Rotation' })
    const tilt = page.getByRole('slider', { name: 'Tilt' })
    const spacing = page.getByRole('slider', { name: 'Floor spacing' })
    const pose = () => upper.locator('..').getAttribute('transform')
    const initialPose = await pose()
    await twistFloor(true)
    const stackBounds = (await plan.boundingBox())!
    const midX = stackBounds.x + stackBounds.width / 2
    const midY = stackBounds.y + stackBounds.height / 2
    await touch('touchStart', [{ x: midX, y: midY, id: 1 }])
    await touch('touchMove', [{ x: midX + 55, y: midY + 32, id: 1 }])
    await touch('touchEnd', [])
    await expect.poll(pose).not.toEqual(initialPose)
    await expect
      .poll(async () => Number(await rotation.inputValue()))
      .toBeGreaterThan(0)
    await expect.poll(async () => Number(await tilt.inputValue())).toBeLessThan(60)
    const orbited = await pose()
    await spacing.press('ArrowRight')
    await expect.poll(pose).not.toEqual(orbited)
    // Spread and translate the contacts together, preserving the exploded selection.
    const previousView = await plan.getAttribute('viewBox')
    await touch('touchStart', [
      { x: midX - 18, y: midY, id: 1 },
      { x: midX + 18, y: midY, id: 2 },
    ])
    await touch('touchMove', [
      { x: midX - 26, y: midY + 28, id: 1 },
      { x: midX + 70, y: midY + 12, id: 2 },
    ])
    await touch('touchEnd', [])
    await expect(plan).not.toHaveAttribute('viewBox', previousView!)
    await expect(floor).toContainText('ALL')
    await page.getByRole('button', { name: 'Reset view' }).tap()
    await expect.poll(pose).toEqual(initialPose)
    await rotation.fill('45')
    await rotation.dispatchEvent('input')
    await tilt.fill('35')
    await tilt.dispatchEvent('input')
    await page.getByRole('button', { name: 'Exterior', exact: true }).tap()
    const model = page.locator('model-viewer')
    await expect(model).toBeVisible()
    await expect
      .poll(() =>
        model.evaluate(el => {
          const orbit = (
            el as import('@google/model-viewer').ModelViewerElement
          ).getCameraOrbit()
          return [
            Math.round((orbit.theta * 180) / Math.PI),
            Math.round((orbit.phi * 180) / Math.PI),
          ]
        }),
      )
      .toEqual([45, 35])
    await page.getByRole('button', { name: 'Interior', exact: true }).tap()
    await rotation.fill('120')
    await rotation.dispatchEvent('input')
    await tilt.fill('50')
    await tilt.dispatchEvent('input')
    await page.getByRole('button', { name: 'Exterior', exact: true }).tap()
    await expect
      .poll(() =>
        model.evaluate(el => {
          const orbit = (
            el as import('@google/model-viewer').ModelViewerElement
          ).getCameraOrbit()
          return [
            Math.round((orbit.theta * 180) / Math.PI),
            Math.round((orbit.phi * 180) / Math.PI),
          ]
        }),
      )
      .toEqual([120, 50])
    await model.evaluate(async el => {
      const viewer = el as import('@google/model-viewer').ModelViewerElement
      viewer.cameraOrbit = '210deg 40deg auto'
      await viewer.updateComplete
      viewer.jumpCameraToGoal()
    })
    await expect
      .poll(() =>
        model.evaluate(el =>
          Math.round(
            ((el as import('@google/model-viewer').ModelViewerElement).getCameraOrbit()
              .theta *
              180) /
              Math.PI,
          ),
        ),
      )
      .toBe(210)
    await page.getByRole('button', { name: 'Interior', exact: true }).tap()
    await expect.poll(async () => Number(await rotation.inputValue())).toBe(210)
    await expect.poll(async () => Number(await tilt.inputValue())).toBe(40)
    const artifacts = process.env.DEV_RUNNER_ARTIFACTS
    if (artifacts)
      await page.screenshot({ path: join(artifacts, 'recorder-floor-stack.png') })
    await cdp.detach()
  })
})

test.describe('Recorder appearance on touch screens', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

  test('keeps light controls readable, dismisses Account, and starts map credits collapsed', async ({
    page,
  }) => {
    await useLocationFixture(page, 'grouped')
    await useStreetFixture(page)
    await openNativeRecorder(page)
    const user = page.getByRole('button', { name: 'User', exact: true })
    const dialog = page.getByRole('dialog', { name: 'Account' })
    await user.tap()
    await dialog.getByRole('button', { name: 'Light · Milque' }).tap()
    const close = dialog.getByRole('button', { name: 'Close account' })
    const ink = 'rgb(23, 63, 74)'
    await expect(close.locator('svg')).toHaveCSS('stroke', ink)
    const artifacts = process.env.DEV_RUNNER_ARTIFACTS
    if (artifacts)
      await page.screenshot({ path: join(artifacts, 'recorder-light-account.png') })
    await dialog.getByRole('heading', { name: 'Account' }).tap()
    await expect(dialog).toBeVisible()
    await page.touchscreen.tap(4, 4)
    await expect(dialog).toBeHidden()
    await expect(user).toBeFocused()
    await user.tap()
    await close.tap()
    await expect(dialog).toBeHidden()
    const session = page.getByRole('button', { name: 'North tower survey' })
    await expect(session.getByText('North tower survey')).toHaveCSS('color', ink)
    await session.tap()
    await expect(page.getByRole('heading', { name: 'North tower survey' })).toHaveCSS(
      'color',
      ink,
    )
    const mapButton = page.getByRole('button', { name: 'Session map' })
    await expect(mapButton.locator('svg')).toHaveCSS('stroke', ink)
    await mapButton.tap()
    const map = page.getByRole('region', { name: 'Exterior map' })
    const credits = map.locator('details')
    const toggle = credits.locator('summary')
    const osm = credits.getByRole('link', { name: '© OpenStreetMap contributors' })
    await expect(toggle).toBeVisible()
    await expect(credits).toHaveJSProperty('open', false)
    await expect(osm).toBeHidden()
    await expect(credits).toHaveCSS('background-color', 'rgb(16, 18, 27)')
    await toggle.tap()
    await expect(osm).toBeVisible()
    await expect(osm).toHaveAttribute('href', 'https://www.openstreetmap.org/copyright')
    await expect(osm).toHaveCSS('color', 'rgb(244, 240, 250)')
    if (artifacts)
      await credits.screenshot({ path: join(artifacts, 'recorder-map-credit.png') })
    await toggle.tap()
    await expect(credits).toHaveJSProperty('open', false)
    await expect(osm).toBeHidden()
  })
})

test('interrupts a session, selects an interior and reopens its saved record', async ({
  page,
}) => {
  const fixture = process.env.RECORDER_TEST_FIXTURE === '1'
  const session = fixture
    ? 'North tower survey'
    : (process.env.RECORDER_TEST_SESSION ?? '')
  const part = fixture ? 'Lift 2' : (process.env.RECORDER_TEST_PART ?? '')
  const parent = fixture ? 'Building' : (process.env.RECORDER_TEST_PARENT ?? 'Premises')
  test.skip(
    !fixture && (!session.startsWith('[Test]') || !part),
    'Requires a named local test session or the isolated location fixture.',
  )
  test.setTimeout(120_000)
  await page.setViewportSize({ width: 390, height: 844 })
  if (fixture) {
    await useLocationFixture(page)
  } else {
    // Establish and verify the real local admin account before opening the static device bundle.
    await page.request.get('/robots.txt', { headers: { accept: 'text/html' } })
    const admin = await page.request.get('/admin', { headers: { accept: 'text/html' } })
    expect(admin.ok()).toBe(true)
    expect(new URL(admin.url()).pathname).toMatch(/^\/admin(?:\/|$)/)
    expect(
      (await (await page.request.get('/api/auth/get-session')).json()).user.id,
    ).toBe('hype-local-agent-admin')
  }

  await openNativeRecorder(page)
  const testSession = page.getByRole('button', { name: session, exact: false })
  await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0)
  const menu = page.getByRole('navigation', { name: 'Main menu' })
  await expect(menu).toBeVisible()
  await page.getByRole('button', { name: 'User', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Account' })).toBeVisible()
  await expect(page.getByText('researcher@example.test')).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Sign out', exact: true }),
  ).toBeEnabled()
  const themeArtifacts = process.env.DEV_RUNNER_ARTIFACTS
  await expect(
    page.getByRole('combobox', { name: 'Language', exact: true }),
  ).toHaveValue('en')
  const language = page.getByRole('combobox', { name: /^(Language|語言|语言)$/ })
  await expect(language.locator('option')).toHaveText([
    'English',
    '繁體中文',
    '简体中文',
  ])
  await language.selectOption('zh-Hant')
  await expect(page.getByRole('dialog', { name: '帳戶' })).toBeVisible()
  await language.selectOption('zh-Hans')
  await expect(page.getByRole('dialog', { name: '账户' })).toBeVisible()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans')
  await page.getByRole('button', { name: '使用者', exact: true }).click()
  await expect(language).toHaveValue('zh-Hans')
  await language.selectOption('en')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'hype-dark')
  if (themeArtifacts)
    await page.screenshot({ path: join(themeArtifacts, 'account-nebula.png') })
  await page.getByRole('button', { name: 'Light · Milque', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'breadline-light')
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(248, 244, 237)')
  await expect(page.getByRole('dialog', { name: 'Account' })).toHaveCSS(
    'background-color',
    'rgb(255, 253, 250)',
  )
  if (themeArtifacts)
    await page.screenshot({ path: join(themeArtifacts, 'account-milque.png') })
  await page.getByRole('button', { name: 'Close account' }).click()
  await page.reload()
  await expect(testSession).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'breadline-light')
  if (themeArtifacts)
    await page.screenshot({ path: join(themeArtifacts, 'sessions-milque.png') })
  await page.evaluate(() => window.scrollTo(0, 400))
  await expect(menu).toBeInViewport()
  await page.evaluate(() => window.scrollTo(0, 150))
  await expect(menu).toBeInViewport()
  await page.evaluate(() => window.scrollTo(0, 0))
  await testSession.click()
  const skeleton = page.getByRole('status', { name: 'Loading session', exact: true })
  await expect(skeleton).toBeVisible()
  await expect(skeleton).toHaveCount(0)
  await expect(page.getByRole('heading', { name: session })).toBeVisible()
  const interrupt = page.getByRole('button', { name: 'Interrupt session' })
  await interrupt.click()
  await expect(testSession).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await testSession.click()
  const location = page.getByRole('button', { name: 'Location', exact: true })
  await expect(page.getByRole('button', { name: 'Record', exact: true })).toBeVisible()
  const before = await page.getByRole('list').locator('li:has(button)').count()
  const artifacts = process.env.DEV_RUNNER_ARTIFACTS
  await location.click()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(page.getByRole('list').locator('li:has(button)')).toHaveCount(before)
  await location.click()
  await expect(
    page.getByRole('button', { name: 'Interior', exact: true }),
  ).toHaveAttribute('aria-pressed', 'false')
  const building = page.getByRole('button', { name: 'Building', exact: true })
  await building.click()
  await page.getByRole('searchbox').fill(fixture ? 'North Tower' : parent)
  await page
    .getByRole('dialog', { name: 'Building' })
    .locator('button[aria-pressed]')
    .first()
    .click()
  await page.getByRole('button', { name: 'Interior', exact: true }).click()
  const plan = page.getByRole('button', { name: 'Floor plan' })
  await expect(plan.locator('image')).toBeVisible()
  const floor = page.getByRole('button', { name: 'Floor', exact: true })
  await floor.press('ArrowDown')
  await expect(floor).toContainText('Upper')
  await floor.press('ArrowUp')
  if (fixture) {
    const fitted = await plan.getAttribute('viewBox')
    await plan.dblclick()
    await expect(plan).not.toHaveAttribute('viewBox', fitted!)
    const viewport = (await plan.boundingBox())!
    await plan.click({ position: { x: 12, y: viewport.height / 2 } })
    await expect(plan).toHaveAttribute('viewBox', fitted!)
    await expect(page.getByRole('heading', { name: part })).toHaveCount(0)
  }
  await plan.dblclick()
  await expect(page.getByRole('heading', { name: part })).toBeVisible()
  await plan.click()
  if (fixture) {
    await page.getByRole('button', { name: 'Exterior', exact: true }).click()
    await page.getByRole('button', { name: 'Interior', exact: true }).click()
    await expect(page.getByRole('heading', { name: part })).toBeVisible()
  }
  if (themeArtifacts)
    await page.screenshot({ path: join(themeArtifacts, 'recorder-interior.png') })
  await page.getByRole('button', { name: 'Accept', exact: true }).click()
  await expect(page.getByRole('button', { name: /^Status/ })).toHaveAttribute(
    'aria-expanded',
    'false',
  )
  await expect(page.getByRole('button', { name: /^Fields/ })).toHaveAttribute(
    'aria-expanded',
    'true',
  )
  if (fixture) {
    await expect(
      page.getByRole('heading', { name: 'Lift 2, G/F, 12 Kai Tak Road' }),
    ).toBeVisible()
    await expect(page.getByText('#001', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: /^Details/ }).click()
    await page.getByLabel('Title', { exact: true }).fill('Painted shop sign')
    await page
      .getByLabel('Description', { exact: true })
      .fill('Red letters above the lift.')
    await page
      .getByRole('group', { name: 'Condition' })
      .getByRole('button', { name: 'Degraded' })
      .click()
    await page.getByLabel('notes', { exact: true }).fill('Observed during survey')
    await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeEnabled()
    await page.goBack()
    await page.getByRole('button', { name: /Lift 2.*E.*#001/ }).click()
    await expect(page.getByLabel('notes', { exact: true })).toHaveValue(
      'Observed during survey',
    )
    const detailsButton = page.getByRole('button', { name: /^Details/ })
    await expect(detailsButton).toContainText('Painted shop sign')
    await expect(detailsButton).toContainText('5 words')
    await expect(detailsButton).not.toContainText('Red letters')
    await detailsButton.click()
    await expect(page.getByLabel('Title', { exact: true })).toHaveValue(
      'Painted shop sign',
    )
    await expect(page.getByLabel('Description', { exact: true })).toHaveValue(
      'Red letters above the lift.',
    )
    await page.getByLabel('count', { exact: true }).fill('0')
    await page.getByLabel('From', { exact: true }).fill('24:00')
    await page.getByLabel('To', { exact: true }).fill('25:00')
    await page.getByRole('button', { name: 'Add number' }).click()
    await page.getByLabel('phone 1', { exact: true }).fill('+85212345678')
    await page.getByRole('button', { name: 'Add link', exact: true }).click()
    await page.getByLabel('Label', { exact: true }).fill('Reference')
    await page.getByLabel('URL', { exact: true }).fill('https://example.com')
    await page.getByRole('button', { name: /^Status/ }).click()
    await page.getByRole('button', { name: 'Place', exact: true }).click()
    await page
      .getByRole('group', { name: 'Draft', exact: true })
      .getByRole('button', { name: 'No', exact: true })
      .click()
    if (artifacts)
      await page.screenshot({
        path: join(artifacts, 'recorder-editor.png'),
        fullPage: true,
      })
  }
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Record', exact: true })).toBeVisible()
  await expect(page.getByRole('list').locator('li:has(button)')).toHaveCount(before + 1)
  if (fixture) {
    await page.getByRole('button', { name: /Lift 2.*E.*#001/ }).click()
    await expect(
      page
        .getByRole('group', { name: 'Condition' })
        .getByRole('button', { name: 'Degraded' }),
    ).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByLabel('notes', { exact: true })).toHaveValue(
      'Observed during survey',
    )
    await expect(page.getByLabel('From', { exact: true })).toHaveValue('24:00')
    await expect(page.getByLabel('To', { exact: true })).toHaveValue('25:00')
    await page.goBack()
    await page.getByRole('button', { name: 'Record locator' }).click()
    await expect(page.getByRole('img', { name: 'Floor plan' })).toBeVisible()
    await page.goBack()
    await expect(
      page.getByRole('button', { name: 'Record', exact: true }),
    ).toBeVisible()
  }
  await page.reload()
  await testSession.click()
  await expect(page.getByRole('list').locator('li:has(button)')).toHaveCount(before + 1)
  if (fixture) {
    await interrupt.click()
    await page.getByRole('button', { name: 'User', exact: true }).click()
    await expect(
      page.getByRole('dialog', { name: 'Account' }).locator('img'),
    ).toHaveJSProperty('complete', true)
    await page.getByRole('button', { name: 'Dark · Nebula', exact: true }).click()
    await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(8, 9, 14)')
    await page.getByRole('button', { name: 'Sign out', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Sign in with HYPE' })).toBeVisible()
  }
})

test('reuses cached models and floor plans after restarting Recorder', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await useLocationFixture(page)
  await openNativeRecorder(page)
  async function selectBuilding(): Promise<void> {
    await page.getByRole('button', { name: 'North tower survey' }).click()
    await page.getByRole('button', { name: 'Location', exact: true }).click()
    await page.getByRole('button', { name: 'Building', exact: true }).click()
    await page
      .getByRole('dialog', { name: 'Building' })
      .getByRole('button', { name: /North Tower/ })
      .click()
  }

  const interior = page.getByRole('button', { name: 'Interior', exact: true })
  const exterior = page.getByRole('button', { name: 'Exterior', exact: true })
  const plan = page.getByRole('button', { name: 'Floor plan' })
  const facade = page.getByRole('button', { name: 'Facade', exact: true })
  await selectBuilding()
  // A damaged release must be retryable at the same content-addressed URL.
  await page.route('**/releases/*', route => route.fulfill({ json: {} }), { times: 1 })
  await interior.click()
  await page.getByRole('button', { name: 'Retry floor plan' }).click()
  await expect(plan).toBeVisible()
  // A glTF can parse as JSON and still fail when the viewer resolves its dependencies.
  await page.route(
    '**/assembly.gltf',
    route => route.fulfill({ json: { buffers: [{ uri: 'invalid-resource' }] } }),
    { times: 1 },
  )
  // Hold the real viewer in its pending state until both motion preferences have been checked.
  let releasePlacement!: () => void
  const pendingPlacement = new Promise<void>(resolve => {
    releasePlacement = resolve
  })
  await page.route(
    '**/placement.json*',
    async route => {
      await pendingPlacement
      await route.fallback()
    },
    { times: 1 },
  )
  const loading = page.getByRole('status', { name: 'Loading building exterior model' })
  const animationCount = () =>
    loading.evaluate(el => el.getAnimations({ subtree: true }).length)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  try {
    await exterior.click()
    await expect(loading).toBeVisible()
    await expect.poll(animationCount).toBeGreaterThan(0)
    const artifacts = process.env.DEV_RUNNER_ARTIFACTS
    if (artifacts)
      await loading.screenshot({ path: join(artifacts, 'building-model-loading.png') })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect.poll(animationCount).toBe(0)
    await expect(loading.locator('svg')).toBeVisible()
  } finally {
    releasePlacement()
  }
  const retry = page.getByRole('button', { name: 'Retry', exact: true })
  await expect(retry).toBeVisible()
  await expect(loading).toHaveCount(0)
  await retry.click()
  await expect(facade).toBeEnabled({ timeout: 45000 })
  await expect(loading).toHaveCount(0)

  // Keep the account and placement checks online, and make every asset download fail.
  const downloads: string[] = []
  await page.route(
    /\/(?:releases\/[^/]+|assembly\.gltf|mesh\.bin|wall\.png)$/,
    route => {
      downloads.push(route.request().url())
      return route.fulfill({ status: 503 })
    },
  )
  await page.reload()
  await selectBuilding()
  await interior.click()
  await expect(plan).toBeVisible()
  await expect(plan.locator('image')).toHaveAttribute('href', /^data:image\/png/)
  await page.evaluate(() => {
    document.documentElement.dataset.theme = 'breadline-light'
  })
  const unitLabel = plan.locator('text').filter({ hasText: 'L2' }).first()
  await expect(unitLabel).toHaveCSS('fill', 'rgb(23, 63, 74)')
  await plan.click()
  await expect(unitLabel).toHaveCSS('fill', 'rgb(255, 255, 255)')
  await expect(page.getByRole('heading', { name: 'Lift 2' })).toBeVisible()
  await plan.dblclick()
  const viewBox = (await plan.getAttribute('viewBox'))!
  const originalPlan = await plan.elementHandle()
  await exterior.click()
  await expect(facade).toBeEnabled({ timeout: 45000 })
  expect(downloads).toEqual([])
  await facade.click()
  await page
    .getByRole('dialog', { name: 'Facade' })
    .getByRole('button', { name: /of 1/ })
    .click()
  const originalModel = await page.locator('model-viewer').elementHandle()
  const placements: string[] = []
  await page.route('**/placement.json*', route => {
    placements.push(route.request().url())
    return route.fulfill({ status: 403 })
  })
  await interior.click()
  await expect(plan).toHaveAttribute('viewBox', viewBox)
  expect(await plan.evaluate((node, original) => node === original, originalPlan)).toBe(
    true,
  )
  await expect(unitLabel).toHaveCSS('fill', 'rgb(255, 255, 255)')
  await expect(page.getByRole('heading', { name: 'Lift 2' })).toBeVisible()
  if (process.env.DEV_RUNNER_ARTIFACTS)
    await plan.screenshot({
      path: join(process.env.DEV_RUNNER_ARTIFACTS, 'recorder-selected-light-unit.png'),
    })
  await exterior.click()
  await expect(page.getByRole('button', { name: 'Return to 3D model' })).toBeVisible()
  expect(
    await page
      .locator('model-viewer')
      .evaluate((node, original) => node === original, originalModel),
  ).toBe(true)
  expect(placements).toEqual([])

  // Leaving the picker releases both views. A new visit revalidates the building metadata.
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect.poll(() => originalPlan!.evaluate(node => node.isConnected)).toBe(false)
  await expect.poll(() => originalModel!.evaluate(node => node.isConnected)).toBe(false)
  await page.getByRole('button', { name: 'Location', exact: true }).click()
  await page.getByRole('button', { name: 'Building', exact: true }).click()
  await page
    .getByRole('dialog', { name: 'Building' })
    .getByRole('button', { name: /North Tower/ })
    .click()
  await expect(page.getByRole('alert')).toHaveText('Could not load facade information.')
  await expect(page.locator('model-viewer')).toHaveCount(0)

  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await page.getByRole('button', { name: 'Interrupt session' }).click()
  await page.getByRole('button', { name: 'User', exact: true }).click()
  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Sign in with HYPE' })).toBeVisible()
  expect(await page.evaluate(() => caches.keys())).toContainEqual(
    expect.stringMatching(/^hype-recorder-assets-/),
  )
})

test('shares the remodeled imagery setting between 3D and facade views', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await useLocationFixture(page)
  // A single wall has registered red original, green custom and blue AI materials.
  const glb = readFileSync(
    join(process.cwd(), 'apps/recorder/tests/fixtures/comparison-wall.glb'),
  )
  const file = 'comparison-' + createHash('sha256').update(glb).digest('hex') + '.glb'
  await page.route('**/north/*/placement.json*', route =>
    route.fulfill({
      json: {
        comparisonFile: file,
        alignments: { [file]: { revision: 1, frontViewId: 'view-1', lines: [] } },
      },
    }),
  )
  await page.route('**/' + file, route =>
    route.fulfill({ body: glb, contentType: 'model/gltf-binary' }),
  )
  await openNativeRecorder(page)
  await page.getByRole('button', { name: 'North tower survey' }).click()
  await page.getByRole('button', { name: 'Location', exact: true }).click()
  await page.getByRole('button', { name: 'Building', exact: true }).click()
  await page
    .getByRole('dialog', { name: 'Building' })
    .getByRole('button', { name: /North Tower/ })
    .click()
  const exterior = page.getByRole('button', { name: 'Exterior', exact: true })
  await exterior.click()
  const slider = page.getByRole('slider', { name: 'Model imagery' })
  const labels = slider.locator('..').getByRole('button')
  await expect(labels).toHaveText(['LandsD', 'Site Photos', 'AI'])
  await expect(slider).toBeEnabled({ timeout: 45000 })
  await expect(slider).toHaveValue('2')
  expect(
    await slider.evaluate(el =>
      [...(el as HTMLInputElement).list!.options].map(o => o.value),
    ),
  ).toEqual(['0', '1', '2'])
  const track = (await slider.boundingBox())!
  const center = track.x + track.width / 2
  const middle = (await labels.nth(1).boundingBox())!
  expect(middle.x + middle.width / 2).toBeCloseTo(center, 0)
  const touch = await page.context().newCDPSession(page)
  await touch.send('Emulation.setTouchEmulationEnabled', { enabled: true })
  const y = track.y + track.height / 2
  async function touchTrack(x: number, dragTo?: number): Promise<void> {
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y }],
    })
    if (dragTo !== undefined)
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: dragTo, y }],
      })
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  await touchTrack(center + 10)
  await expect(slider).toHaveValue('1')
  await touchTrack(center, center - track.width / 4)
  expect(Number(await slider.inputValue())).toBeGreaterThan(0.4)
  expect(Number(await slider.inputValue())).toBeLessThan(0.6)
  await touchTrack(track.x + 15)
  await expect(slider).toHaveValue('0')
  await touchTrack(track.x + track.width - 15)
  await expect(slider).toHaveValue('2')
  await touch.detach()
  const facade = page.getByRole('button', { name: 'Facade', exact: true })
  await expect(facade).toBeEnabled()
  await expect(facade).not.toContainText('Facade')
  if (process.env.DEV_RUNNER_ARTIFACTS)
    await page.screenshot({
      path: join(process.env.DEV_RUNNER_ARTIFACTS, 'recorder-imagery-controls.png'),
    })
  const model = page.locator('model-viewer')
  await expect(page.getByRole('img', { name: /^Model heading/ })).toBeVisible()
  await slider.focus()
  await slider.press('End')
  await facade.click()
  await page
    .getByRole('dialog', { name: 'Facade' })
    .getByRole('button', { name: /of 1/ })
    .click()
  await expect(model).toHaveAttribute('interaction-prompt', 'none')
  await expect(page.getByText('Model compass')).toHaveCount(0)
  await expect(slider).toHaveValue('2')
  await slider.press('Home')
  await page.getByRole('button', { name: 'Return to 3D model' }).click()
  await expect(slider).toHaveValue('0')
  await expect(model).toHaveAttribute('interaction-prompt', 'auto')
  await slider.press('End')
  await slider.press('ArrowLeft')
  const previousFace = await facade.innerText()
  const release = Promise.withResolvers<void>()
  await page.route('**/arcade/*/placement.json*', async route => {
    await release.promise
    await route.fallback()
  })
  async function chooseBuilding(name: string) {
    await page.getByRole('button', { name: 'Building', exact: true }).click()
    await page
      .getByRole('dialog', { name: 'Building' })
      .getByRole('button', { name: new RegExp(name) })
      .click()
  }
  await chooseBuilding('Arcade')
  try {
    await expect(facade).toBeDisabled()
    expect(await facade.innerText()).toBe(previousFace)
    await expect(slider).toBeDisabled()
    await expect(slider).toHaveValue('1.99')
  } finally {
    release.resolve()
  }
  await expect(facade).toBeEnabled()
  await expect(facade).toContainText('East')
  await expect(facade).toContainText('Front')
  await expect(slider).toBeDisabled()
  await expect(slider).toHaveValue('0')
  const compass = page.getByRole('img', { name: 'Model heading: 270°' })
  await expect(compass).toBeVisible()
  const artifacts = process.env.DEV_RUNNER_ARTIFACTS
  if (artifacts)
    await page.screenshot({ path: join(artifacts, 'recorder-exterior-compass.png') })
  await model.evaluate(async el => {
    const viewer = el as import('@google/model-viewer').ModelViewerElement
    viewer.cameraOrbit = '180deg 75deg auto'
    await viewer.updateComplete
    viewer.jumpCameraToGoal()
  })
  await expect(page.getByRole('img', { name: 'Model heading: 180°' })).toBeVisible()
  await chooseBuilding('North Tower')
  await expect(slider).toBeEnabled()
  await expect(slider).toHaveValue('1.99')
  await slider.press('Home')
  await page.getByRole('button', { name: 'Interior', exact: true }).click()
  await exterior.click()
  await expect(slider).toHaveValue('0')
})

test('selects a model wall and restores its facade marker', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await useLocationFixture(page)
  await openNativeRecorder(page)
  await page.getByRole('button', { name: 'North tower survey' }).click()
  await page.getByRole('button', { name: 'Location', exact: true }).click()
  await page.getByRole('button', { name: 'Building', exact: true }).click()
  await page
    .getByRole('dialog', { name: 'Building' })
    .getByRole('button', { name: /North Tower/ })
    .click()
  await page.getByRole('button', { name: 'Exterior', exact: true }).click()
  await expect(page.getByRole('button', { name: '3D', exact: true })).toHaveCount(0)
  const modelBack = page.getByRole('button', { name: 'Return to 3D model' })
  await expect(modelBack).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Facade', exact: true })).toBeEnabled({
    timeout: 45000,
  })
  const model = page.locator('model-viewer')
  // A stationary camera with a 25% wider finger span should magnify by exactly 25%.
  const pinch = await page.context().newCDPSession(page)
  await pinch.send('Emulation.setTouchEmulationEnabled', {
    enabled: true,
    maxTouchPoints: 2,
  })
  const modelBounds = (await model.boundingBox())!
  const cx = Math.round(modelBounds.x + modelBounds.width / 2)
  const cy = Math.round(modelBounds.y + modelBounds.height / 2)
  const span = (half: number) => [
    { x: cx - half, y: cy, id: 1 },
    { x: cx + half, y: cy, id: 2 },
  ]
  const cameraScale = () =>
    model.evaluate(el => {
      const v = el as import('@google/model-viewer').ModelViewerElement
      return (
        1 / (v.getCameraOrbit().radius * Math.tan((v.getFieldOfView() * Math.PI) / 360))
      )
    })
  const startScale = await cameraScale()
  await pinch.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: span(40),
  })
  for (const half of [50, 60, 40]) {
    await pinch.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: span(half),
    })
    await expect
      .poll(async () => (await cameraScale()) / startScale)
      .toBeCloseTo(half / 40, 2)
  }
  await pinch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect(modelBack).toBeHidden()
  await pinch.detach()
  async function tapMesh() {
    const point = await model.evaluate(async el => {
      // A tap must land inside the triangle after the facade camera has settled.
      const viewer = el as import('@google/model-viewer').ModelViewerElement
      await viewer.updateComplete
      viewer.jumpCameraToGoal()
      await new Promise(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      )
      const r = el.getBoundingClientRect()
      for (let y = 0.15; y < 0.9; y += 0.025) {
        for (let x = 0.15; x < 0.9; x += 0.025) {
          const cx = Math.round(r.x + x * r.width),
            cy = Math.round(r.y + y * r.height)
          const hit = viewer.positionAndNormalFromPoint(cx, cy)
          if (
            hit &&
            hit.position.x > 0.12 &&
            hit.position.y > 0.12 &&
            hit.position.x + hit.position.y < 0.85
          )
            return { x: cx, y: cy }
        }
      }
      throw Error('No visible interior point on the fixture wall')
    })
    await page.mouse.click(point.x, point.y)
  }
  await tapMesh()
  await expect(modelBack).toBeVisible()
  await expect(model).toHaveJSProperty('zoomSensitivity', 0.65)
  await modelBack.click()
  await expect(modelBack).toHaveCount(0)
  await expect(model).toHaveJSProperty('zoomSensitivity', 1)
  await tapMesh()
  await expect(modelBack).toBeVisible()
  await tapMesh()
  await expect(page.getByLabel('Map marker')).toBeVisible()
  await page.getByRole('button', { name: 'Interior', exact: true }).click()
  await page.getByRole('button', { name: 'Floor plan', exact: true }).click()
  await page.getByRole('button', { name: 'Exterior', exact: true }).click()
  await expect(page.getByLabel('Map marker')).toBeVisible()
  if (process.env.DEV_RUNNER_ARTIFACTS)
    await page.screenshot({
      path: join(process.env.DEV_RUNNER_ARTIFACTS, 'recorder-facade.png'),
    })
  await page.getByRole('button', { name: 'Accept', exact: true }).click()
  await expect(page.getByRole('heading', { name: '12 Kai Tak Road' })).toBeVisible()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Record', exact: true })).toBeVisible()
  await expect(page.getByRole('list').locator('li:has(button)')).toHaveCount(1)
  await page.getByRole('button', { name: 'Record locator' }).click()
  await expect(page.getByLabel('Map marker')).toBeVisible({ timeout: 45000 })
  const marker = page.getByLabel('Map marker')
  const savedPoint = await model
    .locator('[slot="hotspot-cross"]')
    .getAttribute('data-position')
  const before = (await marker.boundingBox())!
  const rect = (await model.boundingBox())!
  const start = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
  const touch = await page.context().newCDPSession(page)
  await touch.send('Emulation.setTouchEmulationEnabled', { enabled: true })
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [start],
  })
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: start.x + 42, y: start.y + 24 }],
  })
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await touch.detach()
  await expect
    .poll(async () => (await marker.boundingBox())!.x - before.x)
    .toBeGreaterThan(25)
  await expect
    .poll(async () => (await marker.boundingBox())!.y - before.y)
    .toBeGreaterThan(12)
  await expect(model.locator('[slot="hotspot-cross"]')).toHaveAttribute(
    'data-position',
    savedPoint!,
  )
  await modelBack.click()
  await expect(marker).toBeInViewport()
  await expect(model.locator('[slot="hotspot-cross"]')).toHaveAttribute(
    'data-position',
    savedPoint!,
  )
  if (process.env.DEV_RUNNER_ARTIFACTS)
    await page.screenshot({
      path: join(process.env.DEV_RUNNER_ARTIFACTS, 'recorder-model-marker.png'),
    })
  await model.evaluate(el => {
    const viewer = el as import('@google/model-viewer').ModelViewerElement
    viewer.cameraOrbit = viewer.getCameraOrbit().theta + Math.PI + 'rad 90deg auto'
    viewer.jumpCameraToGoal()
  })
  await expect(marker).toBeHidden()
})

test('edits and reopens single and multiple fixed-choice properties', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await useLocationFixture(page, true)
  await openNativeRecorder(page)
  await page.getByRole('button', { name: 'North tower survey' }).click()
  const entry = page.getByRole('button', { name: 'Survey 1', exact: true })
  await entry.click()

  const single = page.getByRole('group', { name: 'Condition' })
  const good = single.getByRole('button', { name: 'Preserved' })
  const poor = single.getByRole('button', { name: 'Degraded' })
  const multi = page.getByRole('group', { name: 'Materials' })
  const metal = multi.getByRole('button', { name: 'Metal' })
  const glass = multi.getByRole('button', { name: 'Acrylic' })
  const mixed = multi.getByRole('button', { name: 'Mixed', exact: true })
  const buttons = single.getByRole('button')
  await expect(buttons).toHaveText(['Degraded', 'Weathered', 'Preserved'])
  await expect(buttons.locator('svg')).toHaveCount(3)
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 })
    const tops = await buttons.evaluateAll(nodes =>
      nodes.map(node => node.getBoundingClientRect().top),
    )
    expect(new Set(tops).size).toBe(1)
    await expect(good).toHaveCSS('flex-direction', 'column')
  }
  await expect(good).toHaveAttribute('aria-pressed', 'true')
  await expect(metal).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Clear Condition' })).toHaveCount(0)
  await good.click()
  await expect(good).toHaveAttribute('aria-pressed', 'false')
  await good.click()
  await poor.click()
  await expect(good).toHaveAttribute('aria-pressed', 'false')
  await metal.click()
  await expect(multi.locator('[aria-pressed=true]')).toHaveCount(0)
  await glass.click()
  await mixed.click()
  const save = page.getByRole('button', { name: 'Save', exact: true })
  await save.click()
  await expect(page.getByRole('button', { name: 'Record', exact: true })).toBeVisible()
  await entry.click()
  await expect(poor).toHaveAttribute('aria-pressed', 'true')
  await expect(metal).toHaveAttribute('aria-pressed', 'false')
  await expect(glass).toHaveAttribute('aria-pressed', 'true')
  await expect(mixed).toHaveAttribute('aria-pressed', 'true')
  if (process.env.DEV_RUNNER_ARTIFACTS) {
    await single.scrollIntoViewIfNeeded()
    await page.screenshot({
      path: join(process.env.DEV_RUNNER_ARTIFACTS, 'property-buttons.png'),
    })
  }
  const fields = page.getByRole('button', { name: /^Fields/ })
  await fields.click()
  await expect(fields).toHaveAccessibleName(/Condition: Degraded/)
  await expect(fields.locator('svg')).toHaveCount(3)
  await expect(fields.locator('.sr-only').filter({ hasText: 'Condition' })).toHaveCount(
    1,
  )
  if (process.env.DEV_RUNNER_ARTIFACTS) {
    await fields.screenshot({
      path: join(process.env.DEV_RUNNER_ARTIFACTS, 'collapsed-options.png'),
    })
  }
})

test('saves and clears a record annotation independently of Description', async ({
  page,
}) => {
  await useLocationFixture(page, true)
  await openNativeRecorder(page)
  await page.getByRole('button', { name: 'North tower survey' }).click()
  const entry = page.getByRole('button', { name: 'Survey 1', exact: true })
  const description = page.getByLabel('Description', { exact: true })
  const annotation = page.getByLabel('Annotation', { exact: true })
  for (const value of ['Inspect again after closing.', '', null]) {
    await entry.click()
    await page.getByRole('button', { name: /^Details/ }).click()
    await expect(description).toHaveValue('')
    await expect(annotation).toHaveValue(
      value === '' ? 'Inspect again after closing.' : '',
    )
    if (value === null) break
    await annotation.fill(value)
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(entry).toBeVisible()
  }
})

test('opens an independent duplicate from the record menu with photos first', async ({
  page,
}) => {
  await useLocationFixture(page, true)
  await openNativeRecorder(page)
  await page.getByRole('button', { name: 'North tower survey' }).click()
  await page
    .getByRole('button', { name: 'Survey 1', exact: true })
    .click({ button: 'right' })
  await page.getByRole('button', { name: 'Duplicate record' }).click()
  await expect(
    page.locator('form section').first().getByRole('button', { name: 'Take photo' }),
  ).toBeVisible()
  await page.getByRole('button', { name: /^Details/ }).click()
  await expect(page.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue(
    'Survey 1',
  )
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('#002', { exact: true })).toBeVisible()
})
test('queues every remaining photo on save and retries an interrupted upload', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await useLocationFixture(page, true)
  await openNativeRecorder(page)
  await page.getByRole('button', { name: /North tower survey/ }).click()
  await page.getByRole('button', { name: 'Survey 1', exact: true }).click()
  const camera = page.getByRole('button', { name: 'Take photo' })
  const save = page.getByRole('button', { name: 'Save', exact: true })
  await expect(camera).toBeVisible()
  await expect(save).toHaveCount(0)
  const image = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGM4oWEDAALoAS2IQFllAAAAAElFTkSuQmCC',
    'base64',
  )
  for (const name of ['first.png', 'gallery.png', 'remove.png', 'last.png']) {
    const chooserEvent = page.waitForEvent('filechooser')
    if (name === 'gallery.png')
      await page.getByRole('button', { name: 'Upload photo', exact: true }).click()
    else await camera.click()
    const chooser = await chooserEvent
    expect(await chooser.element().getAttribute('capture')).toBe(
      name === 'gallery.png' ? null : 'environment',
    )
    await chooser.setFiles({ name, mimeType: 'image/png', buffer: image })
  }
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(save).toBeInViewport({ ratio: 1 })
  const strip = page.getByRole('region', { name: 'Photos', exact: true })
  await expect(strip.getByRole('checkbox')).toHaveCount(0)
  await expect(strip.getByRole('button').last()).toHaveText('Upload photo')
  await page.getByRole('button', { name: 'Remove photo 3' }).click()
  await page.goBack()
  await page.getByRole('button', { name: 'Survey 1', exact: true }).click()
  await expect(strip.getByRole('img', { name: /^Preview of photo/ })).toHaveCount(3)
  await expect(page.getByRole('img', { name: 'Preview of photo 1' })).toHaveJSProperty(
    'naturalWidth',
    1,
  )
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.evaluate(() => {
    const start = document.startViewTransition.bind(document)
    document.startViewTransition = (...args) => {
      const transition = start(...args)
      void transition.ready.then(() => {
        document.documentElement.dataset.photoTransition = getComputedStyle(
          document.documentElement,
          '::view-transition-group(recorder-photo)',
        ).animationName
      })
      return transition
    }
  })
  await strip.getByRole('button', { name: 'View photo: Preview of photo 1' }).click()
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.photoTransition))
    .toMatch(/recorder-photo/)

  const viewer = page.getByRole('dialog', { name: 'Photo viewer' })
  await expect(viewer).toBeVisible()
  const stage = viewer.getByRole('region')
  const touch = await page.context().newCDPSession(page)
  await touch.send('Emulation.setTouchEmulationEnabled', {
    enabled: true,
    maxTouchPoints: 2,
  })
  await stage.evaluate(async () => {
    await Promise.all(document.getAnimations().map(a => a.finished.catch(() => {})))
  })
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { x: 155, y: 380, id: 1 },
      { x: 215, y: 380, id: 2 },
    ],
  })
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [
      { x: 110, y: 380, id: 1 },
      { x: 260, y: 380, id: 2 },
    ],
  })
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  const picture = viewer.getByRole('img')
  await expect
    .poll(() => picture.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).a))
    .toBeGreaterThan(1)
  const beforePan = await picture.evaluate(
    el => new DOMMatrix(getComputedStyle(el).transform).e,
  )
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: 150, y: 380, id: 1 }],
  })
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: 200, y: 380, id: 1 }],
  })
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect
    .poll(() => picture.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).e))
    .toBeGreaterThan(beforePan)
  // A pan followed by one tap must stay zoomed. The second nearby tap restores fit and center.
  for (let tap = 1; tap <= 2; tap++) {
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: 180, y: 380, id: 1 }],
    })
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    if (tap === 1)
      expect(
        await picture.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).a),
      ).toBeGreaterThan(1)
  }
  await expect(picture).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)')
  await touch.detach()
  await viewer.getByRole('button', { name: 'Close photo' }).click()
  await expect(viewer).toBeHidden()
  const release = Promise.withResolvers<void>()
  await page.route(
    '**/photos/*',
    async route => {
      await release.promise
      await route.fallback()
    },
    { times: 1 },
  )
  await save.click()
  try {
    await expect(
      page.getByRole('button', { name: 'Record', exact: true }),
    ).toBeVisible()
    await expect(page.getByRole('progressbar', { name: 'Photo uploads' })).toBeVisible()
  } finally {
    release.resolve()
  }
  const queue = page.getByRole('complementary', { name: 'Photo uploads' })
  await queue.getByRole('button', { name: 'Retry' }).click()
  await expect(queue).toHaveCount(0)
  const first = page.getByRole('img', { name: 'Saved photo 1' })
  const card = page.getByRole('button', { name: 'Survey 1', exact: true })
  const cardPhoto = page.getByRole('button', { name: 'View photo: Survey 1' })
  await expect(cardPhoto.locator('img')).toHaveJSProperty('naturalWidth', 1)
  await cardPhoto.hover()
  await page.mouse.down()
  const actions = page
    .getByRole('dialog')
    .filter({ has: page.getByRole('button', { name: 'Delete', exact: true }) })
  await expect(actions).toBeVisible()
  await page.mouse.up()
  await expect(
    actions.getByRole('button', { name: 'Archive', exact: true }),
  ).toHaveCount(0)
  await expect(actions.getByRole('button', { name: 'Duplicate record' })).toHaveCount(0)
  await page.mouse.click(10, 10)
  await expect(actions).toBeHidden()
  const previewUrl = await cardPhoto.locator('img').getAttribute('src')
  await cardPhoto.click()
  await expect(viewer).toBeVisible()
  await expect(viewer.getByRole('img')).not.toHaveAttribute('src', previewUrl!)
  await expect(viewer.getByRole('img')).toHaveJSProperty('naturalWidth', 1)
  await page.getByRole('button', { name: 'Close photo' }).click()
  await expect(card).toContainText('No address recorded')
  await expect(page.getByText('survey-record', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Survey 1', exact: true }).click()
  await expect(
    page
      .getByRole('region', { name: 'Photos', exact: true })
      .getByRole('img', { name: /^Saved photo/ }),
  ).toHaveCount(3)
  await first.scrollIntoViewIfNeeded()
  await expect(first).toHaveJSProperty('naturalWidth', 1)
  await expect(strip.getByRole('img', { name: /^Preview of photo/ })).toHaveCount(0)
  await expect(strip.getByRole('checkbox')).toHaveCount(0)
})

test('resumes an unacknowledged photo after restarting Recorder', async ({ page }) => {
  await useLocationFixture(page, true)
  await openNativeRecorder(page)
  const session = page.getByRole('button', { name: 'North tower survey' })
  const card = page.getByRole('button', { name: 'Survey 1', exact: true })
  await session.click()
  await card.click()
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Upload photo', exact: true }).click()
  await (await chooser).setFiles({
    name: 'last.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGM4oWEDAALoAS2IQFllAAAAAElFTkSuQmCC',
      'base64',
    ),
  })
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  const queue = page.getByRole('complementary', { name: 'Photo uploads' })
  await expect(queue.getByRole('button', { name: 'Retry' })).toBeVisible()
  const retried = page.waitForResponse(
    response => response.url().includes('/photos/') && response.status() === 200,
  )
  await page.reload()
  await retried
  await expect(queue).toHaveCount(0)
  await session.click()
  await card.click()
  await expect(
    page
      .getByRole('region', { name: 'Photos', exact: true })
      .getByRole('img', { name: /^Saved photo/ }),
  ).toHaveCount(1)
})

test('cycles through building and floor groups and keeps the selected index view', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await useLocationFixture(page, 'grouped')
  await openNativeRecorder(page)
  await page.getByRole('button', { name: 'North tower survey' }).click()
  const items = page.getByRole('listitem')
  await expect(items.first()).toContainText('Capture 3')
  const toolbar = page.getByRole('group', { name: 'Record controls' })
  const expand = toolbar.getByRole('button', { name: 'Expand all sections' })
  const collapse = toolbar.getByRole('button', { name: 'Collapse all sections' })
  await expect(collapse).toBeInViewport()
  await expect(expand).toHaveCount(0)
  await expect(collapse).toBeDisabled()
  await expect(collapse).toHaveCSS('opacity', '0.35')
  const icons = toolbar.locator('button svg')
  await expect(icons).toHaveCount(6)
  const positions = await icons.evaluateAll(nodes =>
    nodes.map(node => {
      const { x, y, width, height } = node.getBoundingClientRect()
      return { x, y, width, height, stroke: node.getAttribute('stroke-width') }
    }),
  )
  for (const [index, icon] of positions.entries()) {
    expect(icon.width).toBe(20)
    expect(icon.height).toBe(20)
    expect(icon.y).toBe(positions[0].y)
    expect(icon.stroke).toBe(positions[0].stroke)
    if (index)
      expect(icon.x - positions[index - 1].x).toBeCloseTo(
        positions[1].x - positions[0].x,
        0,
      )
  }
  const location = page.getByRole('button', { name: 'Location', exact: true })
  await expect(location).toHaveText('Choose location')
  await expect(location).toHaveCSS('height', '48px')
  const sortButton = toolbar.getByRole('button', { name: 'Sort records' })
  await sortButton.click()
  const sort = page.getByRole('dialog', { name: 'Sort records' })
  for (const name of [
    'Update time',
    'Street name',
    'Street address',
    'Building',
    'Ascending',
    'Descending',
  ])
    await expect(
      sort.getByRole('button', { name, exact: true }).locator('svg'),
    ).toBeVisible()
  // A dismissal abandons both pending choices and leaves the live order intact.
  for (const dismiss of ['outside', 'Cancel']) {
    await sort.getByRole('button', { name: 'Ascending' }).click()
    await sort.getByRole('button', { name: 'Street address' }).click()
    if (dismiss === 'outside') await page.mouse.click(12, 12)
    else await sort.getByRole('button', { name: dismiss }).click()
    await expect(sort).toBeHidden()
    await expect(items.first()).toContainText('Capture 3')
    await sortButton.click()
    await expect(sort.getByRole('button', { name: 'Update time' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(sort.getByRole('button', { name: 'Descending' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  }
  await sort.getByRole('button', { name: 'Ascending' }).click()
  for (const [field, first] of [
    ['Street address', 'Capture 2'],
    ['Street name', 'Capture 2'],
    ['Building', 'Capture 3'],
  ]) {
    await sort.getByRole('button', { name: field, exact: true }).click()
    await sort.getByRole('button', { name: 'Apply' }).click()
    await expect(items.first()).toContainText(first)
    await sortButton.click()
  }
  await sort.getByRole('button', { name: 'Update time' }).click()
  if (process.env.DEV_RUNNER_ARTIFACTS)
    await page.screenshot({
      path: join(process.env.DEV_RUNNER_ARTIFACTS, 'recorder-sort-sheet.png'),
    })
  await sort.getByRole('button', { name: 'Apply' }).click()
  await expect(items.first()).toContainText('Survey 1')
  const cycle = page.getByRole('button', { name: /^Group records:/ })
  await cycle.click()
  const buildings = page.getByRole('heading', { level: 3 })
  await expect(buildings).toHaveText([
    /2 Kai Tak Road/,
    /North Tower/,
    /No building recorded/,
  ])
  await expect(expand).toHaveCount(0)
  await expect(collapse).toBeEnabled()
  if (process.env.DEV_RUNNER_ARTIFACTS)
    await page.screenshot({
      path: join(process.env.DEV_RUNNER_ARTIFACTS, 'recorder-group-controls.png'),
    })
  const north = buildings.nth(1).getByRole('button')
  await north.click()
  await expect(expand).toHaveCount(0)
  await expect(collapse).toBeEnabled()
  await expect(items).toHaveCount(2)
  await north.click()
  await cycle.click()
  const ground = page.getByRole('button', { name: /Ground floor.*2/ })
  await expect(ground).toBeVisible()
  await expect(page.getByRole('heading', { level: 4, name: /Upper/ })).toBeVisible()
  const floors = (
    await page.getByRole('heading', { level: 4 }).allTextContents()
  ).filter(name => /Ground floor|Mezzanine|Upper/.test(name))
  expect(floors).toEqual([
    expect.stringMatching(/Ground floor/),
    expect.stringMatching(/Mezzanine/),
    expect.stringMatching(/Upper/),
  ])
  await ground.click()
  await expect(items).toHaveCount(4)
  await collapse.click()
  await expect(items).toHaveCount(0)
  await expect(expand).toBeEnabled()
  await expect(collapse).toHaveCount(0)
  await expand.click()
  await expect(expand).toHaveCount(0)
  await expect(collapse).toBeEnabled()
  await expect(items).toHaveCount(6)
  await ground.click()
  await page.getByRole('button', { name: 'Survey 1', exact: true }).click()
  await expect(page.getByRole('button', { name: /^Details/ })).toBeVisible()
  await page.goBack()
  await expect(ground).toHaveAttribute('aria-expanded', 'false')
  await sortButton.click()
  await expect(sort.getByRole('button', { name: 'Ascending' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await sort.getByRole('button', { name: 'Close', exact: true }).click()
  await cycle.click()
  await expect(buildings).toHaveCount(0)
  await expect(items.first()).toContainText('Survey 1')
})

test('requires an address before a new capture and keeps the account menu visible', async ({
  page,
}) => {
  await useLocationFixture(page)
  await openNativeRecorder(page)
  await page.getByRole('button', { name: 'North tower survey' }).click()
  await page.getByRole('button', { name: 'Record', exact: true }).click()
  await expect(
    page.getByRole('dialog', { name: 'Building', exact: true }),
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Accept', exact: true })).toBeDisabled()
  await expect(page.getByRole('navigation', { name: 'Main menu' })).toBeInViewport()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Record', exact: true })).toBeVisible()
})

test('keeps the record identity visible while the editor loads', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await useLocationFixture(page, true)
  await openNativeRecorder(page)
  const release = Promise.withResolvers<void>()
  await page.route('**/_app/remote/*/recorderEditor*', async route => {
    await release.promise
    await route.fallback()
  })
  await page.getByRole('button', { name: 'North tower survey' }).click()
  await page.getByRole('button', { name: 'Survey 1', exact: true }).click()
  const busy = page.getByRole('status', { name: 'Loading record', exact: true })
  try {
    await expect(busy).toBeVisible()
    await expect(page.getByText('Survey 1', { exact: true })).toBeVisible()
    if (process.env.DEV_RUNNER_ARTIFACTS)
      await page.screenshot({
        path: join(process.env.DEV_RUNNER_ARTIFACTS, 'recorder-editor-skeleton.png'),
      })
  } finally {
    release.resolve()
  }
  await expect(busy).toBeHidden()
  await expect(page.getByRole('button', { name: /^Fields/ })).toBeVisible()
})

test('preloads the configured filters after the visible index thumbnails settle', async ({
  page,
}) => {
  await useLocationFixture(page, 'stackFallbacks')
  await useStreetFixture(page)
  const photo = Promise.withResolvers<void>()
  const started = Promise.withResolvers<void>()
  await page.route('**/api/images/revisions/retry*', async route => {
    started.resolve()
    await photo.promise
    await route.fallback()
  })
  const details = Promise.withResolvers<void>()
  let reads = 0
  await page.route('**/_app/remote/*/recorderEditor*', async route => {
    reads++
    await details.promise
    await route.fallback()
  })
  await openNativeRecorder(page)
  await page.getByRole('button', { name: 'North tower survey' }).click()
  await started.promise
  const button = page.getByRole('button', { name: 'Filters', exact: true })
  try {
    await expect(button).toBeEnabled()
    await page.evaluate(
      () =>
        new Promise<void>(resolve =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => requestIdleCallback(() => resolve())),
          ),
        ),
    )
    expect(reads).toBe(0)
    photo.resolve()
    await expect.poll(() => reads).toBe(2)
    await button.click()
    const sheet = page.getByRole('dialog', { name: 'Filters' })
    await expect(sheet.getByRole('status', { name: 'Loading filters' })).toBeVisible()
    await expect(
      sheet.getByRole('button', { name: 'Visitable', exact: true }),
    ).toBeVisible()
    details.resolve()
    await expect(sheet.getByRole('group', { name: 'Materials' })).toBeVisible()
    await sheet.getByRole('button', { name: 'Close', exact: true }).click()
    await button.click()
    await expect(sheet.getByRole('status')).toHaveCount(0)
    expect(reads).toBe(2)
  } finally {
    photo.resolve()
    details.resolve()
  }
})

test('filters records, archives and restores from a long press, then deletes', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await useLocationFixture(page, true)
  await openNativeRecorder(page)
  await page.getByRole('button', { name: 'North tower survey' }).click()
  const card = page.getByRole('button', { name: 'Survey 1', exact: true })
  await page.getByRole('button', { name: 'Filters', exact: true }).click()
  const filters = page.getByRole('dialog', { name: 'Filters' })
  const withoutImages = filters.getByRole('button', {
    name: 'Without images',
    exact: true,
  })
  await withoutImages.click()
  await page.mouse.click(12, 12)
  await expect(filters).toBeHidden()
  await page.getByRole('button', { name: 'Filters', exact: true }).click()
  await expect(withoutImages).toHaveAttribute('aria-pressed', 'false')
  await expect(withoutImages).toHaveCSS('touch-action', 'manipulation')
  for (const theme of ['breadline-light', 'hype-dark']) {
    await page.evaluate(
      theme => (document.documentElement.dataset.theme = theme),
      theme,
    )
    await withoutImages.click()
    await expect(withoutImages).toHaveAttribute('aria-pressed', 'true')
    await expect(withoutImages).toHaveCSS('color', 'rgb(255, 255, 255)')
    // Selection must clear by the next paint, without a fading selected state.
    const cleared = await withoutImages.evaluate(async button => {
      button.click()
      await new Promise(requestAnimationFrame)
      return button.getAttribute('aria-pressed')
    })
    expect(cleared).toBe('false')
    await expect(withoutImages).toHaveCSS(
      'color',
      theme === 'breadline-light' ? 'rgb(23, 63, 74)' : 'rgb(255, 255, 255)',
    )
  }
  await filters.getByRole('button', { name: 'With images', exact: true }).click()
  await filters.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(card).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Filters' }),
  ).toHaveAccessibleDescription('Active filters: 1')
  await page.getByRole('button', { name: 'Filters', exact: true }).click()
  await filters.getByRole('button', { name: 'With images', exact: true }).click()
  await filters.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(card).toBeVisible()
  await card.click()
  await expect(
    page.getByRole('button', { name: 'Close record', exact: true }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Interrupt session' })).toHaveCount(0)
  await expect(page.getByRole('navigation', { name: 'Main menu' })).toBeInViewport()
  await expect(
    page.locator('form section').first().getByRole('button', { name: 'Take photo' }),
  ).toBeVisible()
  const addPhoto = page.getByRole('button', { name: 'Take photo', exact: true })
  const bounds = (await addPhoto.boundingBox())!
  const strip = (await page.getByRole('region', { name: 'Photos' }).boundingBox())!
  expect(bounds.width).toBeLessThan(strip.width * 0.75)
  const uploadBounds = (await page
    .getByRole('button', { name: 'Upload photo', exact: true })
    .boundingBox())!
  expect((bounds.x + uploadBounds.x + uploadBounds.width) / 2).toBeCloseTo(
    strip.x + strip.width / 2,
    0,
  )
  if (process.env.DEV_RUNNER_ARTIFACTS)
    await page.screenshot({
      path: join(process.env.DEV_RUNNER_ARTIFACTS, 'recorder-photo-tiles.png'),
    })
  await page.getByRole('button', { name: 'Global map', exact: true }).click()
  await expect(
    page.getByRole('region', { name: 'Exterior map', exact: true }),
  ).toBeVisible()
  const recordMapBox = (await page
    .getByRole('region', { name: 'Exterior map' })
    .boundingBox())!
  expect(recordMapBox.width).toBe(390)
  expect(Math.abs(recordMapBox.y + recordMapBox.height - 844)).toBeLessThan(2)
  await page.getByRole('button', { name: 'Close map', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Global map' })).toBeVisible()
  await page.getByRole('button', { name: 'Close record', exact: true }).click()
  const editorRequests: string[] = []
  await page.route('**/_app/remote/*/recorderEditor*', route => {
    editorRequests.push(route.request().url())
    return route.abort()
  })
  await card.dispatchEvent('pointerdown', { button: 0, clientX: 60, clientY: 180 })
  const actions = page
    .getByRole('dialog')
    .filter({ has: page.getByRole('button', { name: 'Archive', exact: true }) })
  await expect(actions).toBeVisible()
  expect(editorRequests).toEqual([])
  if (process.env.DEV_RUNNER_ARTIFACTS)
    await page.screenshot({
      path: join(process.env.DEV_RUNNER_ARTIFACTS, 'recorder-actions.png'),
    })
  await card.dispatchEvent('pointerup')
  await page.mouse.click(12, 12)
  await expect(actions).toBeHidden()
  await card.click({ button: 'right' })
  await expect(actions).toBeVisible()
  const archive = Promise.withResolvers<void>()
  const manageUrl = '**/_app/remote/*/manageRecorder*'
  await page.route(
    manageUrl,
    async route => {
      await archive.promise
      await route.fallback()
    },
    { times: 1 },
  )
  await actions.getByRole('button', { name: 'Archive', exact: true }).click()
  try {
    await expect(actions).toHaveCount(0)
    await expect(card).toHaveCount(0)
  } finally {
    archive.resolve()
  }
  await page.getByRole('button', { name: 'Filters', exact: true }).click()
  await filters.getByRole('button', { name: 'Archived', exact: true }).click()
  await filters.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(card).toBeVisible()
  await card.click({ button: 'right' })
  await page.getByRole('button', { name: 'Restore', exact: true }).click()
  await page.getByRole('button', { name: 'Filters', exact: true }).click()
  await filters.getByRole('button', { name: 'Archived', exact: true }).click()
  await filters.getByRole('button', { name: 'Apply', exact: true }).click()
  await card.click({ button: 'right' })
  const rejectDelete = Promise.withResolvers<void>()
  await page.route(
    manageUrl,
    async route => {
      await rejectDelete.promise
      await route.abort()
    },
    { times: 1 },
  )
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  try {
    await expect(card).toHaveCount(0)
    await expect(page.getByRole('dialog')).toHaveCount(0)
  } finally {
    rejectDelete.resolve()
  }
  await expect(card).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('Could not update')
  await card.click({ button: 'right' })
  page.once('dialog', dialog => dialog.accept())
  const deleted = page.waitForResponse(
    response => response.url().includes('/manageRecorder') && response.ok(),
  )
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await deleted
  await expect(card).toHaveCount(0)
})

test('restores records after restart and reconciles the index and editor in the background', async ({
  page,
}) => {
  const { records, editor } = await useLocationFixture(page, true)
  records.push({ id: 'old', featureId: 'old', title: 'Removed capture' })
  await openNativeRecorder(page)
  const session = page.getByRole('button', { name: 'North tower survey' })
  const entry = page.getByRole('button', { name: 'Survey 1', exact: true })
  await session.click()
  await entry.click()
  await expect(page.getByRole('button', { name: /^Fields/ })).toBeVisible()

  const index = Promise.withResolvers<void>()
  const detail = Promise.withResolvers<void>()
  await page.route('**/_app/remote/*/recorderIndex*', async route => {
    await index.promise
    await route.fallback()
  })
  await page.route('**/_app/remote/*/recorderEditor*', async route => {
    await detail.promise
    await route.fallback()
  })
  records[0].title = 'Updated capture'
  records.splice(1, 1, { id: 'new', featureId: 'new', title: 'Added capture' })
  editor.title = 'Updated capture'

  try {
    await page.reload()
    await session.click()
    await expect(entry).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Removed capture', exact: true }),
    ).toBeVisible()
    await entry.click()
    await page.getByRole('button', { name: /^Details/ }).click()
    const title = page.getByLabel('Title', { exact: true })
    await expect(title).toHaveValue('Survey 1')
    detail.resolve()
    await expect(title).toHaveValue('Updated capture')
    await page.getByRole('button', { name: 'Close record' }).click()
    index.resolve()
    await expect(
      page.getByRole('button', { name: 'Updated capture', exact: true }),
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Added capture', exact: true }),
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Removed capture', exact: true }),
    ).toHaveCount(0)
  } finally {
    index.resolve()
    detail.resolve()
  }
})

test('keeps the displayed row and its cached snapshot on unchanged revalidation', async ({
  page,
}) => {
  await useLocationFixture(page, true)
  await openNativeRecorder(page)
  const session = page.getByRole('button', { name: 'North tower survey' })
  await session.click()
  const entry = page.getByRole('button', { name: 'Survey 1', exact: true })
  await entry.click()
  await expect(page.getByRole('button', { name: /^Fields/ })).toBeVisible()

  await page.addInitScript(() => {
    const put = Cache.prototype.put
    Cache.prototype.put = function (key, response) {
      if (String(key).startsWith('/recorder-cache/'))
        document.documentElement.dataset.recordCacheWrite = String(key)
      return put.call(this, key, response)
    }
  })
  const held = Promise.withResolvers<void>()
  await page.route('**/_app/remote/*/recorderIndex*', async route => {
    await held.promise
    await route.fallback()
  })
  try {
    await page.reload()
    await session.click()
    await expect(entry).toBeVisible()
    const cachedRow = await entry.elementHandle()
    // Idle filter preloading starts only after the live index has been applied.
    const refreshed = page.waitForResponse(response =>
      new URL(response.url()).pathname.endsWith('/recorderFilters'),
    )
    held.resolve()
    await refreshed
    await page.getByRole('button', { name: 'Filters', exact: true }).click()
    await expect(page.getByRole('group', { name: 'Materials' })).toBeVisible()
    await page
      .getByRole('dialog', { name: 'Filters' })
      .getByRole('button', { name: 'Close', exact: true })
      .click()
    expect(await entry.evaluate((node, previous) => node === previous, cachedRow)).toBe(
      true,
    )
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-record-cache-write',
      /.+/,
    )
  } finally {
    held.resolve()
  }
})

test('preserves edits made while a cached record refreshes', async ({ page }) => {
  const { editor } = await useLocationFixture(page, true)
  await openNativeRecorder(page)
  await page.getByRole('button', { name: 'North tower survey' }).click()
  const entry = page.getByRole('button', { name: 'Survey 1', exact: true })
  await entry.click()
  await expect(page.getByRole('button', { name: /^Fields/ })).toBeVisible()
  const held = Promise.withResolvers<void>()
  await page.route('**/_app/remote/*/recorderEditor*', async route => {
    await held.promise
    await route.fallback()
  })
  try {
    await page.getByRole('button', { name: 'Close record' }).click()
    await entry.click()
    await page.getByRole('button', { name: /^Details/ }).click()
    const title = page.getByLabel('Title', { exact: true })
    await title.fill('Unsaved field note')
    editor.editable = false
    editor.title = 'Changed on the server'
    held.resolve()
    await expect(title).toBeDisabled()
    await expect(title).toHaveValue('Unsaved field note')
  } finally {
    held.resolve()
  }
})

test('removes cached records on access denial and isolates the next account', async ({
  page,
}) => {
  const { account } = await useLocationFixture(page, true)
  await openNativeRecorder(page)
  const session = page.getByRole('button', { name: 'North tower survey' })
  const entry = page.getByRole('button', { name: 'Survey 1', exact: true })
  await session.click()
  await expect(entry).toBeVisible()
  const index = '**/_app/remote/*/recorderIndex*'
  const denied = Promise.withResolvers<void>()
  await page.route(index, async route => {
    await denied.promise
    await route.fulfill({
      status: 403,
      json: { type: 'error', error: { status: 403, message: 'Session unavailable' } },
    })
  })
  try {
    await page.reload()
    await session.click()
    await expect(entry).toBeVisible()
    denied.resolve()
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(entry).toHaveCount(0)
  } finally {
    denied.resolve()
  }
  // Refill the first contributor's cache, then open the same session as another account.
  await page.unroute(index)
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect(entry).toBeVisible()
  account.id = 'other-user'
  const held = Promise.withResolvers<void>()
  await page.route(index, async route => {
    await held.promise
    await route.fallback()
  })
  try {
    await page.reload()
    await session.click()
    await expect(page.getByRole('status', { name: 'Loading session' })).toBeVisible()
    await expect(entry).toHaveCount(0)
    held.resolve()
    await expect(entry).toBeVisible()
  } finally {
    held.resolve()
  }
})

test('pulls to refresh both indexes only at the top and retains the record view', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 620 })
  const fixture = await useLocationFixture(page, true)
  await openNativeRecorder(page)
  const session = page.getByRole('button', { name: 'North tower survey' })
  await expect(session).toBeVisible()
  const client = await page.context().newCDPSession(page)
  await client.send('Emulation.setTouchEmulationEnabled', {
    enabled: true,
    maxTouchPoints: 2,
  })
  const status = page.getByRole('status', { name: 'Release to refresh' })
  async function drag(dy: number, release = true) {
    const x = 170,
      y = 215
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y }],
    })
    for (const fraction of [0.25, 0.5, 1])
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x, y: y + dy * fraction }],
      })
    if (release)
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      })
  }
  const held = Promise.withResolvers<void>()
  let calls = 0
  await page.route('**/_app/remote/*/recorderSessions*', async route => {
    calls++
    await held.promise
    await route.fallback()
  })
  try {
    await drag(-150)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
    await drag(120)
    await page.evaluate(() => window.scrollTo(0, 0))
    await drag(34)
    expect(calls).toBe(0)
    fixture.sessions[0].name = 'Updated tower survey'
    await drag(120, false)
    await expect(status).toBeVisible()
    expect(calls).toBe(0)
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(page.getByRole('status', { name: 'Refreshing list' })).toBeVisible()
    await expect(session).toBeVisible()
    await drag(120)
    expect(calls).toBe(1)
  } finally {
    held.resolve()
  }
  await page.getByRole('button', { name: 'Updated tower survey' }).click()
  await page.getByRole('button', { name: 'View: Cards' }).click()
  await page
    .getByRole('button', { name: 'Search title, address or description' })
    .click()
  await page.getByRole('searchbox').fill('Survey')
  await page.getByRole('searchbox').blur()
  fixture.records[0].title = 'Survey after refresh'
  await drag(120)
  await expect(
    page.getByRole('button', { name: 'Survey after refresh', exact: true }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'View: List' })).toBeVisible()
  await expect(page.getByRole('searchbox')).toHaveValue('Survey')
  await client.detach()
})

test('retains lists during refresh and switches compact views and fuzzy search', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await useLocationFixture(page, 'grouped')
  await useStreetFixture(page)
  await openNativeRecorder(page)
  const sessionButton = page.getByRole('button', { name: 'North tower survey' })
  const logo = sessionButton.locator('img')
  await expect(logo).toHaveJSProperty('naturalWidth', 1)
  const projectAvatar = await logo.getAttribute('src')
  expect(projectAvatar).toMatch(/^blob:/)
  if (process.env.DEV_RUNNER_ARTIFACTS)
    await page.screenshot({
      path: join(process.env.DEV_RUNNER_ARTIFACTS, 'recorder-session-icons.png'),
    })
  await page.getByRole('button', { name: 'North tower survey' }).click()
  await expect(page.getByRole('listitem')).toHaveCount(6)
  const placeholder = page
    .getByRole('button', { name: 'Survey 1', exact: true })
    .getByRole('img', { name: 'No photo' })
  await expect(placeholder).toBeVisible()
  await expect(placeholder).toHaveAttribute('src', projectAvatar!)
  await expect(placeholder).toHaveJSProperty('naturalWidth', 1)
  await expect(placeholder).toHaveCSS('width', '64px')
  const avatar = await page
    .getByRole('button', { name: 'User', exact: true })
    .boundingBox()
  expect(avatar!.y).toBeLessThan(100)
  const mode = await page.getByRole('button', { name: 'View: Cards' }).boundingBox()
  const search = await page
    .getByRole('button', { name: 'Search title, address or description' })
    .boundingBox()
  expect(Math.abs(mode!.y - search!.y)).toBeLessThan(2)
  await page.getByRole('button', { name: 'View: Cards' }).click()
  await expect(placeholder).toBeVisible()
  await expect(placeholder).toHaveCSS('width', '32px')
  await page.getByRole('button', { name: 'View: List' }).click()
  await expect(page.getByRole('button', { name: 'View: Grid' })).toBeVisible()
  await expect(placeholder).toBeVisible()
  const tile = await placeholder.boundingBox()
  expect(tile?.width).toBe(tile?.height)
  await page
    .getByRole('button', { name: 'Search title, address or description' })
    .click()
  await page.getByRole('searchbox').fill('Survye')
  await expect(page.getByRole('listitem')).toHaveCount(1)
  await page.getByRole('searchbox').fill('')
  await page.getByRole('button', { name: 'Survey 1', exact: true }).click()
  await expect(page.getByRole('button', { name: /^Details/ })).toBeVisible()
  let release!: () => void
  const delayed = new Promise<void>(resolve => {
    release = resolve
  })
  await page.route('**/_app/remote/*/recorderIndex*', async route => {
    await delayed
    await route.fallback()
  })
  await page.goBack()
  await expect(page.getByRole('listitem')).toHaveCount(6)
  await expect(page.getByRole('button', { name: 'View: Grid' })).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Sort records', exact: true }),
  ).toBeInViewport()
  await expect(page.getByRole('status', { name: 'Loading session' })).toHaveCount(0)
  release()
  if (process.env.DEV_RUNNER_ARTIFACTS)
    await page.screenshot({
      path: join(process.env.DEV_RUNNER_ARTIFACTS, 'recorder-grid.png'),
    })
  await page.getByRole('button', { name: 'Session map' }).click()
  await expect(page.getByRole('region', { name: 'Exterior map' })).toBeVisible()
  await expect(
    page.getByRole('button', { name: /records at this location/ }).first(),
  ).toBeVisible()
  await expect(page.getByRole('region', { name: 'Exterior map' })).toHaveAttribute(
    'aria-busy',
    'false',
    { timeout: 25000 },
  )
  const mapBox = await page.getByRole('region', { name: 'Exterior map' }).boundingBox()
  expect(mapBox!.x).toBe(0)
  expect(mapBox!.width).toBe(390)
  expect(Math.abs(mapBox!.y + mapBox!.height - 844)).toBeLessThan(2)
  await expect(page.locator('.maplibregl-ctrl-zoom-in')).toHaveCount(0)
  await expect(page.locator('.maplibregl-ctrl-attrib')).not.toHaveClass(
    /maplibregl-compact-show/,
  )
  const artifacts = process.env.DEV_RUNNER_ARTIFACTS
  if (artifacts)
    await page.screenshot({ path: join(artifacts, 'recorder-session-map.png') })
  const stack = page
    .getByRole('button', { name: /[2-9] records at this location/ })
    .first()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const frames = await stack.evaluate(async btn => {
    const card = btn.previousElementSibling!.querySelector('button')!
    const result = [card.getBoundingClientRect().y]
    btn.click()
    for (let n = 0; n < 30; n++) {
      await new Promise(requestAnimationFrame)
      result.push(card.getBoundingClientRect().y)
    }
    return result
  })
  expect(frames[0] - frames.at(-1)!).toBeGreaterThan(30)
  expect(frames.some(y => y < frames[0] - 1 && y > frames.at(-1)! + 1)).toBe(true)
  await page.getByRole('button', { name: 'Close map' }).click()
  await expect(page.getByRole('button', { name: 'View: Grid' })).toBeVisible()
})

test('recovers a failed thumbnail on the map and opens a photo-less card from its project icon', async ({
  page,
}) => {
  await useLocationFixture(page, 'stackFallbacks')
  await useStreetFixture(page)
  let mapAttempts = 0
  const map = page.getByRole('region', { name: 'Exterior map' })
  await page.route('**/api/images/revisions/retry*', async route => {
    if (await map.isVisible()) mapAttempts++
    if (mapAttempts <= 2) return route.fulfill({ status: 503 })
    return route.fallback()
  })
  await openNativeRecorder(page)
  const session = page.getByRole('button', { name: 'North tower survey' })
  await expect(session.locator('img')).toHaveJSProperty('naturalWidth', 1)
  const logo = await session.locator('img').getAttribute('src')
  await session.click()
  await page.getByRole('button', { name: 'Session map' }).click()
  await map.getByRole('button', { name: '2 records at this location' }).click()
  const photo = map.getByRole('button', { name: 'Retry photo' }).locator('img')
  await expect(photo).toHaveJSProperty('naturalWidth', 1)
  await expect(photo).toHaveCSS('opacity', '1')
  expect(mapAttempts).toBe(3)
  // WebView can reject a retained object URL after the transport has already succeeded.
  const rejected = await photo.getAttribute('src')
  await photo.dispatchEvent('error')
  await expect.poll(() => mapAttempts).toBe(4)
  await expect(photo).not.toHaveAttribute('src', rejected!)
  await expect(photo).toHaveCSS('opacity', '1')
  const card = map.getByRole('button', { name: '62f87cbf-9c70-4530-b2ae-9a18d8b26416' })
  await expect(card).toHaveText('')
  await expect(card.locator('img')).toHaveAttribute('src', logo!)
  await card.click()
  await expect(page.getByRole('button', { name: 'Close record' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Photo viewer' })).toHaveCount(0)
})

test('opens record actions across the header and deletes only the held picture', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const { editor } = await useLocationFixture(page, true)
  editor.photoRevisions.push('first', 'second')
  await page.addInitScript(() => {
    window.RecorderPhotoViewer = {
      postMessage(state) {
        document.documentElement.dataset.nativeViewer = state
      },
    }
  })
  await openNativeRecorder(page)
  await page.getByRole('button', { name: 'North tower survey' }).click()
  const entry = page.getByRole('button', { name: 'Survey 1', exact: true })
  const touch = await page.context().newCDPSession(page)
  await touch.send('Emulation.setTouchEmulationEnabled', {
    enabled: true,
    maxTouchPoints: 2,
  })
  async function pinchPage(): Promise<void> {
    const viewport = page.viewportSize()!
    const x = Math.round(viewport.width / 2),
      y = Math.round(viewport.height / 2)
    const scale = await page.evaluate(() => window.visualViewport!.scale)
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { x: x - 20, y, id: 1 },
        { x: x + 20, y, id: 2 },
      ],
    })
    for (const distance of [30, 50, 80]) {
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [
          { x: x - distance, y, id: 1 },
          { x: x + distance, y, id: 2 },
        ],
      })
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    expect(await page.evaluate(() => window.visualViewport!.scale)).toBe(scale)
  }
  await pinchPage()
  await entry.click()
  await pinchPage()
  await touch.detach()
  const map = page.getByRole('button', { name: 'Global map' })
  const area = (await map.boundingBox())!
  await page.mouse.move(area.x + 10, area.y + 10)
  await page.mouse.down()
  const menu = page
    .getByRole('dialog')
    .filter({ has: page.getByRole('button', { name: 'Delete', exact: true }) })
  await expect(menu.getByRole('button', { name: 'Archive', exact: true })).toBeVisible()
  await page.mouse.up()
  await expect(menu.getByRole('button', { name: 'Duplicate record' })).toBeVisible()
  await menu.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: /^Details/ }).click()
  const title = page.getByLabel('Title', { exact: true })
  await title.fill('Unsaved local title')
  const photo = page.getByRole('button', { name: 'View photo: Saved photo 2' })
  await photo.click()
  const viewer = page.getByRole('dialog', { name: 'Photo viewer' })
  await expect(viewer).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-native-viewer', 'open')
  await page.goBack()
  await expect(viewer).toBeHidden()
  await expect(title).toHaveValue('Unsaved local title')
  await photo.click()
  await expect(viewer).toBeVisible()
  await viewer.getByRole('region').click({ button: 'right' })
  await expect(menu.getByRole('button', { name: 'Delete', exact: true })).toBeVisible()
  await expect(menu.getByRole('button')).toHaveCount(2)
  page.once('dialog', d => d.accept())
  await menu.getByRole('button', { name: 'Delete' }).click()
  await expect(viewer).toBeHidden()
  await expect(page.locator('html')).toHaveAttribute('data-native-viewer', 'closed')
  await expect(photo).toHaveCount(0)
  expect(editor.photoRevisions).toEqual(['first'])
  await expect(title).toHaveValue('Unsaved local title')
  await page
    .getByRole('button', { name: 'View photo: Saved photo 1' })
    .click({ button: 'right' })
  await expect(menu.getByRole('button')).toHaveCount(2)
  await menu.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page
    .getByRole('button', { name: /^View photo:/ })
    .first()
    .click({ button: 'right' })
  await expect(menu.getByRole('button')).toHaveCount(2)
})

test('prefetches one session filter catalogue without opening individual editors', async ({
  page,
}) => {
  const { records } = await useLocationFixture(page, true)
  for (let i = 0; i < 12; i++)
    records.push({ id: 'extra-' + i, featureId: 'feature-' + i, title: 'Extra ' + i })
  const requests: string[] = []
  page.on('request', request => {
    const name = new URL(request.url()).pathname.split('/').at(-1)
    if (name === 'recorderEditor' || name === 'recorderFilters') requests.push(name)
  })
  await openNativeRecorder(page)
  await page.getByRole('button', { name: 'North tower survey' }).click()
  await expect.poll(() => requests).toEqual(['recorderFilters'])
  await page.getByRole('button', { name: 'Filters', exact: true }).click()
  await expect(page.getByRole('group', { name: 'Materials' })).toBeVisible()
  expect(requests).toEqual(['recorderFilters'])
})

test('swipes through list photos in display order and captions each new feature', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await useLocationFixture(page, 'photoStacks')
  await openNativeRecorder(page)
  await page.getByRole('button', { name: 'North tower survey' }).click()
  await page.getByRole('button', { name: 'View: Cards' }).click()
  await page.getByRole('button', { name: 'View: List' }).click()
  const thumbs = page.locator('button[data-photo-record]')
  const order = await thumbs.evaluateAll(nodes =>
    nodes.map(n => n.getAttribute('data-photo-record')),
  )
  const first = order.indexOf('photo-1')
  const direction = first === order.length - 1 ? -1 : 1
  await page.getByRole('button', { name: 'View photo: Photo 1', exact: true }).click()
  const viewer = page.getByRole('dialog', { name: 'Photo viewer' })
  const caption = viewer.locator('[data-feature-caption]')
  await expect(caption).toHaveText('Photo 1')
  const original = await caption.elementHandle()
  const touch = await page.context().newCDPSession(page)
  await touch.send('Emulation.setTouchEmulationEnabled', { enabled: true })
  async function swipe(delta: number): Promise<void> {
    const from = delta === 1 ? 300 : 70
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: from, y: 350 }],
    })
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: 370 - from, y: 350 }],
    })
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  await swipe(1)
  await expect(
    viewer.getByRole('img', { name: 'Photo 1 · Saved photo 2' }),
  ).toBeVisible()
  expect(await caption.evaluate((node, previous) => node === previous, original)).toBe(
    true,
  )
  if (direction === -1) await swipe(-1)
  await swipe(direction)
  const next = order[first + direction]!.replace('photo-', 'Photo ')
  await expect(caption).toHaveText(next)
  await expect(viewer.getByRole('img', { name: next, exact: true })).toBeVisible()
  await expect(caption).toHaveCSS('opacity', '1')
  await expect(caption).toHaveCSS('opacity', '0', { timeout: 5000 })
  await touch.detach()
  await page.goBack()
  await expect(viewer).toBeHidden()
  await expect(thumbs).toHaveCount(order.length)
})

test('presents the Recorder map landing and branded browser handoff', async ({
  page,
  context,
  browser,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await useLocationFixture(page)
  await page.route('**/_app/remote/*/recorderAccount', route =>
    route.fulfill({ json: { type: 'result', data: '[{"_":1},null]' } }),
  )
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await openNativeRecorder(page)
  const art = page.locator('figure > img')
  await expect(art).toHaveJSProperty('naturalWidth', 1500)
  await expect(art).toHaveCSS('animation-iteration-count', 'infinite')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(art).toHaveCSS('animation-name', 'none')

  async function checkViewport(screen: Page): Promise<void> {
    await expect(
      screen.getByText(/OpenStreetMap|SaanSeoi|use your HYPE account/i),
    ).toHaveCount(0)
    await expect(screen.locator('html')).toHaveCSS('overscroll-behavior-y', 'none')
    expect(
      await screen.evaluate(() => {
        window.scrollBy(0, 400)
        return [window.scrollY, document.documentElement.scrollHeight - innerHeight]
      }),
    ).toEqual([0, 0])
  }

  await checkViewport(page)
  const signIn = page.getByRole('button', { name: 'Sign in with HYPE' })
  const tap = (await signIn.boundingBox())!
  const x = tap.x + tap.width / 2
  const bottom = 844 - tap.y - tap.height / 2
  const outputs = process.env.DEV_RUNNER_ARTIFACTS
  if (outputs)
    await page.screenshot({ path: join(outputs, 'recorder-map-landing.png') })
  await page.mouse.click(x, 844 - bottom)
  const url = new URL((await page.locator('html').getAttribute('data-approval-url'))!)
  const tab = await context.newPage()
  // A top browser toolbar shortens the document while leaving its physical bottom edge in place.
  await tab.setViewportSize({ width: 390, height: 788 })
  await tab.goto(url.pathname + url.search)
  await expect(tab.getByRole('heading', { name: 'Sign in to Recorder' })).toBeVisible()
  await expect(tab.locator('figure > img')).toHaveJSProperty('naturalWidth', 1500)
  const approve = tab.getByRole('button', { name: /Continue as Local agent admin/ })
  await expect(approve).toBeEnabled()
  await checkViewport(tab)
  const box = (await approve.boundingBox())!
  expect(box.x).toBeCloseTo(tap.x)
  expect(box.width).toBeCloseTo(tap.width)
  expect(788 - box.y - box.height / 2).toBeCloseTo(bottom)
  expect(
    await approve.evaluate(
      (button, point) => button.contains(document.elementFromPoint(point.x, point.y)),
      { x, y: 788 - bottom },
    ),
  ).toBe(true)
  if (outputs)
    await tab.screenshot({ path: join(outputs, 'recorder-account-handoff.png') })
  await expect(tab.getByRole('button', { name: 'Cancel', exact: true })).toHaveCount(0)
  const guest = await browser.newContext({ viewport: { width: 390, height: 788 } })
  try {
    const login = await guest.newPage()
    // Omit the opt-in HTML Accept header that provisions the managed test admin persona.
    const redirect = await guest.request.get(tab.url(), {
      headers: { accept: '*/*' },
      maxRedirects: 0,
    })
    expect(redirect.status()).toBe(303)
    await login.route('**/signin?*', async route => {
      const response = await route.fetch({
        headers: { accept: '*/*' },
        maxRedirects: 0,
      })
      await route.fulfill({ response })
    })
    await login.goto(new URL(redirect.headers().location, tab.url()).href)
    await expect(login).toHaveURL(/\/signin\?returnTo=/)
    expect(new URL(login.url()).searchParams.get('returnTo')).toBe(
      url.pathname + url.search,
    )
    for (const name of ['Google', 'Facebook', 'Passkey', 'Email address']) {
      await expect(login.getByRole('button', { name, exact: true })).toBeEnabled()
    }
    await expect(
      login.getByRole('button', { name: /continue as a guest/i }),
    ).toHaveCount(0)
    // The server renders a neutral sign-up link until the client resolves the return destination.
    await expect(login.getByRole('link', { name: 'Sign up' })).toHaveAttribute(
      'href',
      '/signup?returnTo=' + encodeURIComponent(url.pathname + url.search),
    )
    if (outputs)
      await login.screenshot({ path: join(outputs, 'recorder-account-sign-in.png') })
    await login.getByRole('button', { name: 'Email address', exact: true }).click()
    await expect(login.locator('input[type=password]')).toBeVisible()
  } finally {
    await guest.close()
  }
  await tab.close()
})

test('fits all 32 map photos and returns from the viewer to the expanded stack', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await useLocationFixture(page, 'photoStacks')
  const { default: sharp } = await import('sharp')
  const original = await sharp({
    create: { width: 640, height: 320, channels: 3, background: 'blue' },
  })
    .png()
    .toBuffer()
  const downloads: string[] = []
  await page.route(/\/api\/images\/revisions\/photo-\d+$/, route => {
    downloads.push(new URL(route.request().url()).pathname.split('/').pop()!)
    return route.fulfill({ body: original, contentType: 'image/png' })
  })
  await useStreetFixture(page)
  await openNativeRecorder(page)
  await page.getByRole('button', { name: 'North tower survey' }).click()
  await page.getByRole('button', { name: 'Session map' }).click()
  const map = page.getByRole('region', { name: 'Exterior map' })
  const large = map.getByRole('button', { name: '32 records at this location' })
  const small = map.getByRole('button', { name: '4 records at this location' })
  await small.click()
  await large.click()
  const cards = map
    .locator('.maplibregl-marker')
    .filter({ has: page.getByRole('button', { name: '32 records at this location' }) })
    .getByRole('button', { name: /^Photo / })
  await expect(cards).toHaveCount(32)
  const geometry = await cards.evaluateAll(elements => {
    const bounds = elements.map(el => el.getBoundingClientRect())
    return {
      columns: new Set(bounds.slice(0, 6).map(rect => rect.x)).size,
      rows: new Set(bounds.map(rect => rect.y)).size,
      allReachable: elements.every((el, index) => {
        const { x, y, width, height } = bounds[index]
        return el.contains(document.elementFromPoint(x + width / 2, y + height / 2))
      }),
    }
  })
  expect(geometry).toEqual({ columns: 6, rows: 6, allReachable: true })
  if (process.env.DEV_RUNNER_ARTIFACTS)
    await page.screenshot({
      path: join(process.env.DEV_RUNNER_ARTIFACTS, 'recorder-32-photo-stack.png'),
    })
  // Check the actual hit target in a region where cards from both open stacks overlap.
  async function topPhoto() {
    return map.evaluate(el => {
      const groups = [...el.querySelectorAll('.maplibregl-marker')].map(marker => [
        ...marker.querySelectorAll('button[aria-label^="Photo "]'),
      ])
      for (const first of groups[0]) {
        const a = first.getBoundingClientRect()
        for (const second of groups[1]) {
          const b = second.getBoundingClientRect()
          const left = Math.max(a.left, b.left),
            right = Math.min(a.right, b.right)
          const top = Math.max(a.top, b.top),
            bottom = Math.min(a.bottom, b.bottom)
          if (right - left > 4 && bottom - top > 4)
            return document
              .elementFromPoint((left + right) / 2, (top + bottom) / 2)
              ?.closest('.maplibregl-marker')
              ?.querySelector('[aria-expanded]')
              ?.getAttribute('aria-label')
        }
      }
      return null
    })
  }
  expect(await topPhoto()).toBe('32 records at this location')
  await small.click()
  await small.click()
  expect(await topPhoto()).toBe('4 records at this location')
  await small.click()
  await map.getByRole('button', { name: 'Photo 31', exact: true }).click()
  const viewer = page.getByRole('dialog', { name: 'Photo viewer' })
  await expect(viewer.getByRole('img', { name: 'Photo 31' })).toHaveJSProperty(
    'naturalWidth',
    640,
  )
  // Both neighbors decode before the first drag. A distant photo never enters the window.
  for (const number of [30, 32]) {
    await expect(viewer.locator('img[alt="Photo ' + number + '"]')).toHaveJSProperty(
      'naturalWidth',
      640,
    )
  }
  expect([...downloads].sort()).toEqual(['photo-30', 'photo-31', 'photo-32'])
  const touch = await page.context().newCDPSession(page)
  await touch.send('Emulation.setTouchEmulationEnabled', {
    enabled: true,
    maxTouchPoints: 2,
  })
  async function swipe(from: number, to: number) {
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: from, y: 360 }],
    })
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: to, y: 360 }],
    })
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: 290, y: 360 }],
  })
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: 160, y: 360 }],
  })
  const nextSlide = viewer.locator('img[alt="Photo 32"]').locator('..')
  await expect
    .poll(async () => Math.round((await nextSlide.boundingBox())!.x))
    .toBe(260)
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect.poll(async () => Math.round((await nextSlide.boundingBox())!.x)).toBe(0)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(viewer.getByRole('img', { name: 'Photo 32' })).toHaveJSProperty(
    'naturalWidth',
    640,
  )
  await swipe(290, 90)
  await expect(viewer.getByRole('img', { name: 'Photo 32' })).toHaveJSProperty(
    'naturalWidth',
    640,
  )
  await swipe(90, 290)
  await expect(viewer.getByRole('img', { name: 'Photo 31' })).toHaveJSProperty(
    'naturalWidth',
    640,
  )
  await swipe(290, 90)
  await expect(viewer.getByRole('img', { name: 'Photo 32' })).toHaveJSProperty(
    'naturalWidth',
    640,
  )
  await touch.detach()
  await expect(viewer.getByRole('button', { name: /zoom/i })).toHaveCount(0)
  await page.goBack()
  await expect(viewer).toBeHidden()
  await expect(large).toHaveAttribute('aria-expanded', 'true')
  await page.goForward()
  await expect(viewer.getByRole('img', { name: 'Photo 32' })).toHaveJSProperty(
    'naturalWidth',
    640,
  )
  expect([...downloads].sort()).toEqual(['photo-30', 'photo-31', 'photo-32'])
  await viewer.getByRole('button', { name: 'Open record' }).click()
  await expect(page.getByRole('button', { name: /^Details/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Close record' })).toBeVisible()
  await expect(page.getByText('#32', { exact: true })).toBeVisible()
  await page.goBack()
  await expect(map).toBeVisible()
  await expect(viewer).toBeHidden()
})

test('projects mapped entrance streets beside registered 2D and 3D floors', async ({
  page,
}) => {
  await page.setViewportSize({ width: 430, height: 932 })
  await useLocationFixture(page, 'geography')
  await useStreetFixture(page)
  await openNativeRecorder(page)
  await openRegisteredFloor(page)
  const plan = page.getByRole('button', { name: 'Floor plan' })
  const street = plan.locator('text').filter({ hasText: /^Kai Tak Road$/ })
  const artifacts = process.env.DEV_RUNNER_ARTIFACTS
  if (artifacts)
    await page.screenshot({ path: join(artifacts, 'recorder-streets-2d.png') })
  await page.getByRole('button', { name: 'Floor', exact: true }).click()
  await page
    .getByRole('dialog', { name: 'Floor' })
    .getByRole('button', { name: 'ALL', exact: true })
    .click()
  await expect(page.getByRole('slider', { name: 'Rotation' })).toBeEnabled()
  await expect(street).toHaveCount(1)
  await expect
    .poll(async () =>
      Number(await page.getByRole('slider', { name: 'Rotation' }).inputValue()),
    )
    .toBeGreaterThan(270)
  await expect(plan.locator('[data-level]')).toHaveCount(8)
  if (artifacts)
    await page.screenshot({ path: join(artifacts, 'recorder-streets-3d.png') })
})

/** Select the registered building and wait for the street derived from real vector geometry.
 * @param page Recorder sessions screen.
 * @returns Once the floor plan has drawn its entrance street.
 */
async function openRegisteredFloor(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'North tower survey' }).click()
  await page.getByRole('button', { name: 'Location', exact: true }).click()
  await page.getByRole('button', { name: 'Building', exact: true }).click()
  await page.getByRole('searchbox').fill('North Tower')
  await page
    .getByRole('dialog', { name: 'Building' })
    .locator('button[aria-pressed]')
    .first()
    .click()
  await page.getByRole('button', { name: 'Interior', exact: true }).click()
  const plan = page.getByRole('button', { name: 'Floor plan' })
  const street = plan.locator('text').filter({ hasText: /^Kai Tak Road$/ })
  await expect(street.first()).toBeVisible({ timeout: 30000 })
}

for (const viewport of [
  { width: 390, height: 844 },
  { width: 1280, height: 720 },
]) {
  test(`preloads and reuses the rendered session map at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    await useLocationFixture(page, 'photoStacks')
    await useStreetFixture(page)
    const indexPhotos = Promise.withResolvers<void>()
    const firstPhotoRequest = Promise.withResolvers<void>()
    await page.route('**/api/images/revisions/photo-*', async route => {
      firstPhotoRequest.resolve()
      await indexPhotos.promise
      return route.fallback()
    })
    const tileRequests: string[] = []
    page.on('request', request => {
      if (new URL(request.url()).hostname === 'tiles.saanseoi.hk')
        tileRequests.push(request.url())
    })
    await openNativeRecorder(page)
    await page.getByRole('button', { name: 'North tower survey' }).click()
    const open = page.getByRole('button', { name: 'Session map' })
    const close = page.getByRole('button', { name: 'Close map' })
    const region = page.getByRole('region', { name: 'Exterior map' })
    const hiddenMap = page.locator('section[aria-label="Exterior map"]')
    try {
      await firstPhotoRequest.promise
      // Give idle work an opportunity while the visible index photos are still pending.
      await page.evaluate(
        () =>
          new Promise<void>(resolve => {
            requestAnimationFrame(() =>
              requestAnimationFrame(() => requestIdleCallback(() => resolve())),
            )
          }),
      )
      await expect(hiddenMap).toHaveCount(0)
      expect(tileRequests).toEqual([])
    } finally {
      indexPhotos.resolve()
    }
    await expect(hiddenMap).toHaveAttribute('aria-busy', 'false', { timeout: 30000 })
    await expect(hiddenMap).toBeHidden()
    await expect(region).toHaveCount(0)
    expect(tileRequests.some(url => url.includes('.mvt'))).toBe(true)
    await expect(hiddenMap.locator('.maplibregl-marker img').first()).toHaveJSProperty(
      'naturalWidth',
      1,
    )
    const canvas = await hiddenMap.locator('canvas.maplibregl-canvas').elementHandle()
    const before = await canvas!.evaluate(el => [el.clientWidth, el.clientHeight])
    const headerHeight = () =>
      page.locator('main > header').evaluate(el => el.getBoundingClientRect().height)
    expect(before).toEqual([viewport.width, viewport.height - (await headerHeight())])
    const requestsBeforeOpen = tileRequests.length
    await open.click()
    expect(
      await region
        .locator('canvas.maplibregl-canvas')
        .evaluate((el, original) => el === original, canvas),
    ).toBe(true)
    // The session title can wrap differently once the map button leaves the header.
    expect(await canvas!.evaluate(el => [el.clientWidth, el.clientHeight])).toEqual([
      viewport.width,
      viewport.height - (await headerHeight()),
    ])
    await expect(region).toHaveAttribute('aria-busy', 'false')
    expect(tileRequests.length).toBe(requestsBeforeOpen)
    await expect(
      region.getByRole('button', { name: '32 records at this location' }),
    ).toBeVisible()
    const width = await canvas!.evaluate(node => (node as HTMLCanvasElement).width)
    await close.click()
    await expect(region).toBeHidden()
    await expect
      .poll(() =>
        canvas!.evaluate(node =>
          node.isConnected ? (node as HTMLCanvasElement).width : 0,
        ),
      )
      .toBe(width)
    await open.click()
    expect(
      await region
        .locator('canvas.maplibregl-canvas')
        .evaluate((node, original) => node === original, canvas),
    ).toBe(true)
    await region.getByRole('button', { name: '32 records at this location' }).click()
    await expect(
      region.getByRole('button', { name: '32 records at this location' }),
    ).toHaveAttribute('aria-expanded', 'true')
    await close.click()
    await page.getByRole('button', { name: 'Interrupt session' }).click()
    await expect.poll(() => canvas!.evaluate(node => node.isConnected)).toBe(false)
  })
}

test('reopens mapped streets from disk with tile requests blocked', async ({
  page,
}) => {
  await page.setViewportSize({ width: 430, height: 932 })
  await useLocationFixture(page, 'geography')
  await useStreetFixture(page)
  const requests: string[] = []
  page.on('request', request => {
    if (new URL(request.url()).hostname === 'tiles.saanseoi.hk')
      requests.push(request.url())
  })
  await openNativeRecorder(page)
  await openRegisteredFloor(page)
  expect(requests.some(url => url.includes('.mvt?v=fixture'))).toBe(true)
  // Drop MapLibre's in-memory tiles and the schematic's in-memory street list.
  await page.goto('about:blank')
  await page.route('https://tiles.saanseoi.hk/**', route => route.abort())
  requests.length = 0
  await page.goto('/')
  await openRegisteredFloor(page)
  expect(requests).toEqual([])
})

/** Serve captured public vector tiles for deterministic geographic interaction checks. */
async function useStreetFixture(page: Page): Promise<void> {
  await page.route('https://tiles.saanseoi.hk/**', route => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('.json'))
      return route.fulfill({
        json: {
          tilejson: '3.0.0',
          tiles: [
            'https://tiles.saanseoi.hk/hongkong-latest/{z}/{x}/{y}.mvt?v=fixture',
          ],
          minzoom: 15,
          maxzoom: 15,
          vector_layers: [{ id: 'roads', fields: {} }],
        },
      })
    const match = /\/(\d+)\/(\d+)\/(\d+)\.mvt$/.exec(url.pathname)
    const file =
      match &&
      join(
        process.cwd(),
        'apps/recorder/tests/fixtures/geography',
        `${match[2]}-${match[3]}.mvt`,
      )
    return file && existsSync(file)
      ? route.fulfill({ path: file, contentType: 'application/x-protobuf' })
      : route.fulfill({ status: 204 })
  })
}

test('does not flash sign-in while checking the saved account', async ({ page }) => {
  await useLocationFixture(page)
  let release!: () => void
  const held = new Promise<void>(resolve => {
    release = resolve
  })
  await page.route('**/_app/remote/*/recorderAccount', async route => {
    await held
    await route.fallback()
  })
  await openNativeRecorder(page)
  await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'true')
  await expect(page.getByRole('button', { name: 'Sign in with HYPE' })).toHaveCount(0)
  release()
  await expect(page.getByRole('button', { name: 'North tower survey' })).toBeVisible()
})

test('reuses thumbnail fallback across views and a page reload', async ({ page }) => {
  const fromKit = createRequire(
    createRequire(import.meta.url).resolve('@sveltejs/kit/package.json'),
  )
  const { stringify } = await import(fromKit.resolve('devalue'))
  // The cached original must retain detail beyond the 320px thumbnail.
  const { default: sharp } = await import('sharp')
  const texture = await sharp({
    create: { width: 640, height: 320, channels: 3, background: 'green' },
  })
    .png()
    .toBuffer()
  await useLocationFixture(page)
  let requests = 0
  await page.route('**/api/images/revisions/cache-test*', async route => {
    requests++
    if (new URL(route.request().url()).searchParams.has('t'))
      await route.fulfill({ status: 503 })
    else await route.fulfill({ body: texture, contentType: 'image/png' })
  })
  // Inject a saved revision into the fixture's serialized index response.
  await page.route('**/_app/remote/*/recorderIndex*', async route => {
    await route.fulfill({
      json: {
        type: 'result',
        data: stringify({
          _: Array.from({ length: 30 }, (_, index) => ({
            id: 'cached-record-' + index,
            featureId: 'cached-feature',
            title: index === 29 ? 'Cached photo' : 'Photo ' + index,
            identifierTags: [],
            thumbnailRevision: 'cache-test',
            locationId: 'lift',
            spatialRealm: 'interior',
            pin: null,
          })),
        }),
      },
    })
  })
  await openNativeRecorder(page)
  await page.getByRole('button', { name: 'North tower survey' }).click()
  const photo = page
    .getByRole('button', { name: 'View photo: Cached photo', exact: true })
    .locator('img')
  await expect(photo).toHaveJSProperty('naturalWidth', 320)
  const imageElement = await photo.elementHandle()
  const source = await photo.getAttribute('src')
  expect(source).toMatch(/^blob:/)
  expect(requests).toBe(2)
  await page.getByRole('button', { name: 'View: Cards' }).click()
  await page.getByRole('button', { name: 'View: List' }).click()
  await expect(photo).toHaveAttribute('src', source!)
  expect(
    await photo.evaluate((node, original) => node === original, imageElement),
  ).toBe(true)
  await expect(
    page.getByRole('button', { name: 'Record locator', exact: true }),
  ).toHaveCount(0)
  await page.evaluate(() => window.scrollTo(0, 500))
  const searchButton = page.getByRole('button', {
    name: 'Search title, address or description',
  })
  await expect(searchButton).toBeInViewport()
  const headerBottom = await page
    .locator('header')
    .first()
    .evaluate(node => node.getBoundingClientRect().bottom)
  const controlsTop = (await searchButton.boundingBox())!.y
  expect(controlsTop).toBeGreaterThanOrEqual(headerBottom - 1)
  expect(controlsTop).toBeLessThan(headerBottom + 20)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const sizes = await searchButton.evaluate(async button => {
    const parent = button.closest('fieldset')!.parentElement!
    const before = parent.getBoundingClientRect().height
    ;(button as HTMLButtonElement).click()
    const heights: number[] = []
    const footer = document.querySelector('footer')!
    const bottomActionsTop = footer.getBoundingClientRect().top
    const footerPositions: number[] = []
    for (let i = 0; i < 20; i++) {
      await new Promise(requestAnimationFrame)
      heights.push(parent.getBoundingClientRect().height - before)
      footerPositions.push(footer.getBoundingClientRect().top)
    }
    return { heights, bottomActionsTop, footerPositions }
  })
  expect(sizes.heights.some(height => height > 0 && height < 48)).toBe(true)
  expect(sizes.heights.at(-1)).toBeGreaterThanOrEqual(48)
  expect(
    sizes.footerPositions.every(top => Math.abs(top - sizes.bottomActionsTop) < 1),
  ).toBe(true)
  await expect(page.getByRole('searchbox')).toBeInViewport()
  await page.evaluate(() => window.scrollTo(0, 0))
  expect(requests).toBe(2)
  await page.reload()
  const session = page.getByRole('button', { name: 'North tower survey' })
  await expect(page.getByRole('button', { name: 'User', exact: true })).toBeVisible()
  if (await session.isVisible()) await session.click()
  await expect(photo).toHaveJSProperty('naturalWidth', 320)
  expect(requests).toBe(2)
  await photo.click()
  const viewer = page.getByRole('dialog', { name: 'Photo viewer' })
  await expect(viewer.getByRole('img')).toHaveJSProperty('naturalWidth', 640)
  expect(requests).toBe(2)
  await viewer.getByRole('button', { name: 'Close photo' }).click()
  const controls = await page
    .getByRole('group', { name: 'Record controls' })
    .getByRole('button')
    .evaluateAll(buttons =>
      buttons
        .map(button => button.getAttribute('aria-label'))
        .filter(label => !/sections/.test(label ?? '')),
    )
  expect(controls[0]).toMatch(/^View:/)
  expect(controls[1]).toMatch(/^Group records:/)
  expect(controls.slice(2)).toEqual([
    'Filters',
    'Sort records',
    'Search title, address or description',
  ])
  if (process.env.DEV_RUNNER_ARTIFACTS)
    await page.screenshot({
      path: join(process.env.DEV_RUNNER_ARTIFACTS, 'recorder-dropdown-controls.png'),
    })
  await page.getByRole('button', { name: 'Interrupt session' }).click()
  await expect(page.getByRole('button', { name: 'North tower survey' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('shows project photos and transient toolbar labels with a pinned filter header', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await useLocationFixture(page, true)
  let release!: () => void
  const held = new Promise<void>(resolve => {
    release = resolve
  })
  const logoRequests: string[] = []
  await page.route('**/api/images/revisions/project-logo*', async route => {
    logoRequests.push(route.request().url())
    if (logoRequests.length > 1) return route.abort()
    await held
    await route.fallback()
  })
  await openNativeRecorder(page)
  const session = page.getByRole('button', { name: 'North tower survey' })
  await expect(session.locator('[aria-busy="true"]')).toBeVisible()
  await expect(session.locator('img')).toHaveCSS('opacity', '0')
  release()
  await expect(session.locator('img')).toHaveJSProperty('naturalWidth', 1)
  await expect(session.locator('[aria-busy="false"]')).toBeVisible()
  const logoUrl = await session.locator('img').getAttribute('src')
  if (!logoUrl) throw new Error('Expected a decoded project logo URL')
  expect(logoUrl).toMatch(/^blob:/)
  expect(logoRequests.map(url => new URL(url).searchParams.get('t'))).toEqual([
    'c_fill,h_128,w_128',
  ])
  if (process.env.DEV_RUNNER_ARTIFACTS)
    await page.screenshot({
      path: join(process.env.DEV_RUNNER_ARTIFACTS, 'recorder-project-photos.png'),
    })
  await session.click()
  await page.getByRole('button', { name: /Group records: Ungrouped/ }).click()
  const feedback = page
    .getByRole('group', { name: 'Record controls' })
    .locator('[aria-live="polite"]')
  await expect(feedback).toHaveText('Building')
  await expect(feedback).toHaveCSS('text-align', 'left')
  await expect(page.locator('[aria-live="polite"]')).toHaveText('', { timeout: 3500 })
  await page.getByRole('button', { name: 'Sort records', exact: true }).click()
  await page
    .getByRole('dialog', { name: 'Sort records' })
    .getByRole('button', { name: 'Close', exact: true })
    .click()
  await page.getByRole('button', { name: 'Filters', exact: true }).click()
  const filters = page.getByRole('dialog', { name: 'Filters' })
  await expect(filters.getByRole('group', { name: 'Materials' })).toBeVisible()
  await expect(filters.getByText('Characters', { exact: true })).toHaveCount(0)
  await expect(filters.getByText('Calligrapher', { exact: true })).toHaveCount(0)
  const clear = filters.getByRole('button', { name: 'Clear filters' })
  await expect(clear).toHaveCount(0)
  await filters.getByRole('button', { name: 'Without images', exact: true }).click()
  await expect(clear).toBeInViewport({ ratio: 1 })
  await clear.evaluate(async button => {
    await Promise.all(
      button.parentElement!.getAnimations().map(animation => animation.finished),
    )
  })
  const initialY = (await clear.boundingBox())!.y
  const close = filters.getByRole('button', { name: 'Close', exact: true })
  const headerY = (await close.boundingBox())!.y
  const lastChoice = filters.getByRole('button', {
    name: 'No description',
    exact: true,
  })
  await lastChoice.scrollIntoViewIfNeeded()
  await expect(lastChoice).toBeInViewport({ ratio: 1 })
  await expect(
    filters.getByRole('button', { name: 'Without images', exact: true }),
  ).not.toBeInViewport()
  await expect(clear).toBeInViewport({ ratio: 1 })
  expect((await clear.boundingBox())!.y).toBeCloseTo(initialY, 0)
  expect((await close.boundingBox())!.y).toBeCloseTo(headerY, 0)
  if (process.env.DEV_RUNNER_ARTIFACTS)
    await page.screenshot({
      path: join(process.env.DEV_RUNNER_ARTIFACTS, 'recorder-filter-header.png'),
    })
  await lastChoice.click()
  await clear.click()
  await expect(clear).toHaveCount(0)
  await expect(lastChoice).toHaveAttribute('aria-pressed', 'false')
  await expect(
    filters.getByRole('button', { name: 'Without images', exact: true }),
  ).toHaveAttribute('aria-pressed', 'false')
  await lastChoice.click()
  await expect(clear).toBeInViewport({ ratio: 1 })
  await lastChoice.click()
  await expect(clear).toHaveCount(0)
  const filterButton = page.getByRole('button', { name: 'Filters', exact: true })
  await filters.getByRole('button', { name: 'Without images', exact: true }).click()
  await lastChoice.click()
  await filters.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(filterButton).toHaveAccessibleDescription('Active filters: 2')
  await filterButton.click()
  await clear.click()
  await filters.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(filterButton).toHaveAccessibleDescription('Active filters: 2')
  await filterButton.click()
  await clear.click()
  await filters.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(filterButton).toHaveAccessibleDescription('')
  await page.goBack()
  const logo = session.locator('img')
  await expect(logo).toHaveAttribute('src', logoUrl)
  await expect(logo).toHaveJSProperty('naturalWidth', 1)
  await expect(logo).toHaveCSS('opacity', '1')
  await expect(session.locator('[aria-busy="false"]')).toBeVisible()
  await page.reload()
  await expect(logo).toHaveJSProperty('naturalWidth', 1)
  await expect(logo).toHaveCSS('opacity', '1')
  expect(logoRequests).toHaveLength(1)
})

test('locator twists the model and revises an accepted floor marker', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const fixture = await useLocationFixture(page)
  await openNativeRecorder(page)
  await page.getByRole('button', { name: 'North tower survey' }).click()
  await page.getByRole('button', { name: 'Location', exact: true }).click()
  await page.getByRole('button', { name: 'Building', exact: true }).click()
  await page
    .getByRole('dialog', { name: 'Building' })
    .getByRole('button', { name: /North Tower/ })
    .click()
  await page.getByRole('button', { name: 'Exterior', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Facade', exact: true })).toBeEnabled({
    timeout: 45000,
  })
  const model = page.locator('model-viewer')
  const before = await model.evaluate(
    el =>
      (el as import('@google/model-viewer').ModelViewerElement).getCameraOrbit().theta,
  )
  const box = (await model.boundingBox())!
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  const touch = await page.context().newCDPSession(page)
  await touch.send('Emulation.setTouchEmulationEnabled', {
    enabled: true,
    maxTouchPoints: 2,
  })
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { x: x - 55, y, id: 1 },
      { x: x + 55, y, id: 2 },
    ],
  })
  for (let i = 1; i <= 12; i++) {
    const angle = (i * Math.PI) / 36
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        { x: x - 55 * Math.cos(angle), y: y - 55 * Math.sin(angle), id: 1 },
        { x: x + 55 * Math.cos(angle), y: y + 55 * Math.sin(angle), id: 2 },
      ],
    })
    await page.waitForTimeout(25)
  }
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect
    .poll(async () =>
      Math.abs(
        (await model.evaluate(
          el =>
            (el as import('@google/model-viewer').ModelViewerElement).getCameraOrbit()
              .theta,
        )) - before,
      ),
    )
    .toBeGreaterThan(0.5)
  await touch.detach()
  await page.getByRole('button', { name: 'Interior', exact: true }).click()
  const plan = page.getByRole('button', { name: 'Floor plan', exact: true })
  await expect(plan).toBeVisible()
  await expect(page.getByRole('button', { name: /^Zoom (in|out)$/ })).toHaveCount(0)
  await expect(page.getByText(/Twist with|Street geometry/)).toHaveCount(0)
  await plan.dblclick()
  await plan.click()
  await page.getByRole('button', { name: 'Accept', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Record locator' })).toBeVisible()
  await page.getByRole('button', { name: 'Record locator' }).click()
  await expect(page.getByRole('img', { name: 'Floor plan', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(plan).toBeVisible()
  const oldVersion = fixture.editor.version
  await page.getByRole('button', { name: 'Floor', exact: true }).press('ArrowDown')
  await page.getByRole('button', { name: 'Accept', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible()
  expect(fixture.editor.version).toBe(oldVersion + 1)
  expect(fixture.records).toHaveLength(1)
  expect(fixture.records[0].pin).toMatchObject({ floorId: 'upper', point: null })
  if (process.env.DEV_RUNNER_ARTIFACTS)
    await page.screenshot({
      path: join(process.env.DEV_RUNNER_ARTIFACTS, 'locator-edited.png'),
    })
})

for (const cross of [false, true]) {
  test(
    'highlights the record building on the global map ' +
      (cross ? 'with its registered cross' : 'without a centre marker'),
    async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      const fixture = await useLocationFixture(page, 'geography')
      fixture.records[0].locationId = 'lift'
      fixture.records[0].pin = {
        realm: 'interior',
        mapId: 'north-tower',
        hash: '3e1604d38c15bb18dfd91a84596d606e56975798481229fab4d19d522b21e8b1',
        floorId: 'ground',
        point: cross ? [35, 850] : null,
      }
      await useStreetFixture(page)
      await openNativeRecorder(page)
      await page.getByRole('button', { name: 'North tower survey' }).click()
      await page.getByRole('button', { name: 'Survey 1', exact: true }).click()
      await page.getByRole('button', { name: 'Global map', exact: true }).click()
      const map = page.getByRole('region', { name: 'Exterior map' })
      await expect(map).toHaveAttribute('data-highlighted-buildings', '1')
      await expect(map.locator('.maplibregl-marker')).toHaveCount(cross ? 1 : 0)
      if (process.env.DEV_RUNNER_ARTIFACTS)
        await page.screenshot({
          path: join(
            process.env.DEV_RUNNER_ARTIFACTS,
            cross ? 'record-global-cross.png' : 'record-global-building.png',
          ),
        })
      await page.getByRole('button', { name: 'Close map', exact: true }).click()
      await expect(
        page.getByRole('button', { name: 'Global map', exact: true }),
      ).toBeVisible()
    },
  )
}

test('shows a location marker on the global map when the building has no outline', async ({
  page,
}) => {
  const fixture = await useLocationFixture(page, true)
  fixture.records[0].locationId = 'lift'
  await useStreetFixture(page)
  await page.route('https://tiles.saanseoi.hk/**/*.mvt*', route =>
    route.fulfill({ status: 204 }),
  )
  await openNativeRecorder(page)
  await page.getByRole('button', { name: 'North tower survey' }).click()
  await page.getByRole('button', { name: 'Survey 1', exact: true }).click()
  await page.getByRole('button', { name: 'Global map', exact: true }).click()
  const map = page.getByRole('region', { name: 'Exterior map' })
  await expect(map).toHaveAttribute('data-highlighted-buildings', '0')
  await expect(map.locator('.maplibregl-marker')).toBeVisible()
})

test('draws registered building outlines under session photo stacks', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const fixture = await useLocationFixture(page, 'geography')
  fixture.records[0].locationId = 'lift'
  await useStreetFixture(page)
  await openNativeRecorder(page)
  await page.getByRole('button', { name: 'North tower survey' }).click()
  await page.getByRole('button', { name: 'Session map', exact: true }).click()
  const map = page.getByRole('region', { name: 'Exterior map' })
  await expect(map).toHaveAttribute('data-recorder-building-outlines', '1')
  await expect(map.locator('.maplibregl-marker')).toHaveCount(1)
  if (process.env.DEV_RUNNER_ARTIFACTS)
    await page.screenshot({
      path: join(process.env.DEV_RUNNER_ARTIFACTS, 'session-building-outlines.png'),
    })
})

test('crossfades building and fitted floor stack in a shared viewport', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await useLocationFixture(page)
  await openNativeRecorder(page)
  await page.getByRole('button', { name: 'North tower survey' }).click()
  await page.getByRole('button', { name: 'Location', exact: true }).click()
  await page.getByRole('button', { name: 'Building', exact: true }).click()
  await page
    .getByRole('dialog', { name: 'Building' })
    .getByRole('button', { name: /North Tower/ })
    .click()
  await page.getByRole('button', { name: 'Interior', exact: true }).click()
  await page.getByRole('button', { name: 'Floor', exact: true }).press('ArrowUp')
  await expect(page.getByRole('button', { name: 'Floor', exact: true })).toContainText(
    'ALL',
  )
  await page.getByRole('button', { name: 'Exterior', exact: true }).click()
  const model = page.locator('model-viewer')
  await expect(page.getByRole('button', { name: 'Facade', exact: true })).toBeEnabled({
    timeout: 45000,
  })
  await model.evaluate(async el => {
    const viewer = el as import('@google/model-viewer').ModelViewerElement
    viewer.cameraOrbit = '0deg 60deg auto'
    await viewer.updateComplete
    viewer.jumpCameraToGoal()
  })
  await expect(page.getByRole('img', { name: 'Model heading: 0°' })).toBeVisible()
  const dimensions = await model.evaluate(el =>
    (el as import('@google/model-viewer').ModelViewerElement).getDimensions(),
  )
  await page.getByRole('button', { name: 'Interior', exact: true }).click()
  const interior = page.locator('[data-locator-panel=interior]')
  const exterior = page.locator('[data-locator-panel=exterior]')
  await expect
    .poll(
      async () => {
        const opacity = Number(
          await interior.evaluate(el => getComputedStyle(el).opacity),
        )
        return opacity > 0 && opacity < 1
      },
      { intervals: [20] },
    )
    .toBe(true)
  await expect(interior).toHaveCSS('opacity', '1')
  const plan = page.getByRole('button', { name: 'Floor plan', exact: true })
  await expect(page.getByRole('button', { name: 'Floor', exact: true })).toContainText(
    'ALL',
  )
  const planBox = (await plan.boundingBox())!
  const modelBox = (await model.boundingBox())!
  expect(planBox.y).toBeCloseTo(modelBox.y, 0)
  expect(planBox.height).toBeCloseTo(modelBox.height, 0)
  const spacing = page.getByRole('slider', { name: 'Floor spacing' })
  const expected =
    ((dimensions.y * 20) / Math.max(dimensions.x, dimensions.z)) * Math.sin(Math.PI / 3)
  expect(Number(await spacing.inputValue())).toBeCloseTo(expected, 0)
  const fitted = Number(await spacing.inputValue())
  await spacing.fill('8')
  const fit = page.getByRole('button', { name: 'Fit height to building' })
  await expect(fit).toHaveAttribute('aria-pressed', 'false')
  await fit.click()
  expect(Number(await spacing.inputValue())).toBeCloseTo(fitted, 1)
  if (process.env.DEV_RUNNER_ARTIFACTS)
    await page.screenshot({
      path: join(process.env.DEV_RUNNER_ARTIFACTS, 'fitted-floor-stack.png'),
    })
  await page.getByRole('button', { name: 'Exterior', exact: true }).click()
  await expect(exterior).toHaveCSS('opacity', '1')
  await expect(interior).toHaveAttribute('inert', '')
  await expect(page.getByRole('slider', { name: 'Floor spacing' })).toHaveCount(0)
  if (process.env.DEV_RUNNER_ARTIFACTS)
    await page.screenshot({
      path: join(process.env.DEV_RUNNER_ARTIFACTS, 'matched-building-model.png'),
    })
})

test('hides floor controls in a saved locator until Edit is selected', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const fixture = await useLocationFixture(page, true)
  Object.assign(fixture.records[0], {
    locationId: 'lift',
    spatialRealm: 'interior',
    pin: {
      realm: 'interior',
      mapId: fixture.map.id,
      hash: fixture.map.hash,
      floorId: 'g',
      point: [50, 50],
      unitId: 'lift-unit',
    },
  })
  await openNativeRecorder(page)
  await page.getByRole('button', { name: 'North tower survey' }).click()
  await page.getByRole('button', { name: 'Survey 1', exact: true }).click()
  await page.getByRole('button', { name: 'Record locator', exact: true }).click()
  await expect(page.getByRole('img', { name: 'Floor plan', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Floor', exact: true })).toHaveCount(0)
  await expect(page.getByRole('slider')).toHaveCount(0)
  const edit = page.getByRole('button', { name: 'Edit', exact: true })
  const viewerBox = (await page
    .getByRole('img', { name: 'Floor plan', exact: true })
    .boundingBox())!
  const editBox = (await edit.boundingBox())!
  expect(editBox.y - viewerBox.y - viewerBox.height).toBeLessThan(70)
  await expect(edit.locator('..')).toHaveCSS('border-top-width', '0px')
  if (process.env.DEV_RUNNER_ARTIFACTS)
    await page.screenshot({
      path: join(process.env.DEV_RUNNER_ARTIFACTS, 'saved-locator-full-height.png'),
    })
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Floor', exact: true })).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Floor plan', exact: true }),
  ).toBeVisible()
  if (process.env.DEV_RUNNER_ARTIFACTS)
    await page.screenshot({
      path: join(process.env.DEV_RUNNER_ARTIFACTS, 'saved-locator-edit-controls.png'),
    })
})
