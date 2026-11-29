import { expect, it } from 'vitest'
import { pinAddress } from '../../apps/recorder/src/lib/pinAddress'
import type { RecorderPlace } from '../lib/fieldResearch/recorder'

const place: RecorderPlace = {
  id: 'building',
  kind: 'building',
  name: '',
  point: null,
  exteriorUrl: null,
  maps: [],
  address: '36-38 Tak Ku Ling Road',
  streetName: 'Tak Ku Ling Road',
  addressSortKey: '',
  localizedAddresses: {
    'zh-hant': { address: '打鼓嶺道36-38號', streetName: '打鼓嶺道' },
    'zh-hans': { address: '打鼓岭道36-38号', streetName: '打鼓岭道' },
  },
}

it('renders existing numbered flats and floors in the selected language', () => {
  const saved = 'No. 38, 6/F, 36–38 Tak Ku Ling Road'
  expect(pinAddress(saved, place, 'en')).toBe('38, 6/F, 36–38 Tak Ku Ling Road')
  expect(pinAddress(saved, place, 'zh-Hant')).toBe('打鼓嶺道36-38號 · 6樓 · 38')
  expect(pinAddress(saved, place, 'zh-Hans')).toBe('打鼓岭道36-38号 · 6层 · 38')
})

it('keeps the recorded frontage when the current building covers a different range', () => {
  expect(
    pinAddress('38 Tak Ku Ling Road, Roof, 34–38 Tak Ku Ling Road', place, 'zh-Hant'),
  ).toBe('打鼓嶺道34–38號 · 天台 · 38')
})

it('extracts the street from a provider address while retaining flat and floor', () => {
  expect(
    pinAddress(
      'Flat B, 1/F, SOUTH MANSION, 30 NGA TSIN WAI ROAD, KOWLOON CITY DISTRICT, KLN',
      undefined,
      'en',
    ),
  ).toBe('Flat B, 1/F, 30 Nga Tsin Wai Road')
})
