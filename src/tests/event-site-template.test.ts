// TESTS
import { it, expect } from 'vitest'
// DOMAIN
import { siteTemplate } from '#lib/server/eventSite/template.js'
import { DEFAULT_FEATURE_TYPES, FeatureTypesSchema } from '#lib/features/intents.js'
import catalogue from '../../scripts/eln/reading-types.json'

it('keeps every inherited default and scopes Reading to the migration', () => {
  const types = FeatureTypesSchema.parse(catalogue)
  expect(types.slice(0, -1)).toEqual(DEFAULT_FEATURE_TYPES)
  expect(types.at(-1)).toMatchObject({
    id: 'reading',
    kind: 'object',
    relation: 'locatedAt',
    associationRequired: false,
    start: 'pin',
  })
})
it('defaults to General and respects configured programme overrides', () => {
  const project = 'vGBvWfSZNELM'
  expect(siteTemplate('another', 'eln-2027', null)).toBe('general')
  expect(siteTemplate(project, 'other', null)).toBe('general')
  expect(siteTemplate('another', 'programme', 'books')).toBe('books')
  for (const id of ['eln-2024', 'eln-2025', 'eln-2026', 'eln-2027']) {
    expect(siteTemplate(project, id, null)).toBe('books')
    expect(siteTemplate(project, id, 'general')).toBe('general')
  }
})
