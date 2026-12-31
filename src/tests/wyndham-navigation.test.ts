// TESTS
import { expect, it } from 'vitest'
// INDOOR
import {
  sourceGraphSchema,
  routeSourceGraph,
} from '#lib/indoor/navigation/sourceGraph.js'
import { wyndhamNavigation, wyndhamReviewGraph } from '#lib/indoor/wyndhamNavigation.js'
import { FloorRepository } from '#lib/indoor/navigation/floors.js'
import { IndoorRouter } from '#lib/indoor/navigation/router.js'
import { contains, insideSegment } from '#lib/indoor/navigation/geometry.js'

it('blocks unverified access and exercises each proposed lift independently on disposable review graphs', async () => {
  const { floors, connections } = wyndhamNavigation()
  for (const floor of floors)
    for (const node of floor.accessPoints) {
      const geometry = floor.areas.find(a => a.id === node.areaId)?.geometry
      expect(geometry && contains(node.point, geometry), node.id).toBe(true)
    }
  const repo = () =>
    new FloorRepository(['G', '27'], async id => {
      const floor = floors.find(f => f.id === id)
      if (!floor) throw Error(id)
      return floor
    })
  const endpoint = (i: number, id: string) => {
    const node = floors[i].accessPoints.find(n => n.id === id)
    if (!node) throw Error(id)
    return { floorId: floors[i].id, ...node }
  }
  const start = endpoint(0, 'wyndham-street'),
    end = endpoint(1, 'social-studio')
  expect(await new IndoorRouter(repo(), connections).route(start, end)).toBeNull()
  for (const floor of floors) for (const area of floor.areas) area.access = 'unpaid'
  expect(await new IndoorRouter(repo(), connections).route(start, end)).toBeNull()
  for (const i of [1, 2, 3]) {
    const router = new IndoorRouter(
      repo(),
      connections.map(c => ({
        ...c,
        enabled: c.kind !== 'lift' || c.id === `shaft-${i}`,
        evidence: 'reviewed-layout' as const,
      })),
    )
    const route = await router.route(start, end)
    expect(route?.connectionIds).toEqual([
      'gallery-door',
      'gallery-lobby',
      `G-lift-${i}-door`,
      `shaft-${i}`,
      `27-lift-${i}-door`,
    ])
    expect((await router.route(end, start))?.connectionIds).toEqual(
      route?.connectionIds.toReversed(),
    )
    expect(
      (await router.route(start, endpoint(0, 'social-hall')))?.connectionIds,
    ).toContain('hall-divider')
  }
})

it('keeps review paths inside walkable surfaces and validates the station format only after simulated approval', () => {
  const graph = wyndhamReviewGraph()
  expect(sourceGraphSchema.safeParse(graph).success).toBe(false)
  const { floors } = wyndhamNavigation()
  expect(new Set(graph.nodes.map(n => n.id)).size).toBe(graph.nodes.length)
  for (const edge of graph.edges) {
    expect(edge.enabled).toBe(false)
    if (edge.kind !== 'walkway') continue
    const floor = floors.find(f => f.accessPoints.some(n => n.id === edge.nodeIds[0]))
    const [a, b] = edge.nodeIds.map(id => floor?.accessPoints.find(n => n.id === id))
    const area = floor?.areas.find(u => u.id === a?.areaId)
    expect(
      a &&
        b &&
        area &&
        a.areaId === b.areaId &&
        insideSegment(a.point, b.point, area.geometry),
      edge.id,
    ).toBe(true)
  }
  const simulated = sourceGraphSchema.parse({
    ...graph,
    edges: graph.edges.map(e => ({
      ...e,
      access: 'unpaid',
      seconds: e.kind === 'lift' ? 20 + e.length : e.length / 1.3,
    })),
  })
  const route = routeSourceGraph(simulated, ['wyndham-street'], ['social-studio'])
  expect(route?.connectionIds).toContain('gallery-door')
  expect(route?.connectionIds).toContain('gallery-lobby')
  expect(route?.connectionIds.filter(id => id.startsWith('shaft-'))).toHaveLength(1)
})
