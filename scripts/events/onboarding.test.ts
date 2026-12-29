// TESTS
import { expect, test } from 'bun:test'
// DOMAIN
import { eventSetupUrl, resumeEventSetup } from '../../src/lib/events/onboarding'

const map = { organisationId: 'org', projectId: 'project', layerId: 'layer' }
const origin = 'https://example.test'

test('event handoff preserves the map and selected venues exactly once', () => {
  const url = new URL(eventSetupUrl(map, ['first', 'second', 'first'], true), origin)
  expect(url.pathname).toBe('/admin/features/new')
  url.hash = 'location'
  const result = resumeEventSetup(url, map, 'saved')
  expect(result).toBe(eventSetupUrl(map, ['first', 'second', 'saved']))
  expect(resumeEventSetup(url, map, 'second')).toBe(
    eventSetupUrl(map, ['first', 'second']),
  )
})

test('standalone Feature creation stays standalone and another map cannot inherit venues', () => {
  expect(
    resumeEventSetup(new URL('/admin/features/new', origin), map, 'saved'),
  ).toBeNull()
  const url = new URL(eventSetupUrl(map, ['first'], true), origin)
  const other = { ...map, layerId: 'other' }
  expect(resumeEventSetup(url, other, 'saved')).toBe(eventSetupUrl(other, ['saved']))
})
