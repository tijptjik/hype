// TESTS
import { describe, expect, it } from 'vitest'
// DOMAIN
import { profileFields, sharedProfile } from '#lib/people/sharedProfile.js'
import { appearanceRows, profileLocales } from '#lib/people/appearanceRows.js'
import {
  creditName,
  findHonorifics,
  honorifics,
  selectedHonorific,
} from '#lib/people/honorific.js'
import { network } from '#lib/people/links.js'
import { changedModelTabs, gateModelFormData } from '#lib/forms/modelTabs.js'
import {
  profile,
  appearance,
  resolveAppearance,
  overriddenLocales,
  hasAppearanceOverrides,
  editTranslation,
  peopleValues,
  peoplePacket,
} from '#lib/people/model.js'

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

describe('People fields', () => {
  it('keeps untouched languages live and preserves a hidden language across edits', () => {
    const shared = { ...person, bio: { en: 'Original', 'zh-hant': '甲' } }
    const draft = appearance.parse(credit)
    editTranslation(shared, draft, 'bio', 'en', 'New')
    expect(draft.bio).toEqual({ en: 'New' })
    shared.bio['zh-hant'] = '乙'
    expect(resolveAppearance(shared, draft)?.bio).toEqual({
      en: 'New',
      'zh-hant': '乙',
    })
    editTranslation(shared, draft, 'bio', 'zh-hant', '')
    editTranslation(shared, draft, 'bio', 'en')
    expect(resolveAppearance(shared, draft)?.bio).toEqual({
      en: 'Original',
      'zh-hant': '',
    })
    editTranslation(shared, draft, 'bio', 'zh-hant')
    expect(draft).toEqual(credit)
  })
})

it('exposes ordered role rows and the first person without private fields', () => {
  const first = resolveAppearance(person, credit)!
  const second = resolveAppearance(person, { ...credit, name: { en: 'Second' } })!
  const values = peopleValues(
    new Map([
      ['author', [first, second]],
      ['reader', []],
    ]),
  )
  expect(values.author.image).toBe('image1')
  expect(values.author.name?.en).toBe('A')
  expect(values.author.rows[1].name.en).toBe('Second')
  expect(values.reader.rows).toEqual([])
  expect(JSON.stringify(values)).not.toContain(person.email)
})

it('preserves two generic links alongside inherited website and professional profile', () => {
  const shared = {
    ...person,
    socials: { ...person.socials, professionalProfile: 'https://example.org/staff' },
  }
  const links = ['https://one.example', 'https://two.example']
  const resolved = resolveAppearance(shared, appearance.parse({ ...credit, links }))
  expect(resolved?.socials.map(row => row.url)).toEqual([
    shared.socials.website,
    shared.socials.professionalProfile,
    shared.socials.instagram,
    ...links,
  ])
  for (const url of [
    'javascript:alert(1)',
    'https://a:b@example.org',
    'data:text/html,x',
  ])
    expect(appearance.safeParse({ ...credit, links: [url] }).success).toBe(false)
})
it('identifies known hosts without treating arbitrary profile paths as a network', () => {
  for (const [url, key] of Object.entries({
    'https://bsky.app/profile/a.b': 'bluesky',
    'https://mastodon.social/@abc': 'mastodon',
    'https://instagram.com.evil.example/test': 'website',
    'https://unknown.org/@a': 'website',
    'https://www.linkedin.com/in/a': 'linkedin',
    'https://facebook.com/a': 'facebook',
  }))
    expect(network(url)).toBe(key)
})
it('submits a People-only draft without replacing feature properties', () => {
  const role = { edition: 'edition', role: 'author', version: 1, members: [] }
  const data = { peopleDraft: JSON.stringify([role]) }
  const tabs = changedModelTabs('feature', { data: {} }, { data })
  expect(tabs).toEqual(['people'])
  const packet = new FormData()
  packet.set('data.peopleDraft', data.peopleDraft)
  packet.set('data.properties[0].value', 'retain')
  gateModelFormData('feature', packet, tabs)
  expect(packet.has('data.properties[0].value')).toBe(false)
  expect(peoplePacket.parse(packet.get('data.peopleDraft'))).toEqual([role])
  expect(peoplePacket.safeParse(JSON.stringify([role, role])).success).toBe(false)
})

it('keeps receipt and verification decisions private and independent across languages and fields', () => {
  const draft = appearance.parse({
    ...credit,
    review: {
      en: { descriptionGen: true, nameGen: true },
      'zh-hant': { descriptionGen: true },
    },
    bio: { en: 'New bio', 'zh-hant': '傳記' },
    localized: ['bio'],
  })
  expect(resolveAppearance(person, draft)).not.toHaveProperty('review')
  editTranslation(person, draft, 'bio', 'en')
  expect(draft.review).toEqual({
    en: { nameGen: true },
    'zh-hant': { descriptionGen: true },
  })
  expect(resolveAppearance(person, draft)?.bio).toEqual({
    en: 'Bio',
    'zh-hant': '傳記',
  })
  editTranslation(person, draft, 'bio', 'zh-hant', '')
  expect(draft.review).toEqual({ en: { nameGen: true } })
  editTranslation(person, draft, 'name', 'en')
  expect(draft.review).toBeUndefined()
  expect(draft.bio).toEqual({ 'zh-hant': '' })
  expect(
    appearance.safeParse({ ...credit, upload: 'data:image/svg+xml;base64,AAAA' })
      .success,
  ).toBe(false)
})

it('formats Hong Kong titles without inventing a profession or duplicating a legacy prefix', () => {
  const name = { en: 'Chan', 'zh-hant': '陳', 'zh-hans': '陈' }
  const prof = findHonorifics('professor').find(v => v.en === 'Prof')!
  expect(prof.label).toBe('Prof')
  expect(selectedHonorific({ en: 'Dr' })).toBe('legacy')
  expect(new Set(honorifics.map(v => v.id)).size).toBe(honorifics.length)
  for (const item of honorifics) {
    const title = {
      en: item.en,
      'zh-hant': item['zh-hant'],
      'zh-hans': item['zh-hans'],
    }
    expect(selectedHonorific(title)).toBe(item.id)
    expect(creditName({ name, title }, 'en')).toBe(item.en + ' Chan')
    for (const tag of ['zh-hant', 'zh-hans'] as const)
      expect(creditName({ name, title }, tag)).toBe(name[tag] + title[tag])
  }
  expect(findHonorifics('醫生')[0]['zh-hans']).toBe('医生')
  expect(findHonorifics('academic Dr')[0]['zh-hant']).toBe('博士')
  expect(creditName({ name: { en: 'Dr. Chan' }, title: { en: 'Dr' } }, 'en')).toBe(
    'Dr. Chan',
  )
  expect(
    creditName(
      { name: { 'zh-hant': '陳教授' }, title: { 'zh-hant': '教授' } },
      'zh-Hant',
    ),
  ).toBe('陳教授')
  expect(creditName({ name, title: { en: 'JP' } }, 'en')).toBe('Chan, JP')
  expect(creditName({ name, title: { en: 'Prof {name}, JP' } }, 'en')).toBe(
    'Prof Chan, JP',
  )
})

it('distinguishes sparse hides, legacy replacement and metadata-only appearance rows', () => {
  expect(
    hasAppearanceOverrides(
      {
        ...credit,
        published: false,
        localized: ['bio'],
        review: { en: { descriptionGen: true } },
      },
      person,
      ['en'],
    ),
  ).toBe(false)
  for (const patch of [
    { portrait: null },
    { name: null },
    { title: { en: '' } },
    { bio: { 'zh-hant': '' } },
    { socials: { website: null } },
    { links: ['https://example.org'] },
  ])
    expect(
      hasAppearanceOverrides(appearance.parse({ ...credit, ...patch }), person, [
        'en',
        'zh-hant',
      ]),
    ).toBe(true)
  expect(
    overriddenLocales(
      person,
      { ...credit, name: { en: 'A' }, localized: ['name'] },
      'name',
    ),
  ).toEqual(['en'])
  expect(overriddenLocales(person, { ...credit, name: { en: 'A' } }, 'name')).toEqual([
    'en',
    'zh-hant',
  ])
})

it('shows only visible changes and folds title and name into one localized credit', () => {
  const patch = appearance.parse({
    ...credit,
    localized: ['name', 'bio', 'title'],
    title: { 'zh-hant': '教授' },
    name: { 'zh-hant': '陳' },
    bio: { 'zh-hant': '傳記', 'zh-hans': '' },
  })
  expect(hasAppearanceOverrides(patch, person, ['en'])).toBe(false)
  expect(hasAppearanceOverrides(patch, person, ['en', 'zh-hant'])).toBe(true)
  expect(appearanceRows(person, patch, ['en']).map(r => r.value)).toEqual(['Bio'])
  const rows = appearanceRows(person, patch, ['en', 'zh-hant'])
  expect(rows.map(r => r.value)).toEqual(['陳教授', 'Bio', '傳記'])
  expect(rows[0].original).toBe('甲')
  expect(appearanceRows(person, patch, ['en', 'zh-hans']).at(-1)).toMatchObject({
    value: '',
    changed: true,
  })
})

it('keeps shared drafts independent and hides individual inherited links only on the appearance', () => {
  const url = 'https://example.org/portfolio'
  const source = { ...person, links: [url], review: { en: { descriptionGen: false } } }
  const draft = profileFields(source)
  const parsed = sharedProfile(draft, source.email, source.images)
  expect(parsed.success && parsed.data).toEqual(source)
  draft.name!.en = 'New'
  expect(source.name.en).toBe('A')
  const patch = appearance.parse({ socials: {}, published: true, hiddenLinks: [url] })
  const resolved = resolveAppearance(source, patch)
  expect(resolved?.socials.some(link => link.url === url)).toBe(false)
  expect(resolved).not.toHaveProperty('email')
  expect(resolved).not.toHaveProperty('review')
  delete patch.hiddenLinks
  expect(resolveAppearance(source, patch)?.socials.some(link => link.url === url)).toBe(
    true,
  )
})

it('stacks profile biographies in the current language first, without duplicate aliases', () => {
  const bio = { en: 'Bio', 'zh-hant': '傳記', 'zh-hans': '传记' }
  const locales = profileLocales('zhHant', [...Object.keys(bio), 'zh-Hant'])
  const rows = appearanceRows({ ...person, bio }, credit, locales)
  expect(rows.filter(row => row.field === 'bio').map(row => row.value)).toEqual([
    '傳記',
    'Bio',
    '传记',
  ])
})

it('keeps a translated name visible when the primary profile language is hidden', () => {
  const rows = appearanceRows(person, credit, ['zh-hant'], 'en')
  expect(rows).toMatchObject([{ field: 'name', locale: 'zh-hant', secondary: true }])
})
