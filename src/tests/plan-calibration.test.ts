import { describe, expect, it } from 'vitest'
import { planCalibrationSchema } from '#lib/indoor/planCalibrationSchema.js'
import {
  combinePlanFootprints,
  planRegistration,
  planToStreet,
  streetToPlan,
  suggestPlanAlignment,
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

describe('combined calibration footprints', () => {
  const square = (x: number) => ({
    type: 'Polygon' as const,
    coordinates: [
      [
        [x, 0],
        [x + 2, 0],
        [x + 2, 2],
        [x, 2],
        [x, 0],
      ],
    ],
  })
  it('unions touching and overlapping references without filling gaps between buildings', () => {
    expect(combinePlanFootprints([])).toBeNull()
    expect(combinePlanFootprints([square(0), square(2)])?.coordinates).toHaveLength(1)
    expect(combinePlanFootprints([square(0), square(1)])?.coordinates).toHaveLength(1)
    expect(combinePlanFootprints([square(0), square(4)])?.coordinates).toHaveLength(2)
  })
  it('retains courtyard holes and all source identities through schema serialization', () => {
    const courtyard = {
      type: 'Polygon' as const,
      coordinates: [
        [
          [0, 0],
          [10, 0],
          [10, 10],
          [0, 10],
          [0, 0],
        ],
        [
          [2, 2],
          [2, 4],
          [4, 4],
          [4, 2],
          [2, 2],
        ],
      ],
    }
    const footprint = combinePlanFootprints([courtyard, square(12)])!
    expect(footprint.coordinates[0]).toHaveLength(2)
    const input = {
      rotation: 90,
      heightMetres: null,
      registration: {
        origin: [114, 22],
        sourceCentre: [0, 0],
        offset: [0, 0],
        rotation: 90,
        metresPerPixel: 0.1,
        footprintId: 'a',
        footprintIds: ['a', 'b'],
        footprint,
      },
    }
    expect(
      planCalibrationSchema.parse(JSON.parse(JSON.stringify(input))).registration
        ?.footprintIds,
    ).toEqual(['a', 'b'])
    expect(
      planCalibrationSchema.safeParse({
        ...input,
        registration: { ...input.registration, footprintIds: ['a', 'a'] },
      }).success,
    ).toBe(false)
  })
})

describe('suggested plan alignment', () => {
  const plan = [
    [
      [10, 20],
      [110, 20],
      [110, 40],
      [10, 40],
      [10, 20],
    ],
  ]
  const footprint = [
    [
      [2, 3],
      [2, 13],
      [4, 13],
      [4, 3],
      [2, 3],
    ],
  ]

  it('rotates an image-space plan before scaling and centring it', () => {
    const fit = suggestPlanAlignment(plan, footprint, 85)!
    expect(fit.rotation).toBeCloseTo(90)
    expect(fit.metresPerPixel).toBeCloseTo(0.1)
    expect(fit.sourceCentre[0]).toBeCloseTo(60)
    expect(fit.sourceCentre[1]).toBeCloseTo(30)
    expect(fit.offset).toEqual([3, 8])
    expect(suggestPlanAlignment(plan, footprint, 280)?.rotation).toBeCloseTo(270)
  })

  it('requires a measurable plan and reference', () => {
    expect(suggestPlanAlignment(plan, [], 0)).toBeNull()
    expect(
      suggestPlanAlignment(
        [
          [
            [0, 0],
            [0, 0],
          ],
        ],
        footprint,
        0,
      ),
    ).toBeNull()
  })
})
