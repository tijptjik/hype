// INDOOR
import { stationProjection, type Point } from './scene'
import {
  data,
  trace,
  toWorld,
  areas,
  registration,
  venueId,
  floorHeight,
} from './wyndham'
import type { NavigationFloor, NavigationConnection } from './navigation/types'

// TOC • metre geometry • access nodes • candidate links
/** Build candidate connections for offline review only.
 * @returns Local metre floors, blocked links and the geographic inverse for export.
 * @remarks Unknown access deliberately excludes all rooms from live routing.
 */
export function wyndhamNavigation() {
  const plane = stationProjection(data, false, {
    bearing: registration.bearing,
    tilt: 0,
  })
  const floors: NavigationFloor[] = []
  const connections: NavigationConnection[] = []
  for (const id of ['G', '27'] as const) {
    const floor: NavigationFloor = {
      id,
      name: `${id}/F`,
      elevation: floorHeight[id],
      accessPoints: [],
      barriers: [],
      areas: [],
    }
    floors.push(floor)
    for (const unit of data.unit_polygon.features) {
      if (unit.properties.level_id !== id || unit.geometry.type !== 'Polygon') continue
      const key = String(unit.properties.unit_id)
      floor.areas.push({
        id: key,
        access: 'unknown',
        transit:
          unit.properties.unit_category === 'elevator' ||
          ['G-entrance', 'social-gallery', 'G-lobby'].includes(key),
        geometry: {
          ...unit,
          geometry: {
            type: 'Polygon',
            coordinates: unit.geometry.coordinates.map(r =>
              r.map(p => plane.project(p, id)),
            ),
          },
        },
      })
    }
    const node = (key: string, areaId: string, p: Point) => {
      floor.accessPoints.push({ id: key, areaId, point: plane.project(toWorld(p), id) })
      return { floorId: id, accessPointId: key }
    }
    const port = (key: string, areaId: string, x: number, y: number) =>
      node(key, areaId, trace(id, x, y))
    for (const area of areas.filter(a => a.floor === id))
      node(area.id, area.id, area.point)
    if (id === 'G') {
      node('wyndham-street', 'G-entrance', [-15.75, 5.7])
      connections.push(
        candidate(
          'gallery-door',
          'door',
          port('outside', 'G-entrance', 100, 284),
          port('inside', 'social-gallery', 100, 274),
          ['G-door-0'],
        ),
      )
      connections.push(
        candidate(
          'gallery-lobby',
          'passage',
          port('gallery-return', 'social-gallery', 267, 293),
          port('lobby-return', 'G-lobby', 277, 293),
          ['social-gallery', 'G-lobby'],
        ),
      )
      connections.push(
        candidate(
          'hall-divider',
          'passage',
          port('gallery-east', 'social-gallery', 268, 213),
          port('hall-west', 'social-hall', 278, 213),
          ['G-door-2'],
        ),
      )
      port('daguilar-lobby', 'G-lobby', 621, 160)
      port('lobby-east', 'G-lobby', 584, 285)
    } else {
      port('studio-east', 'social-studio', 508, 305)
      port('studio-turn', 'social-studio', 508, 168)
      connections.push(
        candidate(
          'pantry-door',
          'door',
          port('studio-pantry', 'social-studio', 430, 211),
          port('pantry', '27-pantry', 430, 221),
          ['27-door-1'],
        ),
      )
    }
    // Landing positions are offset into walkable space on either side of the lift threshold.
    for (let i = 1; i <= 3; i++) {
      const key = `${id}-lift-${i}`
      const car = node(key, key, [
        registration.lift[0] + (i - 2) * registration.liftPitch,
        registration.lift[1],
      ])
      const landing = port(
        `${key}-landing`,
        id === 'G' ? 'G-lobby' : 'social-studio',
        (id === 'G' ? 482 : 378) + (i - 2) * 61.5,
        305,
      )
      connections.push(candidate(`${key}-door`, 'door', landing, car, [key]))
      if (id === '27')
        connections.push(
          candidate(
            `shaft-${i}`,
            'lift',
            { floorId: 'G', accessPointId: `G-lift-${i}` },
            car,
            [`G-lift-${i}`, key],
          ),
        )
    }
  }
  return { floors, connections, plane }
}
/** Keep even visible doorways disabled until access and circulation have been reviewed. */
function candidate(
  id: string,
  kind: NavigationConnection['kind'],
  from: NavigationConnection['from'],
  to: NavigationConnection['to'],
  sourceIds: string[],
): NavigationConnection {
  return {
    id,
    kind,
    from,
    to,
    sourceIds,
    enabled: false,
    evidence: 'candidate',
    direction: 'both',
  }
}

/** Export an offline authoring graph. Unknown access must be resolved before compilation.
 * @returns WGS84 nodes, provisional elevations, source links and within-room paths.
 */
export function wyndhamReviewGraph() {
  const { floors, connections, plane } = wyndhamNavigation()
  const nodes = floors.flatMap(f =>
    f.accessPoints.map(n => ({
      id: n.id,
      unitId: n.areaId,
      point: plane.unproject(n.point, f.id),
      floorIds: [f.id],
      z: f.elevation,
    })),
  )
  const paths = [
    ['wyndham-street', 'outside'],
    ['inside', 'social-gallery', 'gallery-return'],
    ['social-gallery', 'gallery-east'],
    ['hall-west', 'social-hall'],
    [
      'lobby-return',
      'G-lift-1-landing',
      'G-lift-2-landing',
      'G-lift-3-landing',
      'lobby-east',
      'daguilar-lobby',
    ],
    [
      '27-lift-1-landing',
      '27-lift-2-landing',
      '27-lift-3-landing',
      'studio-east',
      'studio-turn',
      'social-studio',
    ],
    ['social-studio', 'studio-pantry'],
  ]
  const edges = [
    ...connections.map(c => ({
      id: c.id,
      nodeIds: [c.from.accessPointId, c.to.accessPointId],
      kind: c.kind,
      sourceIds: c.sourceIds,
    })),
    ...paths.flatMap(path =>
      path.slice(1).map((end, i) => ({
        id: `walk-${path[i]}-${end}`,
        nodeIds: [path[i], end],
        kind: 'walkway',
        sourceIds: [nodes.find(n => n.id === end)?.unitId],
      })),
    ),
  ].map(e => {
    const pair = e.nodeIds.map(id => {
      const floor = floors.find(f => f.accessPoints.some(n => n.id === id))
      const port = floor?.accessPoints.find(n => n.id === id)
      if (!floor || !port) throw Error(`Missing node ${id}`)
      return { floor, port }
    })
    const [{ floor: a, port: p }, { floor: b, port: q }] = pair
    const length = Math.hypot(
      p.point[0] - q.point[0],
      p.point[1] - q.point[1],
      a.elevation - b.elevation,
    )
    return {
      ...e,
      levels: [...new Set(pair.map(({ floor }) => (floor.id === 'G' ? 0 : 27)))],
      length,
      direction: 'both',
      enabled: false,
      access: 'unknown',
      wheelchair: 'unknown',
      evidence: 'candidate',
    }
  })
  const places = nodes.map(n => ({
    id: n.id,
    levelId: n.floorIds[0],
    unitId: n.unitId,
    nodeIds: [n.id],
  }))
  return {
    schemaVersion: 1,
    code: 'WYNDHAM-DRAFT',
    venueId,
    reviewOnly: true,
    nodes,
    edges,
    places,
    portals: [],
  }
}
