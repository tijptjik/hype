// TESTS
import { expect, it } from 'vitest'
// CONTEXT
import { AccountState } from '#lib/context/account.svelte.js'
import { AppCtx } from '#lib/context/app.svelte.js'
// TYPES
import type { Layer } from '#lib/db/zod/schema/layer.types.js'
import type { Project } from '#lib/db/zod/schema/project.types.js'
import type { DivisionCtx } from '#lib/context/division.svelte.js'
import type { ResponsiveCtx } from '#lib/context/responsive.svelte.js'

it('requires an authorized selected edition and its own building setting even alongside other projects', () => {
  const app = new AppCtx({} as DivisionCtx, new AccountState(null), {} as ResponsiveCtx)
  const scope = app.view.scope
  scope.selectionLayers = [
    { id: 'a', projectId: 'books' },
    { id: 'b', projectId: 'books' },
    { id: 'c', projectId: 'other' },
  ] as Layer[]
  scope.prisms.layer = ['a', 'b']
  expect(app.showWyndhamReview).toBe(false)
  const set = (enabled: boolean) =>
    app.view.cache.project.set('books', {
      id: 'books',
      code: 'eln',
      flags: { showBuildingInteriorMaps: enabled },
    } as Project)
  set(true)
  expect(app.showWyndhamReview).toBe(true)
  expect(app.indoorProjectIds).toEqual(['books'])
  scope.prisms.layer = ['b']
  expect(app.showWyndhamReview).toBe(true)
  scope.prisms.layer = ['b', 'c']
  set(false)
  expect(app.showWyndhamReview).toBe(false)
  expect(app.showBuildingInteriorMaps).toBe(true)
  set(true)
  scope.prisms.layer = ['c']
  expect(app.showWyndhamReview).toBe(false)
  scope.prisms.layer = ['unavailable']
  scope.prisms.project = ['books']
  expect(app.showWyndhamReview).toBe(false)
})
