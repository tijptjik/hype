// MODEL VIEWER
import { $scene, $needsRender } from '@google/model-viewer/lib/model-viewer-base.js'
import {
  CanvasTexture,
  Color,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from 'three'
import proj4 from 'proj4'
// DOMAIN
import { clipStreet, type MapStreet } from './planGeography'
import { streetPaths } from './streetPaths'
// TYPES
import type { ModelViewerElement } from '@google/model-viewer'
import type { ModelScene } from '@google/model-viewer/lib/three-components/ModelScene.js'
import type { MapPoint } from '../../../../src/lib/fieldResearch/recorder'
import type { RecorderLanguage } from './preferences.svelte'

// Match the surveyed CSDI coordinate convention used by modelMapLayer.
const grid = proj4(
  '+proj=tmerc +lat_0=22.3121333333333 +lon_0=114.178555555556 +k=1 +x_0=836694.05 +y_0=819069.8 +ellps=intl +towgs84=-162.619,-276.959,-161.764,0.067753,-2.243648,-1.158828,-1.094246 +units=m +no_defs',
  'WGS84',
)

/** Add depth-tested ground streets without changing the building's camera bounds.
 * @param viewer Loaded building viewer. @param point Geographic location of the building.
 * @param streets Named source roads. @param language Label language.
 * @returns Cleanup for the ground mesh and GPU resources.
 * @remarks Surveyed models retain HK1980 offsets; local models use the Location anchor, as in the map renderer.
 */
export async function bindBuildingStreets(
  viewer: ModelViewerElement,
  point: MapPoint,
  streets: (MapStreet & { names?: Partial<Record<RecorderLanguage, string>> })[],
  language: RecorderLanguage,
): Promise<() => void> {
  const internal = viewer as unknown as {
    [$scene]: ModelScene
    [$needsRender]: () => void
  }
  const scene = internal[$scene]
  const bounds = scene.boundingBox
  const cx = (bounds.min.x + bounds.max.x) / 2,
    cz = (bounds.min.z + bounds.max.z) / 2
  const extent = Math.max(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z)
  if (!(extent > 0)) return () => {}
  const [east, north] = grid.inverse(point)
  const surveyed = Math.abs(cx - east) < 10000 && Math.abs(cz + north) < 10000
  const size = extent * 4
  const left = cx - size / 2,
    top = cz - size / 2
  const segments = streets.flatMap(road => {
    const points = road.points.map(p => {
      const [e, n] = grid.inverse(p)
      return [
        e + (surveyed ? 0 : cx - east),
        -n + (surveyed ? 0 : cz + north),
      ] as MapPoint
    })
    return points.slice(1).flatMap((p, i) => {
      const clipped = clipStreet(points[i], p, [left, top, left + size, top + size])
      return clipped
        ? [
            {
              label: road.names?.[language] || road.name,
              floorId: 'ground',
              px: clipped[0][0] - left,
              py: clipped[0][1] - top,
              tx: clipped[1][0] - left,
              ty: clipped[1][1] - top,
            },
          ]
        : []
    })
  })
  const paths = streetPaths(segments)
  if (!paths.length) return () => {}
  const style = getComputedStyle(viewer)
  const background = new Color(
    style.getPropertyValue('--theme-surface').trim() || '#191c29',
  )
  const roadColor = background
    .clone()
    .convertLinearToSRGB()
    .lerp(
      new Color(
        style.getPropertyValue('--theme-text').trim() || '#ffffff',
      ).convertLinearToSRGB(),
      0.06,
    )
    .convertSRGBToLinear()
    .getStyle()
  const escapeXml = (value: string): string =>
    value.replace(
      /[&<>"']/g,
      c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!,
    )
  const width = extent * 0.24
  const strokes = paths
    .map(
      (p, i) =>
        `<path id="r${i}" d="${p.path}" fill="none" stroke="${roadColor}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`,
    )
    .join('')
  const labels = paths
    .map((p, i) =>
      p.label
        ? `<text fill="${background.getStyle()}" font-family="Roboto Condensed, sans-serif-condensed, sans-serif" font-weight="800" font-size="${Math.min(width * 0.78, (p.length * 0.8) / Math.max(1, p.label.length * 0.7))}" text-anchor="middle" dominant-baseline="central"><textPath href="#r${i}" startOffset="50%">${escapeXml(p.label)}</textPath></text>`
        : '',
    )
    .join('')
  const uri = URL.createObjectURL(
    new Blob(
      [
        `<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="2048" viewBox="0 0 ${size} ${size}">${strokes}${labels}</svg>`,
      ],
      { type: 'image/svg+xml' },
    ),
  )
  const image = new Image()
  try {
    image.src = uri
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 2048
    canvas.getContext('2d')!.drawImage(image, 0, 0)
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    const geometry = new PlaneGeometry(size, size)
    const material = new MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    })
    const mesh = new Mesh(geometry, material)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(cx, bounds.min.y - 0.02, cz)
    mesh.userData.noHit = true
    mesh.raycast = () => {}
    // A sibling of the imported model participates in depth testing but never model framing.
    scene.target.add(mesh)
    internal[$needsRender]()
    return () => {
      scene.target.remove(mesh)
      geometry.dispose()
      material.dispose()
      texture.dispose()
      internal[$needsRender]()
    }
  } finally {
    URL.revokeObjectURL(uri)
  }
}
