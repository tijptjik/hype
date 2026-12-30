// @vitest-environment node
// TESTING
import { beforeEach, expect, it, vi } from 'vitest'
import { withRemoteMeta } from './remote-function-mock'
import type { z } from 'zod'

const fixture = vi.hoisted(() => {
  const batch = vi.fn()
  const context = {
    user: { id: 'alice', isAnonymous: false },
    userId: 'alice',
    userRoles: [],
    db: {},
    event: {
      locals: {
        platform: {
          env: {
            DB: {
              batch,
              prepare: (sql: string) => ({
                bind: (...args: unknown[]) => ({
                  args,
                  first: () => {
                    if (sql.includes('timeZone')) return 'Asia/Hong_Kong'
                    if (sql.includes('indexOwner'))
                      return args[0] === 'owned' && args[1] === 'alice'
                        ? { owner: 'alice' }
                        : null
                    return {
                      revisionId: 'v1',
                      content: JSON.stringify({
                        type: 'programme',
                        parentId: null,
                        status: 'published',
                      }),
                    }
                  },
                }),
              }),
            },
          },
        },
      },
    },
  }
  return { batch, context }
})
vi.mock('#lib/api/server/guarded.js', () => ({
  guardedQuery: () => withRemoteMeta(async () => null, 'query'),
  guardedCommand: (
    schema: z.ZodType,
    handler: (input: unknown, ctx: unknown) => unknown,
  ) =>
    withRemoteMeta(
      async (input: unknown) => handler(schema.parse(input), fixture.context),
      'command',
    ),
}))
vi.mock('#lib/db/services/project.js', () => ({
  probeProjectQuery: () => ({
    id: 'hypeIndex001',
    isPublished: true,
    isArchived: false,
  }),
}))
vi.mock('#lib/api/services/authz/index.js', () => ({
  authorizeProjectReadForProbe: () => ({ allowed: true }),
  authorizeProjectUpdateForSubmission: () => ({ allowed: false }),
}))
// API
import {
  submitListing,
  changeListingStatus,
  saveSpaceLimit,
  saveEventSchedule,
  saveEventArtwork,
} from '#lib/api/event.remote.js'

const input = {
  category: 'nightlife',
  title: 'Test',
  description: '',
  organiser: 'Alice',
  admission: 'Free',
  locationId: 'room',
  start: '2099-01-01T22:00',
  end: '2099-01-02T01:00',
  previousRevisionId: null,
} as const
beforeEach(() => {
  fixture.context.user.isAnonymous = false
  fixture.batch.mockClear()
})
it('publishes without any project grant and accepts an optional draft', async () => {
  await submitListing(input)
  await submitListing({ ...input, status: 'draft' })
  for (const [index, status] of ['published', 'draft'].entries()) {
    const [change, revision] = fixture.batch.mock.calls[index][0]
    expect(change.args[1]).toBe('alice')
    expect(revision.args[1]).toBe('hypeIndex001')
    expect(JSON.parse(revision.args[6])).toMatchObject({
      status,
      layerIds: ['hypeNight001'],
      permissions: {},
      featureIds: [],
    })
  }
})
it('rejects anonymous writes, injected scope and grants', async () => {
  fixture.context.user.isAnonymous = true
  await expect(submitListing(input)).rejects.toMatchObject({ status: 403 })
  fixture.context.user.isAnonymous = false
  const injected = {
    ...input,
    projectId: 'alternate',
    permissions: { alice: 'publisher' },
  }
  await expect(submitListing(injected)).rejects.toThrow()
  expect(fixture.batch).not.toHaveBeenCalled()
})
it('checks the creator for edits, publication, cancellation and slot creation', async () => {
  await expect(
    submitListing({ ...input, id: 'foreign', previousRevisionId: 'v1' }),
  ).rejects.toMatchObject({ status: 403 })
  await expect(submitListing({ ...input, parentId: 'foreign' })).rejects.toMatchObject({
    status: 403,
  })
  for (const status of ['published', 'cancelled'] as const)
    await expect(
      changeListingStatus({ id: 'foreign', previousRevisionId: 'v1', status }),
    ).rejects.toMatchObject({ status: 403 })
  expect(fixture.batch).not.toHaveBeenCalled()
  await submitListing({ ...input, parentId: 'owned', locationId: undefined })
  expect(JSON.parse(fixture.batch.mock.calls[0][0][1].args[6])).toMatchObject({
    parentId: 'owned',
    type: 'event',
    locationIds: [],
    layerIds: [],
  })
})
it('self-publication grants no coordinator or space management rights', async () => {
  await expect(
    saveSpaceLimit({ projectId: 'p', kind: 'feature', id: 'room', capacity: 5 }),
  ).rejects.toMatchObject({ status: 403 })
  await expect(
    saveEventSchedule({
      projectId: 'p',
      id: 'schedule',
      previousRevisionId: null,
      reason: 'test',
      content: {
        purpose: 'pickupWindow',
        featureIds: ['f'],
        active: true,
        publish: true,
        rules: [],
        translations: { en: { title: 'Pickup' } },
      },
    }),
  ).rejects.toMatchObject({ status: 403 })
})

it('rejects artwork changes without project management permission', async () => {
  await expect(
    saveEventArtwork({
      projectId: 'p',
      id: 'example',
      previousRevisionId: 'v1',
      artworkRevisionId: 'foreign',
    }),
  ).rejects.toMatchObject({ status: 403 })
  expect(fixture.batch).not.toHaveBeenCalled()
})
