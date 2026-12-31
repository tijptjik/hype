// TESTS
import { expect, it } from 'vitest'
// MAP
import { isMarkerFlick, markerStacks } from '#lib/map/markerStacks.js'
import {
  applyProjectSettings,
  projectSettingsForm,
  ProjectSettingsFormSchema,
} from '#lib/projects/mapSettings.js'
// TYPES
import type { FeatureFromCollection } from '#lib/db/zod/schema/feature.types.js'
const row = (id: string, lng = 114, projectId = 'a') =>
  ({
    id,
    projectId,
    geometry: { type: 'Point', coordinates: [lng, 22] },
  }) as FeatureFromCollection

it('keeps single and nearby anchors intact and orders exact matches independently of query order', () => {
  const a = row('a'),
    b = row('b')
  const members = markerStacks([b, row('near', 114.0000001), a], new Map())
  expect([...members.keys()]).toEqual(['a', 'b'])
  expect(members.get('a')).toMatchObject({ x: -16, y: 0 })
  expect(members.get('b')).toMatchObject({ x: 16, y: 0 })
  expect(a.geometry).toEqual({ type: 'Point', coordinates: [114, 22] })
  expect(markerStacks([a, b], new Map([['a', 0]])).size).toBe(0)
})
it('keeps a larger mixed-project group inside its configured radii', () => {
  const group = markerStacks(
    [row('a'), row('b'), row('c', 114, 'b'), row('d', 114, 'c')],
    new Map([
      ['a', 20],
      ['c', 0],
    ]),
  )
  expect(group.size).toBe(3)
  for (const [id, { x, y }] of group)
    expect(Math.hypot(x, y)).toBeCloseTo(id === 'c' ? 16 : 20)
})
it('round trips zero alongside locale changes without exposing unrelated settings for editing', () => {
  const next = applyProjectSettings(
    { privateKey: true, markerSpacingPercent: 10 },
    ProjectSettingsFormSchema.parse(
      '{"markerSpacingPercent":0,"multilingualContent":true}',
    ),
  )
  expect(next.privateKey).toBe(true)
  expect(projectSettingsForm(next)).toEqual({
    markerSpacingPercent: 0,
    multilingualContent: true,
  })
  for (const markerSpacingPercent of [-1, 51, 1.5, '5', null])
    expect(ProjectSettingsFormSchema.safeParse({ markerSpacingPercent }).success).toBe(
      false,
    )
})

it('distinguishes flicks from tap jitter and slow pans', () => {
  expect(isMarkerFlick(4, 10)).toBe(false)
  expect(isMarkerFlick(36, 100)).toBe(true)
  expect(isMarkerFlick(36, 240)).toBe(false)
  expect(isMarkerFlick(160, 500)).toBe(false)
})
