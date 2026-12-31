// @vitest-environment jsdom
// TEST
import { cleanup, render } from '@testing-library/svelte/pure'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
// CARD IDENTITY
import {
  usesStandaloneCardIdentity,
  legacyCardTitle,
} from '#lib/features/cardIdentity.js'
import { resolveContentField } from '#lib/i18n/automatic.js'
// COMPONENTS
import Portal from '#lib/bits/patterns/cards/featureCard/components/content/FeatureCardContentPortal.svelte'
// TYPES
import type { ResourceViewCtx } from '#lib/context/resourceView.svelte.js'
import type { Feature } from '#lib/db/zod/schema/feature.types.js'
vi.mock('#lib/context/resourceView.svelte.js', () => ({
  getSurfaceCtx: () => ({
    getHierarchySync: () => ({}),
    getUserPreferences: () => ({ fallbackLocales: ['en', 'zh-hant'] }),
  }),
}))
vi.mock('svelte/transition', () => ({ fly: () => ({ duration: 0 }) }))
beforeEach(() => {
  vi.useRealTimers()
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { ready: Promise.resolve() },
  })
})
afterEach(cleanup)
const feature = {
  id: 'feature',
  i18n: { en: { title: 'Independent title', displayAddress: '' } },
  locationKind: 'establishment',
  locationNames: { en: 'Martin Express' },
} as unknown as Feature

it('shows a separate venue label without changing the Feature title or address', () => {
  const view = render(Portal, { feature })
  expect(view.container.querySelector('[data-feature-venue]')?.textContent).toContain(
    'Martin Express',
  )
  expect(feature.i18n?.en?.title).toBe('Independent title')
  expect(feature.i18n?.en?.displayAddress).toBe('')
})

it('uses published fallback names and removes the label when the association disappears', async () => {
  const view = render(Portal, {
    feature: { ...feature, locationNames: { 'zh-hant': '場所名稱' } },
  })
  expect(view.getByText('場所名稱')).toBeTruthy()
  await view.rerender({ feature: { ...feature, locationNames: null } })
  expect(view.container.querySelector('[data-feature-venue]')).toBeNull()
})

it('omits the venue badge when it repeats the visible localized title', () => {
  const view = render(Portal, {
    feature: { ...feature, locationNames: { en: '  Independent Title  ' } },
  })
  expect(view.container.querySelector('[data-feature-venue]')).toBeNull()
})

const context = (code = 'flexible') =>
  ({
    getHierarchySync: () => ({ project: { cardStyleCode: code } }),
  }) as unknown as ResourceViewCtx

it.each([undefined, null, 'unknown'])(
  'uses an existing English title without a separate venue for kind %s',
  locationKind => {
    const card = {
      ...feature,
      locationKind,
      locationNames: locationKind ? { en: 'Kowloon Used Bookstore' } : null,
      i18n: {
        en: {
          title: 'Kowloon Used Bookstore',
          titleGen: true,
          displayAddress: 'Prosper Commercial Bldg, 9 Yin Chong St',
          displayAddressGen: true,
        },
        zhHant: { title: '九龍舊書店', titleGen: false },
      },
    } as unknown as Feature
    expect(usesStandaloneCardIdentity(card, context())).toBe(true)
    expect(legacyCardTitle(card, 'en')).toBe('Kowloon Used Bookstore')
    expect(legacyCardTitle(card, 'zh-Hant')).toBeNull()
    expect(legacyCardTitle(card, 'fr')).toBeNull()
    expect(resolveContentField(card.i18n ?? {}, 'title', 'en').value).toBe('九龍舊書店')
    const view = render(Portal, { feature: card })
    expect(view.container.querySelector('[data-feature-venue]')).toBeNull()
    expect(view.container.textContent).toContain('Prosper Commercial Bldg')
    expect(view.container.textContent).toContain('9 Yin Chong St')
  },
)

it('keeps authored titles, alternate layouts and real associations on normal resolution', () => {
  expect(legacyCardTitle(feature, 'en')).toBeNull()
  expect(usesStandaloneCardIdentity(feature, context())).toBe(false)
  const placeholder = { ...feature, locationKind: 'unknown' }
  expect(usesStandaloneCardIdentity(placeholder, context('full'))).toBe(false)
  expect(usesStandaloneCardIdentity(placeholder, context('no-description'))).toBe(false)
  expect(
    legacyCardTitle(
      {
        ...placeholder,
        i18n: { en: { title: 'Automatic', titleGen: true, isAutomaticOnly: true } },
      } as unknown as Feature,
      'en',
    ),
  ).toBeNull()
})
