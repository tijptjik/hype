// TESTS
import { expect, it, vi } from 'vitest'
// SHARING
import { mapSelectionLink, shareMapSelection } from '#lib/sharing/mapSelection.js'
import { getMapPrisms } from '#lib/navigation/adminMapLink.js'

const selection = { organisation: ['org'], project: ['p2', 'p1'], layer: ['b', 'a'] }
const origin = 'https://hkghostsigns.hype.hk'
it('restores the active hierarchy in order without carrying feature or account state', () => {
  const link = new URL(
    mapSelectionLink(origin + '/features/123?panel=profile#account', selection) ?? '',
  )
  expect(link.origin).toBe(origin)
  expect(link.pathname).toBe('/')
  expect(link.searchParams.has('mapPrisms')).toBe(false)
  expect(link.hash).toBe('')
  expect(link.searchParams.has('panel')).toBe(false)
  expect(getMapPrisms(link.searchParams)).toEqual(selection)
  expect(mapSelectionLink(origin, { ...selection, layer: [] })).toBeNull()
})

it('offers manual copying when sharing and clipboard permissions fail', async () => {
  const writeText = vi.fn().mockRejectedValue(new Error('denied'))
  const device = {
    share: vi.fn().mockRejectedValue(new Error('unavailable')),
    canShare: () => true,
    clipboard: { writeText } as unknown as Clipboard,
  }
  await expect(shareMapSelection(origin, true, device)).resolves.toBe('manual')
  expect(writeText).toHaveBeenCalledWith(origin)
})
it('uses clipboard directly on desktop even when native sharing is available', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  const device = {
    share: vi.fn(),
    canShare: () => true,
    clipboard: { writeText } as unknown as Clipboard,
  }
  await expect(shareMapSelection(origin, false, device)).resolves.toBe('copied')
  expect(device.share).not.toHaveBeenCalled()
  expect(writeText).toHaveBeenCalledWith(origin)
})

it.each([
  ['prismOrganisation', 'organisation'],
  ['prismProject', 'project'],
  ['prismLayer', 'layer'],
] as const)('recognizes %s alone without a transfer flag', (param, key) => {
  const params = new URLSearchParams({ [param]: 'one' })
  params.append(param, 'two')
  expect(getMapPrisms(params)?.[key]).toEqual(['one', 'two'])
  params.set('mapPrisms', '1')
  expect(getMapPrisms(params)?.[key]).toEqual(['one', 'two'])
})

it('ignores blank pins and unrelated map parameters but retains explicit empty transfers', () => {
  const params = new URLSearchParams(
    'project=other&layerId=ordinary&prismLayer=&prismProject=+',
  )
  expect(getMapPrisms(params)).toBeNull()
  params.set('mapPrisms', '1')
  expect(getMapPrisms(params)).toEqual({ organisation: [], project: [], layer: [] })
})
