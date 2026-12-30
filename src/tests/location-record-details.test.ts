// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/svelte/pure'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import Brands from '#lib/bits/patterns/forms/featureLocation/LocationBrands.svelte'
import Details from '#lib/bits/patterns/forms/localLocationAddress/LocationRecordDetails.svelte'
import type { LocationResource } from '#lib/locations/resource.js'
beforeEach(() => vi.useRealTimers())
afterEach(cleanup)

it('separates owner names, readable dates and explicitly labeled revision identifiers', async () => {
  const place: LocationResource = {
    id: 'location-id',
    ssId: null,
    kind: 'unknown',
    sourceReference: null,
    state: 'unresolved',
    sourceAvailability: 'current',
    ownerOrganisationId: 'org-id',
    ownerOrganisationNames: { en: 'Short org' },
    editingOrganisationId: 'org-id',
    editingOrganisationNames: { en: 'Short org' },
    revisionId: 'baseline-token',
    organisationRevision: 'correction-token',
    facts: null,
    metadata: {
      createdAt: '2026-10-21T08:14:39.668Z',
      revisionCreatedAt: '2026-10-21T08:14:39.668Z',
      origin: 'local',
      version: 1,
      apiVersion: null,
      releaseId: null,
      snapshotId: null,
    },
  }
  const view = render(Details, { place })
  expect(view.getByRole('link', { name: 'Short org' }).getAttribute('href')).toBe(
    '/admin/organisations/org-id',
  )
  expect(view.container.querySelector('time')?.textContent).toContain('21 Oct 2026')
  expect(view.container.querySelector('time')?.getAttribute('datetime')).toBe(
    place.metadata?.createdAt,
  )
  expect(view.getByText('Baseline version')).toBeTruthy()
  expect(view.getByText('Locally authored')).toBeTruthy()
  await fireEvent.click(view.getByText('Record identifiers'))
  expect(view.getByText('Location revision ID')).toBeTruthy()
  expect(
    view.getByText('Organisation correction revision ID').getAttribute('data-tooltip'),
  ).toContain('not an organisation ID')
  expect(view.queryByText('Revision · Organisation')).toBeNull()
})

it('links only explicitly associated brands and retains the editing organisation', () => {
  const view = render(Brands, {
    location: { brandId: 'not-for-all', organisationId: 'org & co' },
    brands: [
      { identifiers: {}, names: {} },
      { identifiers: { catalogueId: 'brand/a' }, names: { en: 'Linked' } },
      { identifiers: { wikidata: 'Q123' }, names: { en: 'Independent' } },
    ],
  })
  expect(view.getByRole('link', { name: 'Linked' }).getAttribute('href')).toBe(
    '/admin/catalogue?id=brand%2Fa&organisation=org%20%26%20co',
  )
  expect(view.getByText('Independent').closest('a')).toBeNull()
  expect(view.getAllByRole('link')).toHaveLength(1)
})
it('supports a single location-level brand link without a per-name ID', () => {
  const view = render(Brands, {
    location: { brandId: 'brand-1' },
    brands: [{ identifiers: {}, names: { en: 'Linked' } }],
  })
  expect(view.getByRole('link', { name: 'Linked' }).getAttribute('href')).toBe(
    '/admin/catalogue?id=brand-1',
  )
})
