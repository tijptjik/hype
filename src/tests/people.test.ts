// TESTS
import { describe, expect, it } from 'vitest'
// DOMAIN
import { profile, appearance, resolveAppearance } from '#lib/people/model.js'

const person = profile.parse({
  name: { en: 'A', 'zh-hant': '甲' },
  title: { en: 'Writer' },
  bio: { en: 'Bio' },
  email: 'private@example.org',
  images: ['image2'],
  portrait: 'image1',
  socials: {
    website: 'https://example.org/',
    instagram: 'https://instagram.com/example',
  },
  published: true,
})
const credit = appearance.parse({ socials: {}, published: true })
describe('People appearance boundaries', () => {
  it('requires both publication decisions', () => {
    expect(resolveAppearance({ ...person, published: false }, credit)).toBeNull()
    expect(resolveAppearance(person, { ...credit, published: false })).toBeNull()
  })
  it('keeps private email and additional gallery out of every appearance', () => {
    expect(resolveAppearance(person, credit)).toEqual({
      name: person.name,
      bio: person.bio,
      title: person.title,
      portrait: 'image1',
      socials: [
        { key: 'website', url: person.socials.website },
        { key: 'instagram', url: person.socials.instagram },
      ],
    })
    expect(appearance.safeParse({ ...credit, email: person.email }).success).toBe(false)
  })
  it('overrides and hides independently, preserving multilingual defaults', () => {
    expect(
      resolveAppearance(person, {
        ...credit,
        name: { en: 'Pen name' },
        title: null,
        portrait: null,
        bio: null,
        socials: { website: null, instagram: 'https://instagram.com/other' },
      }),
    ).toEqual({
      name: { en: 'Pen name' },
      title: {},
      bio: {},
      portrait: '',
      socials: [{ key: 'instagram', url: 'https://instagram.com/other' }],
    })
    expect(person.name['zh-hant']).toBe('甲')
  })
  it('inherits, replaces and hides professional links without exposing private contacts', () => {
    const record = profile.parse({
      ...person,
      socials: { professionalProfile: 'https://example.org/staff' },
    })
    const resolve = (socials: typeof credit.socials) =>
      resolveAppearance(record, { ...credit, socials })
    expect(resolve({})?.socials).toEqual([
      { key: 'professionalProfile', url: 'https://example.org/staff' },
    ])
    expect(resolve({ professionalProfile: null })?.socials).toEqual([])
    expect(
      resolve({ professionalProfile: 'https://example.org/guest' })?.socials[0]?.url,
    ).toBe('https://example.org/guest')
    expect(resolve({})).not.toHaveProperty('email')
  })
  it('rejects invalid contact fields and image selections', () => {
    for (const patch of [
      { email: 'bad' },
      { name: { en: ' ' } },
      { portrait: '../other' },
      { images: ['id', 'id'] },
      { socials: { instagram: 'javascript:alert(1)' } },
    ])
      expect(profile.safeParse({ ...person, ...patch }).success).toBe(false)
  })
})
