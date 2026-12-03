// GEOMETRY
import polygonClipping, {
  type MultiPolygon as ClippingMultiPolygon,
} from 'polygon-clipping'
// DATA
import registrations from './planRegistrations.json'
// TYPES
import type { MapPoint } from '../fieldResearch/recorder'
import type { Polygon, MultiPolygon } from 'geojson'
export type PlanRegistration = {
  origin: number[]
  sourceCentre: number[]
  rotation: number
  metresPerPixel: number
  offset: number[]
  footprint?: Polygon | MultiPolygon
  // Older single-footprint calibrations omit this list.
  footprintIds?: string[]
  footprintId: string
}
export type PlanCalibration = {
  rotation: number
  registration: PlanRegistration | null
  heightMetres: number | null
}
export type MapStreet = { name: string; points: MapPoint[] }
/** @param hash Immutable drawing release. @param calibration Reviewed admin calibration, when available. @returns Geographic registration, or null for an explicit heading-only review. */
export function planRegistration(
  hash: string,
  calibration?: PlanCalibration | null,
): PlanRegistration | null {
  if (calibration)
    return calibration.registration
      ? { ...calibration.registration, rotation: calibration.rotation }
      : null
  return (registrations as unknown as Record<string, PlanRegistration>)[hash] ?? null
}
/** @param point Geographic road coordinate. @param registration Audited plan transform. @returns Original drawing coordinates, preserving existing capture pins. */
export function streetToPlan(
  point: MapPoint,
  registration: PlanRegistration,
): MapPoint {
  const r = registration,
    angle = (r.rotation * Math.PI) / 180
  const east =
    (point[0] - r.origin[0]) * 111320 * Math.cos((r.origin[1] * Math.PI) / 180) -
    r.offset[0]
  const north = (point[1] - r.origin[1]) * 111320 - r.offset[1]
  return [
    r.sourceCentre[0] +
      (east * Math.cos(angle) + north * Math.sin(angle)) / r.metresPerPixel,
    r.sourceCentre[1] +
      (east * Math.sin(angle) - north * Math.cos(angle)) / r.metresPerPixel,
  ]
}
/** Convert a saved drawing cross to geographic coordinates using its exact release registration.
 * @param point Original drawing coordinates. @param registration Reviewed geographic transform.
 * @returns Longitude and latitude, without changing the saved capture coordinates.
 */
export function planToStreet(
  point: MapPoint,
  registration: PlanRegistration,
): MapPoint {
  const r = registration
  const angle = (r.rotation * Math.PI) / 180
  const x = (point[0] - r.sourceCentre[0]) * r.metresPerPixel
  const y = (r.sourceCentre[1] - point[1]) * r.metresPerPixel
  const east = x * Math.cos(angle) - y * Math.sin(angle) + r.offset[0]
  const north = x * Math.sin(angle) + y * Math.cos(angle) + r.offset[1]
  return [
    r.origin[0] + east / (111320 * Math.cos((r.origin[1] * Math.PI) / 180)),
    r.origin[1] + north / 111320,
  ]
}

/** Combine all selected reference footprints, retaining disconnected parts and courtyard holes.
 * @param geometries Selected government polygons. @returns Their union, or null for an empty selection.
 */
export function combinePlanFootprints(
  geometries: (Polygon | MultiPolygon)[],
): MultiPolygon | null {
  if (!geometries.length) return null
  const polygons = geometries.map(
    geometry =>
      (geometry.type === 'Polygon'
        ? [geometry.coordinates]
        : geometry.coordinates) as ClippingMultiPolygon,
  )
  return {
    type: 'MultiPolygon',
    coordinates: polygonClipping.union(polygons[0], ...polygons.slice(1)),
  }
}

/**
 * Suggest a uniform fit by aligning the longest edges and scaling the rotated plan.
 * @param planRings Plan rings in image pixels, with Y increasing down.
 * @param footprintRings Reference rings in local metres, with Y increasing north.
 * @param currentRotation Current heading in degrees, used to resolve the 180° ambiguity.
 * @returns A starting alignment, or null for degenerate geometry.
 */
export function suggestPlanAlignment(
  planRings: number[][][],
  footprintRings: number[][][],
  currentRotation: number,
): Pick<
  PlanRegistration,
  'rotation' | 'sourceCentre' | 'metresPerPixel' | 'offset'
> | null {
  const planEdge = longestEdge(planRings, -1)
  const footprintEdge = longestEdge(footprintRings, 1)
  if (planEdge === null || footprintEdge === null) return null
  const difference = ((footprintEdge - planEdge) * 180) / Math.PI
  const nearest =
    difference + 180 * Math.round(((currentRotation || 0) - difference) / 180)
  const rotation = ((nearest % 360) + 360) % 360
  const radians = (rotation * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  const plan = extent(
    planRings.flat().map(([x, y]) => [x * cos + y * sin, x * sin - y * cos]),
  )
  const footprint = extent(footprintRings.flat())
  const metresPerPixel = footprint.span / plan.span
  if (!Number.isFinite(metresPerPixel) || metresPerPixel <= 0 || metresPerPixel > 1000)
    return null
  const [x, y] = plan.centre
  return {
    rotation,
    sourceCentre: [x * cos + y * sin, x * sin - y * cos],
    metresPerPixel,
    offset: footprint.centre,
  }
}

/** Find the direction of the longest boundary edge. @param rings Boundary rings. @param ySign Sign to convert Y to up. @returns Edge angle in radians. */
function longestEdge(rings: number[][][], ySign: number): number | null {
  let longest = 0
  let angle = null
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i++) {
      const dx = ring[i][0] - ring[i - 1][0]
      const dy = (ring[i][1] - ring[i - 1][1]) * ySign
      const length = dx * dx + dy * dy
      if (length > longest) {
        longest = length
        angle = Math.atan2(dy, dx)
      }
    }
  }
  return angle
}

/** Measure an axis-aligned extent. @param points Points in the measurement frame. @returns Centre and longest span. */
function extent(points: number[][]): { centre: [number, number]; span: number } {
  let left = Infinity
  let right = -Infinity
  let bottom = Infinity
  let top = -Infinity
  for (const [x, y] of points) {
    left = Math.min(left, x)
    right = Math.max(right, x)
    bottom = Math.min(bottom, y)
    top = Math.max(top, y)
  }
  return {
    centre: [(left + right) / 2, (bottom + top) / 2],
    span: Math.max(right - left, top - bottom),
  }
}
