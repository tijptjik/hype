// TESTS
import { it, expect } from 'vitest'
// PRESENTATION
import {
  readingMinutes,
  readingDays,
  readingCredit,
  readingLink,
} from '#lib/features/bookReadings.js'
import { resolveFeatureCardType } from '#lib/features/cardType.js'

const person = {
  published: true,
  name: { en: 'Writer' },
  bio: { en: 'Biography' },
  portrait: 'portrait',
  socials: {},
}
const row = {
  role: 'translator',
  person: JSON.stringify(person),
  approved: 1,
  overrides: JSON.stringify({ published: true, socials: {} }),
}
it('inherits the project renderer and respects layer overrides', () => {
  const project = { cardStyleCode: 'book-readings' }
  expect(resolveFeatureCardType({ project })).toBe('book-readings')
  expect(resolveFeatureCardType({ project, layer: { cardStyleCode: 'full' } })).toBe(
    'standard',
  )
})
it('requires public credit and profile, portrait grant and bio for translator', () => {
  expect(readingCredit(row, 'en')?.portrait).toBe('portrait')
  expect(readingCredit({ ...row, approved: 0 }, 'en')).toBeNull()
  expect(readingCredit({ ...row, role: 'author', approved: 0 }, 'en')?.portrait).toBe(
    '',
  )
  for (const overrides of [
    { published: false },
    { portrait: null },
    { bio: null },
    { bio: { en: ' ' } },
  ]) {
    expect(
      readingCredit(
        {
          ...row,
          overrides: JSON.stringify({ published: true, socials: {}, ...overrides }),
        },
        'en',
      ),
    ).toBeNull()
  }
  expect(
    readingCredit(
      { ...row, person: JSON.stringify({ ...person, published: false }) },
      'en',
    ),
  ).toBeNull()
})
it('uses Hong Kong days, shows only starts and removes duplicates', () => {
  const t = Date.parse('2027-02-20T16:30:00Z') / 1000
  const days = readingDays(
    [t, t - 3600, t, t - 1800].map(start => ({ start, end: start + 600 })),
    'en',
  )
  expect([...days].map(([day, slots]) => [day, ...slots])).toEqual([
    ['February 20, 2027', '23:30'],
    ['February 21, 2027', '00:00', '00:30'],
  ])
})
it('does not invent missing links or accept lookalike destinations', () => {
  expect(readingLink('https://hardcover.app/books/ceilings', 'hardcover.app')).toBe(
    'https://hardcover.app/books/ceilings',
  )
  for (const url of [
    undefined,
    'javascript:alert(1)',
    'https://bookazine.com.hk.invalid/products/example',
    'http://bookazine.com.hk',
  ])
    expect(readingLink(url, 'bookazine.com.hk')).toBeUndefined()
})

it('resolves translated bios with the same language tags as credit names', () => {
  const author = { ...person, bio: { en: 'Biography', 'zh-hant': '簡介' } }
  expect(
    readingCredit({ ...row, person: JSON.stringify(author) }, 'zh-Hant')?.bio,
  ).toBe('簡介')
})

it('only reports a common positive whole-minute duration', () => {
  const first = { start: 0, end: 900 }
  expect(readingMinutes([first, { start: 3600, end: 4500 }])).toBe(15)
  expect(readingMinutes([])).toBeNull()
  for (const end of [0, -600, 601, 600]) {
    expect(readingMinutes([first, { start: 0, end }])).toBeNull()
    if (end !== 600) expect(readingMinutes([{ start: 0, end }])).toBeNull()
  }
})
