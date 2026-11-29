// TYPES
import type { MapPoint } from '../../../../src/lib/fieldResearch/recorder'

export interface StreetSegment {
  label: string
  floorId: string
  px: number
  py: number
  tx: number
  ty: number
}

/** Join deduplicated street edges and label only the longest connected path per name.
 * @param segments Projected, clipped street segments.
 * @returns Continuous paths with a single label for each street and floor.
 * @remarks Disconnected geometry is retained without inventing connections across gaps.
 */
export function streetPaths(
  segments: StreetSegment[],
): { path: string; label: string; length: number }[] {
  const groups = new Map<string, StreetSegment[]>()
  for (const segment of segments) {
    const key = JSON.stringify([
      segment.floorId,
      segment.label.trim().toLocaleUpperCase(),
    ])
    groups.set(key, [...(groups.get(key) ?? []), segment])
  }
  return [...groups.values()].flatMap(group => {
    const key = (p: MapPoint): string => p.map(n => n.toFixed(5)).join(',')
    const edges = new Map<string, [MapPoint, MapPoint]>()
    for (const s of group) {
      const a: MapPoint = [s.px, s.py],
        b: MapPoint = [s.tx, s.ty]
      edges.set([key(a), key(b)].sort().join('|'), [a, b])
    }
    const remaining = [...edges.values()]
    const chains: MapPoint[][] = []
    // Extend both ends, accepting reversed tile geometry and dropping duplicate edges.
    while (remaining.length) {
      const chain = [...remaining.shift()!]
      let changed = true
      while (changed) {
        changed = false
        for (let i = 0; i < remaining.length; i++) {
          const [a, b] = remaining[i]
          if (key(chain.at(-1)!) === key(a)) chain.push(b)
          else if (key(chain.at(-1)!) === key(b)) chain.push(a)
          else if (key(chain[0]) === key(b)) chain.unshift(a)
          else if (key(chain[0]) === key(a)) chain.unshift(b)
          else continue
          remaining.splice(i, 1)
          changed = true
          break
        }
      }
      const first = chain[0],
        last = chain.at(-1)!
      if (
        Math.abs(last[0] - first[0]) > Math.abs(last[1] - first[1])
          ? last[0] < first[0]
          : last[1] > first[1]
      )
        chain.reverse()
      chains.push(chain)
    }
    const paths = chains
      .map(chain => ({
        path: chain.map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join(' '),
        length: chain
          .slice(1)
          .reduce(
            (sum, p, i) => sum + Math.hypot(p[0] - chain[i][0], p[1] - chain[i][1]),
            0,
          ),
        label: '',
      }))
      .sort((a, b) => b.length - a.length)
    if (paths[0]) paths[0].label = group[0].label.trim().toLocaleUpperCase()
    return paths
  })
}
