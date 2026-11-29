import { expect, test } from 'bun:test'
import { streetPaths, type StreetSegment } from './streetPaths'

const edge = (px: number, py: number, tx: number, ty: number): StreetSegment => ({
  label: 'Test Road',
  floorId: 'G',
  px,
  py,
  tx,
  ty,
})

test('joins corners and reversed edges, deduplicating repeated tile geometry', () => {
  const paths = streetPaths([edge(0, 0, 10, 0), edge(10, 10, 10, 0), edge(10, 0, 0, 0)])
  expect(paths).toHaveLength(1)
  expect(paths[0].length).toBe(20)
  expect(paths[0].label).toBe('TEST ROAD')
  expect(paths[0].path.match(/L/g)).toHaveLength(2)
})

test('labels a street once while retaining disconnected geometry without bridging gaps', () => {
  const paths = streetPaths([edge(0, 0, 10, 0), edge(20, 0, 25, 0)])
  expect(paths).toHaveLength(2)
  expect(paths.filter(path => path.label)).toHaveLength(1)
  expect(paths[0].length).toBe(10)
  expect(paths[1].length).toBe(5)
})
