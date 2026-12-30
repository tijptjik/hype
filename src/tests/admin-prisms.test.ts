// TESTS
import { describe, expect, it } from 'vitest'
// NAVIGATION
import {
  adminPrisms,
  adminPrismUrl,
  resolveAdminPrisms,
} from '#lib/navigation/adminPrisms.js'
import { getMapPrisms } from '#lib/navigation/adminMapLink.js'

describe('admin hierarchy address', () => {
  const url = new URL(
    'https://hype.test/admin/features?project=route&organisation=owner&q=a&q=b#images',
  )
  const selection = {
    organisation: ['org'],
    project: ['two', 'one'],
    layer: ['layer_1', '-layer'],
  }
  it('uses the map transfer protocol without interpreting route inputs', () => {
    expect(adminPrisms(url)).toBeNull()
    const next = adminPrismUrl(url, selection)
    expect(getMapPrisms(next.searchParams)).toEqual(selection)
    expect(adminPrismUrl(next, selection).href).toBe(next.href)
    expect(adminPrismUrl(next, { organisation: [], project: [], layer: [] }).href).toBe(
      url.href,
    )
  })
  it('deduplicates, rejects malformed identifiers and drops unavailable rows', async () => {
    const next = adminPrismUrl(url, selection)
    for (const id of ['one', '', '%', 'a/b', 'x'.repeat(101)])
      next.searchParams.append('prismProject', id)
    expect(adminPrisms(next)).toEqual(selection)
    expect(
      await resolveAdminPrisms(
        selection,
        async (type, id) => type !== 'project' || id === 'two',
      ),
    ).toEqual({ ...selection, project: ['two'] })
  })
  it('distinguishes an explicit reset and propagates temporary lookup failures', async () => {
    expect(adminPrisms(new URL('?mapPrisms=1', url))).toEqual({
      organisation: [],
      project: [],
      layer: [],
    })
    await expect(
      resolveAdminPrisms(selection, async () => {
        throw new Error('offline')
      }),
    ).rejects.toThrow('offline')
  })
})
