// SHARED GEOGRAPHY
export {
  planRegistration,
  planToStreet,
  streetToPlan,
} from '../../../../src/lib/indoor/planCalibration'
export type {
  PlanRegistration,
  MapStreet,
} from '../../../../src/lib/indoor/planCalibration'
import type { MapStreet } from '../../../../src/lib/indoor/planCalibration'
import type { MapPoint } from '../../../../src/lib/fieldResearch/recorder'
import type { Geometry } from 'geojson'
/** Extract named surface carriageways, excluding footpaths and grade-separated roads.
 * @param features Loaded vector map features. @returns Deduplicated geographic road lines.
 */
export function mapStreets(
  features: { geometry: Geometry; properties: Record<string, unknown> | null }[],
): MapStreet[] {
  const result = new Map<string, MapStreet>()
  for (const feature of features) {
    const p = feature.properties
    if (
      !p ||
      !['major_road', 'minor_road', 'highway'].includes(String(p.kind)) ||
      p.is_tunnel ||
      p.is_bridge
    )
      continue
    const name = p['name:en'] || p.name
    if (typeof name !== 'string') continue
    const lines =
      feature.geometry.type === 'LineString'
        ? [feature.geometry.coordinates]
        : feature.geometry.type === 'MultiLineString'
          ? feature.geometry.coordinates
          : []
    for (const line of lines) {
      const points: MapPoint[] = line.map(p => [p[0], p[1]])
      result.set(JSON.stringify([name, points]), { name, points })
    }
  }
  return [...result.values()]
}
/** Clip a road segment to the drawing's context extent.
 * @param a Segment start. @param b Segment end. @param box Left, top, right, bottom.
 * @returns Clipped endpoints or null when the segment misses the context.
 */
export function clipStreet(
  a: MapPoint,
  b: MapPoint,
  box: number[],
): [MapPoint, MapPoint] | null {
  const dx = b[0] - a[0],
    dy = b[1] - a[1]
  let lo = 0,
    hi = 1
  for (const [p, q] of [
    [-dx, a[0] - box[0]],
    [dx, box[2] - a[0]],
    [-dy, a[1] - box[1]],
    [dy, box[3] - a[1]],
  ]) {
    if (p === 0) {
      if (q < 0) return null
      continue
    }
    const t = q / p
    if (p < 0) lo = Math.max(lo, t)
    else hi = Math.min(hi, t)
    if (lo > hi) return null
  }
  return [
    [a[0] + lo * dx, a[1] + lo * dy],
    [a[0] + hi * dx, a[1] + hi * dy],
  ]
}
