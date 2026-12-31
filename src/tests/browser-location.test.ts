import { expect, it, vi } from 'vitest'
import { browserLocation } from '#lib/routing/browserLocation.js'

it('uses a network fix when precise location times out', async () => {
  const getCurrentPosition = vi.fn((success, failure, options) => {
    if (options.enableHighAccuracy) failure({ code: 3 })
    else success({ coords: { latitude: 22.311, longitude: 114.16 } })
  })
  await expect(browserLocation({ getCurrentPosition })).resolves.toEqual({
    lat: 22.311,
    lon: 114.16,
  })
  expect(getCurrentPosition).toHaveBeenCalledTimes(2)
})

it.each([
  [1, /denied/, 1],
  [2, /location services/, 2],
  [3, /timed out/, 2],
] as const)(
  'stops after browser error %i and permits retry',
  async (code, message, count) => {
    const getCurrentPosition = vi.fn((_, fail) => fail({ code }))
    await expect(browserLocation({ getCurrentPosition })).rejects.toThrow(message)
    expect(getCurrentPosition).toHaveBeenCalledTimes(count)
    getCurrentPosition.mockImplementationOnce(success =>
      success({ coords: { latitude: 22.3, longitude: 114.2 } }),
    )
    await expect(browserLocation({ getCurrentPosition })).resolves.toEqual({
      lat: 22.3,
      lon: 114.2,
    })
  },
)
it('does not fabricate a location without browser support', async () => {
  await expect(browserLocation()).rejects.toThrow(/HTTPS/)
})
