// SHARED GEOGRAPHY
export {
  planRegistration,
  planToStreet,
  streetToPlan,
} from '../../../../src/lib/indoor/planCalibration'
export type { PlanRegistration } from '../../../../src/lib/indoor/planCalibration'
import type { MapStreet as PlanStreet } from '../../../../src/lib/indoor/planCalibration'
import type { MapPoint } from '../../../../src/lib/fieldResearch/recorder'
import { simplifiedChinese } from '../../../../src/lib/addresses/simplifiedChinese'
import type { Geometry } from 'geojson'
import type { RecorderLanguage } from './preferences.svelte'

export type MapStreet = PlanStreet & {
  names?: Partial<Record<RecorderLanguage, string>>
}

/** Select tile properties in display order for the requested Chinese script.
 * @param language Selected Chinese language. @returns Tile name keys in fallback order.
 */
export function streetNameKeys(language: Exclude<RecorderLanguage, 'en'>): string[] {
  return [
    `name:${language}`,
    'name:zh',
    'name_zh',
    language === 'zh-Hans' ? 'name:zh-Hant' : 'name:zh-Hans',
    'name',
    'name:en',
    'name_en',
    'name2',
  ]
}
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
    const names: MapStreet['names'] = {}
    for (const language of ['zh-Hant', 'zh-Hans'] as const) {
      const label = streetNameKeys(language)
        .map(key => p[key])
        .find(value => typeof value === 'string' && value.trim())
      if (typeof label === 'string')
        names[language] = language === 'zh-Hans' ? simplifiedChinese(label) : label
    }
    const name =
      p['name:en'] || p.name_en || p.name || names['zh-Hant'] || names['zh-Hans']
    if (typeof name !== 'string') continue
    const lines =
      feature.geometry.type === 'LineString'
        ? [feature.geometry.coordinates]
        : feature.geometry.type === 'MultiLineString'
          ? feature.geometry.coordinates
          : []
    for (const line of lines) {
      const points: MapPoint[] = line.map(p => [p[0], p[1]])
      result.set(JSON.stringify([name, points]), { name, names, points })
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
