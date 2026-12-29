// TESTS
import { describe, it, expect } from 'vitest'
// DOMAIN
import {
  propertyValueRegistry,
  listItems,
  normalizeDate,
} from '#lib/properties/value.js'
import { isCompatiblePropertyTransition } from '#lib/db/services/propertyContractTransition.js'
import { PropertyAdminProfileAPI } from '#lib/db/zod/schema/property.js'

describe('plain text lists', () => {
  it('retains order, punctuation, repeated lines and literal JSON', () => {
    const result = propertyValueRegistry.list.normalize(' A; B\r\n   \n["C"]\rD\nD ')
    expect(result).toBe('A; B\n["C"]\nD\nD')
    expect(listItems(result)).toEqual(['A; B', '["C"]', 'D', 'D'])
    expect(propertyValueRegistry.list.normalize(' \r\n')).toBeNull()
    expect(() => propertyValueRegistry.list.normalize('bad\0')).toThrow()
    expect(PropertyAdminProfileAPI.shape.component.parse('ListField')).toBe('ListField')
  })
  it('allows a plain multiline source but protects translated and structured values', () => {
    const before = {
      component: 'TextareaField',
      dataType: 'text',
      cardinality: 'one',
      isTranslatable: false,
      dateResolution: 'day',
      timeMaxHour: 24,
    }
    const after = {
      ...before,
      component: 'ListField',
      dataType: 'list',
      cardinality: 'many',
    }
    expect(
      isCompatiblePropertyTransition(before, after, [
        ['a', 'one\ntwo', null, null, []],
      ]),
    ).toBe(true)
    expect(
      isCompatiblePropertyTransition(before, after, [['a', null, null, '{}', []]]),
    ).toBe(false)
    expect(
      isCompatiblePropertyTransition(before, after, [
        ['a', null, null, null, ['texte']],
      ]),
    ).toBe(false)
  })
  it('keeps partial precision without weakening default day validation', () => {
    for (const date of ['2024', '2024-02', '2024-02-29'])
      expect(normalizeDate(date, 'year')).toBe(date)
    for (const date of ['2023-02-29', '2024-13', '0000'])
      expect(() => normalizeDate(date, 'year')).toThrow()
    expect(() => normalizeDate('2024')).toThrow()
  })
})
