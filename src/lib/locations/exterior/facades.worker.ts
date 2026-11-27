// THREE
import { Ray, Vector3 } from 'three'
// DOMAIN
import { textureHeight } from './floorTexture'
import { facadeViews } from './floorAlignment'
import { exteriorTriangles } from './facadeGeometry'
import {
  segmentFacades,
  type ExteriorTriangle,
  type FacadeAnalysis,
  type FloorElevation,
} from './facades'

type LegacyMarker = {
  facadeId: string
  percent: [number, number]
  blend: number
  anchors: [number, number][]
}

/** Recover the visible wall depth for records created before mesh depth was saved.
 * @param triangles World-space triangles of the pinned geometry.
 * @param analysis Segmented walls in the model. @param marker Saved placement on that facade.
 * @returns Signed depth from the facade plane, or undefined if no wall matches.
 */
function recoverDepth(
  triangles: ExteriorTriangle[],
  analysis: FacadeAnalysis,
  marker: LegacyMarker,
): number | undefined {
  const face = facadeViews(analysis.facades).find(view => view.id === marker.facadeId)
  if (!face) return
  const surfaces = new Set(face.surfaceIds)
  const wallTriangles = new Set(
    analysis.facades.filter(f => surfaces.has(f.id)).flatMap(f => f.triangleIds),
  )
  const normal = new Vector3(...face.normal)
  const across = (marker.percent[0] / 100 - 0.5) * face.width
  const point = new Vector3(...face.centre).addScaledVector(
    new Vector3(...face.right),
    across,
  )
  point.y = textureHeight(
    face.bottom + (marker.percent[1] / 100) * (face.top - face.bottom),
    marker.anchors,
    marker.blend,
  )
  // The reference plane bounds every wall in this view. Trace inward to the first visible surface.
  const ray = new Ray(point.clone().add(normal), normal.clone().negate())
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    hit = new Vector3()
  let depth: number | undefined
  for (const { id, vertices } of triangles) {
    if (!wallTriangles.has(id)) continue
    a.fromArray(vertices[0])
    b.fromArray(vertices[1])
    c.fromArray(vertices[2])
    if (!ray.intersectTriangle(a, b, c, true, hit)) continue
    const offset = hit.sub(point).dot(normal)
    if (depth === undefined || offset > depth) depth = offset
  }
  return depth
}

self.onmessage = (
  event: MessageEvent<{
    buffer: ArrayBuffer
    assetId: string
    frontViewId?: string | null
    floors?: FloorElevation[]
    marker?: LegacyMarker
    storeyHeight?: number
  }>,
) => {
  try {
    const { buffer, frontViewId, marker, ...options } = event.data
    const triangles = exteriorTriangles(buffer)
    const result = segmentFacades(triangles, options)
    if (frontViewId === undefined) {
      self.postMessage({
        result,
        depth: marker ? recoverDepth(triangles, result, marker) : undefined,
      })
    } else {
      // Gallery previews need only the heading of the reviewed or largest façade.
      const views = facadeViews(result.facades)
      const front = views.find(view => view.id === frontViewId) ?? views[0]
      const heading = front
        ? (Math.atan2(front.normal[0], front.normal[2]) * 180) / Math.PI
        : null
      self.postMessage({ heading })
    }
  } catch (cause) {
    self.postMessage({
      error:
        cause instanceof Error ? cause.message : 'Could not analyse exterior geometry.',
    })
  }
}
