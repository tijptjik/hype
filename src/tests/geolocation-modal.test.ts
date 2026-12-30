// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from '@testing-library/svelte/pure'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import GeoLocationModal from '#lib/bits/patterns/cards/featureCard/modals/GeoLocationModal.svelte'

const mocks = vi.hoisted(() => ({
  lookup: vi.fn(),
  choices: vi.fn(),
  draft: {
    mode: 'location',
    current: { feature: { geometry: { type: 'Point', coordinates: [114.1, 22.3] } } },
    updateField: vi.fn(),
    updateI18n: vi.fn(),
    setMode: vi.fn(),
  },
  cancel: vi.fn(),
}))
vi.mock('#lib/api/external/geocoding.js', () => ({
  geocodeAddress: mocks.lookup,
  geocodeFootprintChoices: mocks.choices,
}))
vi.mock('#lib/context/resourceView.svelte.js', () => ({
  getSurfaceCtx: () => ({ draft: mocks.draft }),
}))
vi.mock('#lib/context/omni.svelte.js', () => ({
  getOmniCtx: () => ({ cancelNewFeature: mocks.cancel }),
}))
vi.mock('#lib/context/responsive.svelte.js', () => ({
  getResponsiveCtx: () => ({ visibleWindowWidth: 800 }),
}))
vi.mock('#lib/context/surfaceLayout.svelte.js', () => ({
  getSurfaceLayoutCtx: () => ({ getAppMainOffsetX: () => 0 }),
  SurfaceLayout: class {},
}))
vi.mock('#lib/bits/index.js', async () => ({
  Icon: (await import('./mocks/svelte-component.svelte')).default,
}))
vi.mock('#lib/i18n.js', () => ({
  getLocaleKey: () => 'en',
  toFormLocaleRecord: (value: unknown) => value,
  m: new Proxy({}, { get: (_, key) => () => String(key) }),
}))
beforeEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
  mocks.draft.mode = 'location'
  mocks.draft.current = {
    feature: { geometry: { type: 'Point', coordinates: [114.1, 22.3] } },
  }
  mocks.draft.updateField.mockImplementation((key, value) => {
    mocks.draft.current = {
      ...mocks.draft.current,
      feature: { ...mocks.draft.current.feature, [key]: value },
    }
  })
})
afterEach(cleanup)

const result = {
  addressMeta: { addressMatch: 'nearest' },
  i18n: {
    en: { displayAddress: '3 Kennedy Rd', displayAddressGen: true },
    zhHant: { displayAddress: '堅尼地道3號', displayAddressGen: true },
    zhHans: { displayAddress: '坚尼地道3号', displayAddressGen: true },
  },
}

it('uses the selected pin and accepts localized street labels without replacing the pin', async () => {
  mocks.lookup.mockResolvedValue(result)
  const view = render(GeoLocationModal, { getMapCenter: () => [114.16, 22.28] })
  await fireEvent.click(view.getByText('new_feature__select_location'))
  await waitFor(() => expect(view.getByDisplayValue('3 Kennedy Rd')).toBeTruthy())
  expect(mocks.lookup).toHaveBeenCalledWith(
    { lng: 114.16, lat: 22.28 },
    { signal: expect.any(AbortSignal) },
  )
  expect(mocks.draft.updateField).toHaveBeenCalledTimes(1)
  await fireEvent.click(view.getByText('close_shy_jurgen_cook'))
  expect(mocks.draft.updateI18n).toHaveBeenCalledWith(
    'displayAddress',
    '堅尼地道3號',
    'zhHant',
  )
  expect(mocks.draft.setMode).toHaveBeenCalledWith('parents')
})

it('returns to the card when the draft already has a layer', async () => {
  Object.assign(mocks.draft.current, { layerId: 'selected' })
  mocks.lookup.mockResolvedValue(result)
  const view = render(GeoLocationModal, { getMapCenter: () => [114.16, 22.28] })
  await fireEvent.click(view.getByText('new_feature__select_location'))
  await waitFor(() => expect(view.getByDisplayValue('3 Kennedy Rd')).toBeTruthy())
  await fireEvent.click(view.getByText('close_shy_jurgen_cook'))
  expect(mocks.draft.setMode).toHaveBeenCalledWith('card')
})

it('clears an earlier address on failed reacquisition and permits manual entry', async () => {
  mocks.lookup.mockResolvedValueOnce(result).mockRejectedValueOnce(new Error('503'))
  const view = render(GeoLocationModal, { getMapCenter: () => [114.16, 22.28] })
  await fireEvent.click(view.getByText('new_feature__select_location'))
  await waitFor(() => expect(view.getByDisplayValue('3 Kennedy Rd')).toBeTruthy())
  await fireEvent.click(view.getByText('new_feature__reacquire_location'))
  await waitFor(() =>
    expect(view.getByText('new_feature__address_lookup_failed')).toBeTruthy(),
  )
  expect(view.queryByDisplayValue('3 Kennedy Rd')).toBeNull()
  expect((view.getByText('close_shy_jurgen_cook') as HTMLButtonElement).disabled).toBe(
    true,
  )
  await fireEvent.input(view.getByRole('textbox'), {
    target: { value: '5 Kennedy Rd' },
  })
  await fireEvent.click(view.getByText('close_shy_jurgen_cook'))
  expect(mocks.draft.updateI18n).toHaveBeenCalledWith('displayAddressGen', false, 'en')
})

it('does not apply a pending response after closing the pinpointer', async () => {
  let resolve!: (value: typeof result) => void
  mocks.lookup.mockReturnValue(
    new Promise(done => {
      resolve = done
    }),
  )
  const view = render(GeoLocationModal, { getMapCenter: () => [114.16, 22.28] })
  await fireEvent.click(view.getByText('new_feature__select_location'))
  await fireEvent.keyDown(window, { key: 'Escape' })
  expect(mocks.cancel).toHaveBeenCalledTimes(1)
  resolve(result)
  await waitFor(() => expect(view.queryByDisplayValue('3 Kennedy Rd')).toBeNull())
  expect(mocks.draft.updateI18n).not.toHaveBeenCalled()
})

it('accepts the containing building address without a nearest-address call and persists identity', async () => {
  const getBuildingAt = vi.fn().mockResolvedValue({
    id: 'osm:42',
    source: 'hongkong-latest',
    properties: { addr_housenumber: '22-24', addr_street: 'Possession Street' },
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [114.159, 22.279],
          [114.161, 22.279],
          [114.161, 22.281],
          [114.159, 22.281],
          [114.159, 22.279],
        ],
      ],
    },
  })
  const view = render(GeoLocationModal, {
    getMapCenter: () => [114.16, 22.28],
    getBuildingAt,
  })
  await fireEvent.click(view.getByText('new_feature__select_location'))
  await waitFor(() =>
    expect(view.getByDisplayValue('22-24 Possession Street')).toBeTruthy(),
  )
  expect(mocks.lookup).not.toHaveBeenCalled()
  await fireEvent.click(view.getByText('close_shy_jurgen_cook'))
  expect(mocks.draft.updateField).toHaveBeenCalledWith(
    'addressMeta',
    expect.objectContaining({
      buildingSourceId: 'osm:42',
      addressMatch: 'building_address',
    }),
  )
})

it('reacquires instead of accepting when the map centre has moved to another building', async () => {
  let centre: [number, number] = [114.16, 22.28]
  mocks.lookup.mockResolvedValue(result)
  const view = render(GeoLocationModal, { getMapCenter: () => centre })
  await fireEvent.click(view.getByText('new_feature__select_location'))
  await waitFor(() => expect(view.getByDisplayValue('3 Kennedy Rd')).toBeTruthy())
  centre = [114.17, 22.29]
  await fireEvent.click(view.getByText('close_shy_jurgen_cook'))
  await waitFor(() =>
    expect(mocks.lookup).toHaveBeenLastCalledWith(
      { lng: 114.17, lat: 22.29 },
      { signal: expect.any(AbortSignal) },
    ),
  )
  expect(mocks.draft.setMode).not.toHaveBeenCalled()
})

it('retains saved building evidence when reopening and accepting the same pin', async () => {
  const identity = { buildingSourceId: 'osm:42', addressMatch: 'building_address' }
  const properties = { streetAddress: '22-24 Possession Street' }
  Object.assign(mocks.draft.current.feature, {
    addressMeta: identity,
    i18n: {
      en: {
        displayAddress: '22-24 Possession Street',
        displayAddressGen: true,
        addressProperties: properties,
      },
    },
  })
  const view = render(GeoLocationModal, { getMapCenter: () => [114.1, 22.3] })
  await waitFor(() =>
    expect(view.getByDisplayValue('22-24 Possession Street')).toBeTruthy(),
  )
  await fireEvent.click(view.getByText('close_shy_jurgen_cook'))
  expect(mocks.lookup).not.toHaveBeenCalled()
  expect(mocks.draft.updateField).toHaveBeenCalledWith(
    'addressMeta',
    expect.objectContaining(identity),
  )
  expect(mocks.draft.updateI18n).toHaveBeenCalledWith(
    'addressProperties',
    properties,
    'en',
  )
})

it('requires explicit choice for ambiguous footprint matches and keeps the pin', async () => {
  mocks.choices.mockResolvedValue({
    needsSelection: true,
    rows: [structuredClone(result)],
  })
  const view = render(GeoLocationModal, {
    getMapCenter: () => [114.16, 22.28],
    getBuildingAt: async () => ({
      id: 'building',
      source: 'hongkong-latest',
      properties: {},
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [114, 22],
            [115, 22],
            [115, 23],
            [114, 23],
            [114, 22],
          ],
        ],
      },
    }),
  })
  await fireEvent.click(view.getByText('new_feature__select_location'))
  const choice = await view.findByText('3 Kennedy Rd')
  expect(view.queryByText('new_feature__address_not_found')).toBeNull()
  expect(view.getByRole('textbox').getAttribute('value') || '').toBe('')
  await fireEvent.click(choice)
  await fireEvent.click(view.getByText('close_shy_jurgen_cook'))
  expect(mocks.draft.updateField).toHaveBeenCalledWith(
    'addressMeta',
    expect.objectContaining({ buildingSourceId: 'building' }),
  )
  expect(mocks.draft.current.feature.geometry.coordinates).toEqual([114.16, 22.28])
})

it('lets a retry supersede a stalled lookup without a late overwrite', async () => {
  let finish!: (value: typeof result) => void
  mocks.lookup
    .mockReturnValueOnce(
      new Promise(resolve => {
        finish = resolve
      }),
    )
    .mockResolvedValueOnce(result)
  const view = render(GeoLocationModal, { getMapCenter: () => [114.16, 22.28] })
  await fireEvent.click(view.getByText('new_feature__select_location'))
  await fireEvent.click(view.getByText('new_feature__reacquire_location'))
  expect(mocks.lookup.mock.calls[0][1].signal.aborted).toBe(true)
  await view.findByDisplayValue('3 Kennedy Rd')
  finish({
    ...result,
    i18n: { ...result.i18n, en: { ...result.i18n.en, displayAddress: 'Wrong' } },
  })
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(view.queryByDisplayValue('Wrong')).toBeNull()
})

it('does not reuse a previous pin when the camera is unavailable', async () => {
  const view = render(GeoLocationModal, { getMapCenter: () => null })
  await fireEvent.click(view.getByText('new_feature__select_location'))
  expect(mocks.lookup).not.toHaveBeenCalled()
  expect(mocks.draft.updateField).not.toHaveBeenCalled()
  expect((view.getByText('close_shy_jurgen_cook') as HTMLButtonElement).disabled).toBe(
    true,
  )
})

it('recovers from an unresolved tile wait without a nearest address fallback', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  try {
    const view = render(GeoLocationModal, {
      getMapCenter: () => [114.16, 22.28],
      getBuildingAt: () => new Promise<null>(() => {}),
    })
    view.getByText('new_feature__select_location').click()
    await vi.advanceTimersByTimeAsync(10001)
    vi.useRealTimers()
    expect(view.getByText('new_feature__address_lookup_failed')).toBeTruthy()
    expect((view.getByRole('textbox') as HTMLInputElement).disabled).toBe(false)
    expect(mocks.lookup).not.toHaveBeenCalled()
    await fireEvent.input(view.getByRole('textbox'), {
      target: { value: 'Manual address' },
    })
    await fireEvent.click(view.getByText('close_shy_jurgen_cook'))
    expect(mocks.draft.setMode).toHaveBeenCalledWith('parents')
  } finally {
    vi.useRealTimers()
  }
})

it('distinguishes a genuine no-match from multiple address choices', async () => {
  mocks.lookup.mockResolvedValueOnce(null)
  const view = render(GeoLocationModal, { getMapCenter: () => [114.16, 22.28] })
  await fireEvent.click(view.getByText('new_feature__select_location'))
  await view.findByText('new_feature__address_not_found')
  expect(view.queryByText('feature_address_choose_result')).toBeNull()
  expect((view.getByRole('textbox') as HTMLInputElement).disabled).toBe(false)
})
