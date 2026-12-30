// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { geocodeBuilding } from '#lib/api/external/buildingGeocoding.js'
import {
  containsBuildingPoint,
  includedBuildingFootprints,
  selectBuilding,
  buildingAt,
  type IncludedBuildingPoint,
  type SelectedBuilding,
} from '#lib/map/buildingAddress.js'

const pin = { lng: 114.15, lat: 22.285 }
const building: SelectedBuilding = {
  id: 'osm:42',
  source: 'hongkong-latest',
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [114.1499, 22.2849],
        [114.1501, 22.2849],
        [114.1501, 22.2851],
        [114.1499, 22.2851],
        [114.1499, 22.2849],
      ],
    ],
  },
  properties: {
    kind: 'building',
    addr_housenumber: '22-24',
    addr_street: 'Possession Street',
    addr_street_zh: '水坑口街',
  },
}
const body = (type = 'within_footprint', status = 'resolved') => ({
  data: [
    {
      type: 'geocoding-results',
      attributes: { status, match: { type, distanceMetres: 12 } },
      relationships: { address: { data: [{ type: 'addresses', id: 'als-22-24' }] } },
    },
  ],
  included: [
    {
      type: 'addresses',
      id: 'als-22-24',
      attributes: { i18n: { en: { formattedAddress: '22-24 POSSESSION STREET, HK' } } },
    },
  ],
})

describe('building address selection', () => {
  it('uses the full source number range with no reverse lookup and retains the pin and building ID', async () => {
    const fetcher = vi.fn()
    const result = await geocodeBuilding(pin, building, { fetcher })
    expect(fetcher).not.toHaveBeenCalled()
    expect(result?.i18n.en.displayAddress).toBe('22-24 Possession Street')
    expect(result?.i18n.zhHant.displayAddress).toContain('水坑口街')
    expect(result?.addressMeta).toMatchObject({
      longitude: pin.lng,
      latitude: pin.lat,
      buildingSourceId: 'osm:42',
      addressMatch: 'building_address',
    })
  })
  it('does not infer a street from a number alone and constrains the ALS fallback', async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json(body()))
    const selected = { ...building, properties: { addr_housenumber: '22-24' } }
    const result = await geocodeBuilding(pin, selected, { fetcher })
    const url = fetcher.mock.calls[0][0] as URL
    expect(JSON.parse(url.searchParams.get('footprint')!)).toEqual(building.geometry)
    expect(result?.addressMeta).toMatchObject({
      buildingSourceId: building.id,
      addressMatch: 'within_footprint',
    })
  })
  it('does not accept ambiguous or unconstrained fallback responses', async () => {
    for (const response of [
      body('nearest'),
      body('within_footprint', 'ambiguous'),
      { data: [] },
    ]) {
      const fetcher = vi.fn().mockResolvedValue(Response.json(response))
      expect(
        await geocodeBuilding(pin, { ...building, properties: {} }, { fetcher }),
      ).toBeNull()
      expect(fetcher).toHaveBeenCalledTimes(1)
    }
  })
  it('marks outdoor nearest-point results as approximate', async () => {
    const result = await geocodeBuilding(pin, null, {
      fetcher: vi.fn().mockResolvedValue(Response.json(body('nearest'))),
    })
    expect(result?.addressMeta.addressMatch).toBe('nearest')
  })
  it('ignores courtyard interiors and rejects overlapping independent buildings', () => {
    const hole = [
      [114.14995, 22.28495],
      [114.15005, 22.28495],
      [114.15005, 22.28505],
      [114.14995, 22.28505],
      [114.14995, 22.28495],
    ]
    expect(
      containsBuildingPoint([pin.lng, pin.lat], {
        type: 'Polygon',
        coordinates: [...(building.geometry.coordinates as number[][][]), hole],
      }),
    ).toBe(false)
    const feature = {
      id: 42,
      source: building.source,
      sourceLayer: 'buildings',
      properties: building.properties,
      geometry: building.geometry,
    }
    expect(selectBuilding([feature, feature] as never, [pin.lng, pin.lat])?.id).toBe(
      '42',
    )
    expect(() =>
      selectBuilding([feature, { ...feature, id: 43 }] as never, [pin.lng, pin.lat]),
    ).toThrow('More than one')
  })
  it('uses source polygons in outline-only styles rather than hit-testing the outline', async () => {
    const query = vi.fn().mockReturnValue([
      {
        id: 42,
        source: building.source,
        sourceLayer: 'buildings',
        properties: building.properties,
        geometry: building.geometry,
      },
    ])
    const map = {
      getZoom: () => 19,
      areTilesLoaded: () => true,
      getBounds: () => ({ contains: () => true }),
      getStyle: () => ({
        layers: [
          {
            id: 'outline',
            type: 'line',
            source: building.source,
            'source-layer': 'buildings',
          },
        ],
      }),
      querySourceFeatures: query,
    }
    expect((await buildingAt(map as never, [pin.lng, pin.lat]))?.id).toBe('42')
    const included: IncludedBuildingPoint[] = [
      { coordinates: [pin.lng, pin.lat], names: ['Kai King Mansion'] },
      { coordinates: [pin.lng, pin.lat] },
      { coordinates: [114.2, 22.3] },
    ]
    const highlighted = () => includedBuildingFootprints(map as never, included)
    expect(highlighted().map(row => row.id)).toEqual(['42'])
    const [tile] = query.mock.results[0].value
    query.mockReturnValue([tile, { ...tile, id: 43 }])
    expect(highlighted()).toEqual([])
    query.mockReturnValue([
      tile,
      {
        ...tile,
        id: 43,
        properties: { ...tile.properties, name_en: 'Kai King Mansion' },
      },
    ])
    expect(highlighted().map(row => row.id)).toEqual(['43'])
    expect(query).toHaveBeenCalledWith(building.source, {
      sourceLayer: 'buildings',
      filter: ['==', 'kind', 'building'],
    })
  })
})

it('offers valid ambiguous footprint addresses separately from incomplete and adjacent rows', async () => {
  const response = body('within_footprint', 'ambiguous')
  for (const [id, status, type] of [
    ['wrong', 'resolved', 'nearest'],
    ['partial', 'incomplete', 'within_footprint'],
    ['valid', 'resolved', 'within_footprint'],
  ]) {
    const other = body(type, status)
    other.data[0].relationships.address.data[0].id = id
    other.included[0].id = id
    response.data.push(...other.data)
    response.included.push(...other.included)
  }
  const fetcher = async () => Response.json(response)
  const onChoices = vi.fn()
  const selected = { ...building, properties: {} }
  expect(await geocodeBuilding(pin, selected, { fetcher, onChoices })).toBeNull()
  expect(onChoices.mock.calls[0][0]).toMatchObject(
    ['als-22-24', 'valid'].map(saanseoiAddressId => ({
      addressMeta: {
        saanseoiAddressId,
        buildingSourceId: 'osm:42',
        longitude: pin.lng,
        latitude: pin.lat,
      },
    })),
  )
  expect(await geocodeBuilding(pin, selected, { fetcher })).toBeNull()
})

it('requires confirmation even for one nearby Canton Road suggestion and retains the exact pin', async () => {
  const point = { lng: 114.16723976935941, lat: 22.301412077021098 }
  const selected: SelectedBuilding = {
    ...building,
    properties: { addr_housenumber: '333' },
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [114.16780561208725, 22.301561941581653],
          [114.16782438755035, 22.301455233682574],
          [114.16717529296875, 22.301365896774143],
          [114.16715919971466, 22.301472604741463],
          [114.16780561208725, 22.301561941581653],
        ],
      ],
    },
  }
  const nearby = body('nearest')
  nearby.data[0].attributes.match.distanceMetres = 35.48
  nearby.included[0].attributes.i18n.en.formattedAddress = '333 CANTON ROAD, KLN'
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ data: [], included: [] }))
    .mockResolvedValueOnce(Response.json(nearby))
  const onChoices = vi.fn()
  expect(await geocodeBuilding(point, selected, { fetcher, onChoices })).toBeNull()
  const [inside, outside] = fetcher.mock.calls.map(([url]) => new URL(url).searchParams)
  expect(inside.has('footprint')).toBe(true)
  expect(outside.has('footprint')).toBe(false)
  expect(outside.get('maxDistance')).toBe('75')
  const [choice] = onChoices.mock.calls[0][0]
  expect(choice.addressMeta).toMatchObject({
    addressMatch: 'nearest',
    longitude: point.lng,
    latitude: point.lat,
    distanceFromPoint: 35.48,
  })
  expect(choice.addressMeta.buildingSourceId).toBeUndefined()
})
