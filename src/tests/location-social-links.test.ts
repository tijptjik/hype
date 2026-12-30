import { expect, it } from 'vitest'
import { socialHost, updateSocialLink } from '#lib/locations/socialLinks.js'
import { SocialsSchema } from '#lib/locations/sharedCorrection.js'

it('preserves legacy keys and assigns unique hostname keys for same-site accounts', () => {
  const rows: [string, string][] = [
    ['instagram', 'https://instagram.com/my-account'],
    ['facebook.com', 'https://facebook.com/one'],
    ['', ''],
  ]
  const updated = updateSocialLink(rows, 2, 'https://www.facebook.com/two')
  expect(SocialsSchema.parse(updated)).toEqual({
    instagram: rows[0][1],
    'facebook.com': rows[1][1],
    'facebook.com:2': 'https://www.facebook.com/two',
  })
  expect(
    updateSocialLink(Object.entries(updated), 0, 'https://instagram.com/new').instagram,
  ).toBe('https://instagram.com/new')
})
it('never provides private literals, credentials or non-HTTP schemes to icon lookup', () => {
  for (const value of [
    'http://localhost',
    'http://192.168.1.2',
    'http://[::1]',
    'file:///etc',
    'https://user:secret@example.org',
    'https://internal.local',
    'javascript:alert(1)',
  ])
    expect(socialHost(value)).toBe('')
  expect(socialHost('https://www.example.org:8080/path?secret')).toBe('example.org')
})
