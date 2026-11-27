import { describe, expect, it } from 'vitest'
import { planCalibrationSchema } from '#lib/indoor/planCalibrationSchema.js'
import {
  planRegistration,
  planToStreet,
  streetToPlan,
} from '#lib/indoor/planCalibration.js'
import { planNorth } from '../../apps/recorder/src/lib/planOrientation'
import type { IndoorData, IndoorFeature } from '#lib/indoor/model.js'

describe('reviewed plan calibration', () => {
  it('uses saved heading before inferred registration and does not claim a position', () => {
    const calibration = { rotation: 90, registration: null, heightMetres: null }
    const hash = 'dfec0472a190d141af0077d63cbafaeb6212181a36bbdef5c282e4aa3ebc77ee'
    expect(planRegistration(hash)).not.toBeNull()
    expect(planRegistration(hash, calibration)).toBeNull()
    const north = planNorth(
      { coordinateSpace: 'image-pixels' } as IndoorData,
      { properties: {} } as IndoorFeature,
      hash,
      calibration,
    )
    if (!north) throw new Error('Expected reviewed north')
    expect(north[0]).toBeCloseTo(1)
    expect(north[1]).toBeCloseTo(0)
  })
  it('roundtrips capture coordinates with the reviewed rotation, scale and offsets', () => {
    const registration = {
      origin: [114.19, 22.33],
      sourceCentre: [500, 300],
      rotation: 0,
      metresPerPixel: 0.03,
      offset: [4, -2],
      footprintId: 'reference',
    }
    const resolved = planRegistration('new', {
      rotation: 127,
      registration,
      heightMetres: 32,
    })
    if (!resolved) throw new Error('Expected reviewed registration')
    const p: [number, number] = [123, 456]
    const result = streetToPlan(planToStreet(p, resolved), resolved)
    expect(result[0]).toBeCloseTo(p[0], 5)
    expect(result[1]).toBeCloseTo(p[1], 5)
  })
  it('rejects non-finite or inverted calibration dimensions', () => {
    for (const rotation of [NaN, Infinity, -1, 361])
      expect(
        planCalibrationSchema.safeParse({
          rotation,
          registration: null,
          heightMetres: null,
        }).success,
      ).toBe(false)
    expect(
      planCalibrationSchema.safeParse({
        rotation: 90,
        registration: null,
        heightMetres: -1,
      }).success,
    ).toBe(false)
  })
})
