// TESTS
import { expect, it } from 'vitest'
// DOMAIN
import { programme } from '#lib/server/eventSite/programme.js'
// TYPES
import type { D1Database } from '@cloudflare/workers-types'

it('keeps the historical address only for stops on the original annual layer', async () => {
  const edition = {
    id: 'eln-2024',
    project: 'vGBvWfSZNELM',
    year: '2024',
    layer: null,
    title: 'European Literature Night 2024',
    start: '2024-11-16T15:30',
  }
  const stops = ['lvWu_dCwiVZt', 'other'].map(layerId => ({
    id: layerId,
    layerId,
    projectCode: 'eln',
    title: layerId,
    address: 'Original address',
    linked: 1,
    venueName: 'Current venue',
    fields: '{}',
    readings: '[]',
    times: '["2024-11-16T15:30"]',
  }))
  const db = {
    prepare: (sql: string) => ({
      first: async () => null,
      bind: () => ({
        all: async () => ({
          results: sql.includes('WITH members') ? stops : [edition],
        }),
      }),
    }),
  } as unknown as D1Database
  const result = await programme(db, ['eln', '2024'])
  expect(result?.stops.map(stop => stop.venue)).toEqual([
    'Original address',
    'Current venue',
  ])
  expect(result?.stops[0].times).toEqual(['15:30'])
})
