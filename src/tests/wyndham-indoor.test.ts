// TESTS
import { expect, it } from 'vitest'
// GEOMETRY
import clipping, { type Polygon } from 'polygon-clipping'
// INDOOR
import {
  areas,
  data,
  directory,
  registration,
  streets,
  toWorld,
  wyndhamData,
} from '#lib/indoor/wyndham.js'
import { centre, type IndoorFeature } from '#lib/indoor/model.js'
import { type Point, stationProjection } from '#lib/indoor/scene.js'

function rings(f: IndoorFeature): Polygon {
  if (f.geometry.type !== 'Polygon') throw Error('Missing outline')
  return f.geometry.coordinates as Polygon
}
function distance(p: Point, line: Point[]): number {
  const cam = stationProjection(data, false, { bearing: 0 })
  const [x, y] = cam.project(p, 'G')
  return Math.min(
    ...line.slice(1).map((end, i) => {
      const [a, b] = cam.project(line[i], 'G'),
        [c, d] = cam.project(end, 'G')
      const dx = c - a,
        dy = d - b
      const t = Math.min(
        1,
        Math.max(0, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy)),
      )
      return Math.hypot(x - a - t * dx, y - b - t * dy)
    }),
  )
}
it('registers the same three lift shafts on just two surveyed outlines', () => {
  expect(data.level_polygon.features.map(f => f.properties.level_ordinal)).toEqual([
    0, 27,
  ])
  const lifts = data.unit_polygon.features.filter(
    u => u.properties.unit_category === 'elevator',
  )
  expect(lifts).toHaveLength(6)
  for (let i = 0; i < 3; i++) expect(lifts[i].geometry).toEqual(lifts[i + 3].geometry)
})
it('keeps units inside the appropriate building and interiors disjoint', () => {
  for (const level of data.level_polygon.features) {
    const units = data.unit_polygon.features.filter(
      f => f.properties.level_id === level.properties.level_id,
    )
    for (const [i, f] of units.entries()) {
      expect(clipping.difference(rings(f), rings(level))).toEqual([])
      for (const other of units.slice(i + 1))
        expect(clipping.intersection(rings(f), rings(other))).toEqual([])
    }
  }
})
it('puts the Gallery approach on Wyndham Street and the opposite lobby towards D’Aguilar', () => {
  const entry = data.unit_polygon.features.find(
    u => u.properties.unit_id === 'G-entrance',
  )
  if (!entry) throw Error('Missing approach')
  const [, , a, b] = rings(entry)[0]
  const edge: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const lobby = centre(data.opening_line.features[1])
  expect(distance(edge, rings(data.level_polygon.features[0])[0])).toBeLessThan(0.1)
  expect(distance(edge, streets[0])).toBeLessThan(distance(edge, streets[1]))
  expect(distance(lobby, streets[1])).toBeLessThan(distance(lobby, streets[0]))
})
it('keeps distinct selectable Area pins and moves them with the plan, not the survey', () => {
  expect(directory.map(p => p.markerFeature?.properties.canonical_location_id)).toEqual(
    ['YSM4aASqPdc4', 'mdzxC4X2iyEJ', 'dqc3kXTI1Fxg'],
  )
  const fit = { ...registration, east: 1 }
  const moved = wyndhamData(fit)
  expect(moved.level_polygon).toEqual(data.level_polygon)
  for (const [i, a] of areas.entries()) {
    expect(centre(moved.amenity_point.features[i])).toEqual(toWorld(a.point, fit))
    expect(centre(data.amenity_point.features[i])).toEqual(toWorld(a.point))
  }
  expect(
    new Set(directory.map(p => JSON.stringify(p.markerFeature?.geometry))).size,
  ).toBe(3)
})
