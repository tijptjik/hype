// @vitest-environment jsdom
import { cleanup, render, waitFor } from '@testing-library/svelte/pure'
import { SvelteMap } from 'svelte/reactivity'
import { afterEach, expect, it, vi } from 'vitest'
import type { ResourceViewCtx } from '#lib/context/resourceView.svelte.js'
import Fixture from './fixtures/components/FilterPanelModelFixture.svelte'
import type { useFilterPanelModel } from '#lib/adapters/panels/useFilterPanelModel.svelte.js'
import type { Property } from '#lib/db/zod/schema/property.types.js'

const projectProperties = vi.hoisted(() =>
  vi.fn(async (_params: { projectId: string }) => ({ data: [] as Property[] })),
)
vi.mock('#lib/api/property.remote.js', () => ({
  getProjectProperties: projectProperties,
}))
vi.mock('#lib/i18n.js', () => ({
  getI18n: (record: { key?: string; name?: string }, field: string) =>
    field === 'name' ? record.name : record.key,
  m: new Proxy({}, { get: (_, key) => () => String(key) }),
}))
afterEach(() => {
  cleanup()
  projectProperties.mockReset()
  projectProperties.mockResolvedValue({ data: [] })
})

it('orders each layer by its project assignments, including range fields', async () => {
  const { getGroupedClassifierProperties } = await import(
    '#lib/client/services/property.js'
  )
  const material = {
    id: 'material',
    key: 'material',
    type: 'classifier',
    rank: 0,
  } as Property
  const condition = {
    id: 'condition',
    key: 'condition',
    type: 'classifier',
    rank: 1,
  } as Property
  const hours = {
    id: 'hours',
    key: 'hours',
    type: 'specifier',
    dataType: 'timeRange',
    audience: 'public',
    rank: 2,
  } as Property
  const layers = ['one', 'two'].map(id => ({
    id,
    properties: [{ propertyId: hours.id, property: hours, isVisible: true }],
  }))
  projectProperties.mockImplementation(async ({ projectId }) => ({
    data:
      projectId === 'one' ? [hours, material, condition] : [condition, hours, material],
  }))
  const app = {
    scope: { getPrism: () => ['one', 'two'] },
    getLayerById: async (id: string) => layers.find(layer => layer.id === id),
    getHierarchySync: (layer: (typeof layers)[number]) => ({
      project: { id: layer.id },
      organisation: {},
    }),
    getClassifierPropertiesForLayer: async () => [condition, material],
    getUserPreferences: () => ({}),
    getContextualOrganisationName: () => '',
    getContextualProjectName: () => '',
    getContextualLayerName: () => '',
  } as unknown as ResourceViewCtx
  const groups = await getGroupedClassifierProperties(app)
  expect(groups.map(group => group.properties.map(property => property.id))).toEqual([
    ['hours', 'material', 'condition'],
    ['condition', 'hours', 'material'],
  ])
})

it('hydrates categories after definitions arrive and updates them without a layer toggle', async () => {
  vi.useRealTimers()
  const property = {
    id: 'material',
    key: 'material',
    type: 'classifier',
    rank: 0,
  } as Property
  const cache = new SvelteMap<string, Property>()
  const layer = {
    id: 'ghosts',
    properties: [{ propertyId: property.id, isVisible: true }],
  }
  const app = {
    cache: { property: cache },
    scope: { getPrism: () => ['ghosts'] },
    getLayerById: vi.fn(async () => layer),
    getHierarchySync: () => ({ project: {}, organisation: {} }),
    getContextualOrganisationName: vi.fn((_record, hideIfOnly = true) =>
      hideIfOnly ? null : 'Ghost Signs',
    ),
    getContextualProjectName: vi.fn((_record, hideIfOnly = true) =>
      hideIfOnly ? null : 'Sign Archive',
    ),
    getContextualLayerName: vi.fn((_record, hideIfOnly = true) =>
      hideIfOnly ? null : 'Current',
    ),
    getUserPreferences: () => ({}),
    getClassifierPropertiesForLayer: async () => [...cache.values()],
    filters: { values: { feature: { properties: {} } } },
  } as unknown as ResourceViewCtx
  let model!: ReturnType<typeof useFilterPanelModel>
  const { rerender } = render(Fixture, {
    app,
    open: false,
    onModel: value => {
      model = value
    },
  })
  expect(app.getLayerById).not.toHaveBeenCalled()
  await model.preload()
  await rerender({ open: true })
  await waitFor(() => expect(model.categoriesLoading).toBeFalsy())
  expect(app.getLayerById).toHaveBeenCalledTimes(1)
  expect(model.categories).toEqual([])
  cache.set(property.id, property)
  await waitFor(() => expect(model.categories[0]?.properties[0]?.key).toBe('material'))
  expect(model.categories[0]?.selectedSummary).toBe('')
  // Single-child projects and layers must still identify their filter group.
  expect(model.categories[0]?.hierarchy).toEqual({
    organisation: null,
    project: 'Sign Archive',
    layer: 'Current',
    layerId: 'ghosts',
  })
  cache.set(property.id, { ...property, key: 'updated' })
  await waitFor(() => expect(model.categories[0]?.properties[0]?.key).toBe('updated'))
  cache.clear()
  await waitFor(() => expect(model.categories).toEqual([]))

  // A slower earlier hydration must not overwrite the latest definitions.
  let resolveOlder!: (properties: Property[]) => void
  const older = new Promise<Property[]>(resolve => {
    resolveOlder = resolve
  })
  const classifier = vi
    .spyOn(app, 'getClassifierPropertiesForLayer')
    .mockImplementationOnce(() => older)
  cache.set(property.id, property)
  await waitFor(() => expect(classifier).toHaveBeenCalledTimes(1))
  cache.set(property.id, { ...property, key: 'latest' })
  await waitFor(() => expect(model.categories[0]?.properties[0]?.key).toBe('latest'))
  resolveOlder([property])
  await older
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(model.categories[0]?.properties[0]?.key).toBe('latest')
})

it('uses full project names and only qualifies distinct projects with matching names', async () => {
  const { getGroupedClassifierProperties } = await import(
    '#lib/client/services/property.js'
  )
  const layers = [
    { id: 'a', projectId: 'one' },
    { id: 'b', projectId: 'one' },
    { id: 'c', projectId: 'two' },
  ]
  const projects = new Map([
    ['one', { id: 'one', name: 'Ghost Signs' }],
    ['two', { id: 'two', name: 'Neon Signs' }],
  ])
  const app = {
    scope: { getPrism: () => layers.map(layer => layer.id) },
    getLayerById: async (id: string) => layers.find(layer => layer.id === id),
    getHierarchySync: (layer: (typeof layers)[number]) => ({
      project: projects.get(layer.projectId),
      organisation: { id: layer.projectId },
    }),
    getClassifierPropertiesForLayer: async () => [{ id: 'material' }],
    getUserPreferences: () => ({}),
    getContextualOrganisationName: (record: { id: string }) => record.id,
    getContextualProjectName: () => 'All',
    getContextualLayerName: (record: { id: string }) => record.id,
  } as unknown as ResourceViewCtx
  const unique = await getGroupedClassifierProperties(app)
  expect(unique.map(group => group.hierarchy.project)).toEqual([
    'Ghost Signs',
    'Ghost Signs',
    'Neon Signs',
  ])
  expect(unique.map(group => group.hierarchy.organisation)).toEqual([null, null, null])
  projects.set('two', { id: 'two', name: 'Ghost Signs' })
  const duplicate = await getGroupedClassifierProperties(app)
  expect(duplicate.map(group => group.hierarchy.organisation)).toEqual([
    'one',
    'one',
    'two',
  ])
})

it('includes public temporal specifiers and uses their service-day domain and formatted selection', async () => {
  vi.useRealTimers()
  const hours = {
    id: 'hours',
    key: 'hours',
    type: 'specifier',
    dataType: 'timeRange',
    timeMaxHour: 36,
    audience: 'public',
    rank: 0,
  } as Property
  const privateHours = {
    ...hours,
    id: 'private-hours',
    audience: 'internal',
  } as Property
  const cache = new SvelteMap<string, Property>([
    [hours.id, hours],
    [privateHours.id, privateHours],
  ])
  const layer = {
    id: 'events',
    properties: [
      { propertyId: hours.id, isVisible: true },
      { propertyId: privateHours.id, isVisible: true },
    ],
  }
  const app = {
    cache: { property: cache },
    scope: { getPrism: () => ['events'] },
    getLayerById: async () => layer,
    getHierarchySync: () => ({ project: {}, organisation: {} }),
    getContextualOrganisationName: () => '',
    getContextualProjectName: () => '',
    getContextualLayerName: () => '',
    getUserPreferences: () => ({}),
    getClassifierPropertiesForLayer: async () => [],
    filters: { values: { feature: { properties: {} } } },
  } as unknown as ResourceViewCtx
  let model!: ReturnType<typeof useFilterPanelModel>
  render(Fixture, { app, onModel: value => (model = value) })
  await waitFor(() =>
    expect(model.categories[0]?.properties.map(row => row.id)).toEqual(['hours']),
  )
  const filter = model.propertyFilter(hours, 'events')
  expect(filter.rangeValues).toEqual([0, 2160])
  filter.setRange([1440, 1530])
  expect(filter.displayText).toBe('24:00 – 25:30')
  expect(filter.rangeValues).toEqual([1440, 1530])
  expect(app.filters.values.feature.properties).toEqual({
    events: {
      hours: { globalMin: 0, globalMax: 2160, rangeMin: 1440, rangeMax: 1530 },
    },
  })
})

it('groups by definition, orders hub first and keeps exact layer membership', async () => {
  const { categoryGroups } = await import('#lib/adapters/panels/categoryGroups.js')
  const rows = [
    ['a', 'p', 'x', ['local', 'shared', 'org', 'grade']],
    ['b', 'p', 'x', ['shared', 'org']],
    ['c', 'q', 'x', ['org', 'other']],
    ['d', 'r', 'y', ['grade']],
  ] as const
  const groups = categoryGroups(
    rows.map(([layerId, projectId, organisationId, ids]) => ({
      hierarchy: { layerId, layer: layerId, project: projectId, organisation: null },
      projectId,
      organisationId,
      organisationName: organisationId,
      properties: ids.map(
        id =>
          ({
            id,
            key: 'same label',
            scope: id === 'grade' ? 'hub' : 'project',
          }) as Property,
      ),
    })),
  )
  expect(groups.map(group => group.key)).toEqual([
    'hub',
    'org:x',
    'project:p',
    'layer:a',
    'layer:c',
  ])
  expect(groups.map(group => [...group.targets])).toEqual([
    [['grade', ['a', 'd']]],
    [['org', ['a', 'b', 'c']]],
    [['shared', ['a', 'b']]],
    [['local', ['a']]],
    [['other', ['c']]],
  ])
})

it('keeps public editions without a readable organisation and toggles all once', async () => {
  vi.useRealTimers()
  const country = { id: 'country', key: 'country', type: 'classifier' } as Property
  const app = {
    cache: { property: new SvelteMap([['country', country]]) },
    scope: { getPrism: () => ['a', 'b', 'a'] },
    getLayerById: async (id: string) => ({ id, organisationId: 'org' }),
    getHierarchySync: () => ({ project: { id: 'project', name: 'ELN' } }),
    getUserPreferences: () => ({}),
    getClassifierPropertiesForLayer: async () => [country],
    getContextualLayerName: () => 'edition',
    filters: { values: { feature: { properties: {} } } },
  } as unknown as ResourceViewCtx
  let model!: ReturnType<typeof useFilterPanelModel>
  render(Fixture, {
    app,
    onModel: value => {
      model = value
    },
  })
  await waitFor(() => expect(model.categories).toHaveLength(1))
  expect(model.categories[0].hierarchy.layer).toBeNull()
  const filter = model.propertyFilter(country, 'a')
  filter.toggle('uk')
  expect(app.filters.values.feature.properties).toEqual({
    a: { country: ['uk'] },
    b: { country: ['uk'] },
  })
  filter.toggle('uk')
  expect(filter.selectedIds).toEqual([])
})

it('updates used values when editions change without narrowing the shared catalogue', async () => {
  vi.useRealTimers()
  const property = {
    id: 'country',
    key: 'country',
    type: 'classifier',
    values: [{ id: 'be' }, { id: 'cz' }, { id: 'unused' }],
  } as Property
  const layers = new SvelteMap([['a', true]])
  const app = {
    scope: { getPrism: () => [...layers.keys()] },
    cache: { property: new SvelteMap([['country', property]]) },
    getHierarchySync: () => ({ project: { id: 'p', name: 'ELN' } }),
    getLayerById: async (id: string) => ({ id, organisationId: 'org' }),
    getClassifierPropertiesForLayer: async () => [property],
    getUserPreferences: () => ({}),
    getContextualLayerName: () => 'edition',
    filters: { values: { feature: { properties: {} } } },
  } as unknown as ResourceViewCtx
  let model!: ReturnType<typeof useFilterPanelModel>
  render(Fixture, {
    app,
    onModel: value => {
      model = value
    },
    readOptions: async ids =>
      ids.map(id => ({ propertyId: 'country', valueId: id === 'a' ? 'be' : 'cz' })),
  })
  const choices = () => model.categories[0]?.properties[0].values?.map(v => v.id)
  await waitFor(() => expect(choices()).toEqual(['be']))
  model.propertyFilter(property, 'a').toggle('be')
  layers.set('b', true)
  await waitFor(() => expect(choices()).toEqual(['be', 'cz']))
  expect(app.filters.values.feature.properties?.b).toEqual({ country: ['be'] })
  layers.delete('a')
  await waitFor(() => expect(choices()).toEqual(['cz']))
  expect(app.filters.values.feature.properties?.b).toEqual({})
  expect(property.values).toHaveLength(3)
})
