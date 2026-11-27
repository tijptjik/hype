import { describe, expect, it } from 'vitest'
import {
  clipStreet,
  mapStreets,
  planRegistration,
  streetToPlan,
  planToStreet,
} from '../../apps/recorder/src/lib/planGeography'
describe('Recorder geographic context', () => {
  it('preserves original drawing coordinates and refuses unknown release registration', () => {
    const registration = {
      origin: [114, 22],
      sourceCentre: [100, 200],
      rotation: 90,
      metresPerPixel: 2,
      offset: [0, 0],
      footprintId: 'test',
    }
    expect(streetToPlan([114, 22], registration)).toEqual([100, 200])
    const north = streetToPlan([114, 22 + 2 / 111320], registration)
    expect(north[0]).toBeCloseTo(101)
    expect(north[1]).toBeCloseTo(200)
    expect(planRegistration('unreviewed-release')).toBeNull()
    for (const rotation of [0, 87.88657779270143, 180, 275]) {
      const registered = { ...registration, rotation, offset: [3.2, -0.4] }
      const saved: [number, number] = [73, 825]
      const restored = streetToPlan(planToStreet(saved, registered), registered)
      expect(restored[0]).toBeCloseTo(saved[0], 6)
      expect(restored[1]).toBeCloseTo(saved[1], 6)
    }
  })
  it('clips actual road segments without inventing a frontage line', () => {
    expect(clipStreet([-10, 5], [20, 5], [0, 0, 10, 10])).toEqual([
      [0, 5],
      [10, 5],
    ])
    expect(clipStreet([-10, 20], [20, 20], [0, 0, 10, 10])).toBeNull()
    expect(
      mapStreets([
        {
          geometry: {
            type: 'LineString',
            coordinates: [
              [114, 22],
              [115, 23],
            ],
          },
          properties: { kind: 'path', name: 'Footpath' },
        },
      ]),
    ).toEqual([])
    expect(
      mapStreets([
        {
          geometry: {
            type: 'LineString',
            coordinates: [
              [114, 22],
              [115, 23],
            ],
          },
          properties: { kind: 'minor_road', name: '啟德道', 'name:en': 'Kai Tak Road' },
        },
      ])[0].name,
    ).toBe('Kai Tak Road')
  })
})
