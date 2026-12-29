// API
import { getLayers } from '#lib/api/layer.remote.js'
import { getOrganisationsWhichHaveLayers } from '#lib/api/organisation.remote.js'
// SERVICES
import {
  createFeatureParentSearchPrisms,
  toParentLayerItem,
  toParentOrganisationItem,
  toParentProjectItem,
} from '../formFeatureParentSection/formFeatureParentSection.controller'
// TYPES
import type { ParentProjectRecord } from '../formFeatureParentSection/formFeatureParentSection.controller'
import type {
  ParentSectionLayerItem,
  ParentSectionProjectItem,
  ParentSectionOrganisationItem,
} from '../formParentSection/formParentSection.types'
import type { AdminCtx } from '#lib/context/admin.svelte.js'
import type { FeatureSetupScope, FeatureSetupResults } from './featureSetup.types'

/** Hydrate the shared map chooser after the caller filters projects by authoring permission.
 * @param adminCtx Current admin surface
 * @param records Authorized projects
 * @param query Layer name search
 * @param scope Optional hierarchy selection
 * @returns Parent labels and layers ordered by contribution activity
 */
export async function loadSetupMaps(
  adminCtx: AdminCtx,
  records: ParentProjectRecord[],
  query: string,
  scope: FeatureSetupScope,
): Promise<FeatureSetupResults> {
  const projects = records
    .map(toParentProjectItem)
    .filter((item): item is ParentSectionProjectItem => item !== null)
  const scoped = projects.filter(
    item => !scope.projectId || item.id === scope.projectId,
  )
  if (!scoped.length) return { organisations: [], projects, layers: [] }
  const organisationIds = [...new Set(scoped.map(item => item.organisationId))]
  const [organisationResult, layerResult] = await Promise.all([
    getOrganisationsWhichHaveLayers({
      q: '',
      prisms: createFeatureParentSearchPrisms(),
      conditions: { id: organisationIds, isArchived: false, isPublished: null },
      meta: { ...adminCtx.view.resources.queryMeta, profile: 'admin' as const },
    }),
    getLayers({
      sorting: { sortBy: 'contributionActivity', sortOrder: 'desc' },
      q: query,
      prisms: createFeatureParentSearchPrisms({
        projectIds: scoped.map(item => item.id),
      }),
      conditions: { isArchived: false, isPublished: null },
      meta: { ...adminCtx.view.resources.queryMeta, profile: 'admin' as const },
    }),
  ])
  const organisations = (organisationResult.data ?? [])
    .map(item => toParentOrganisationItem(item as never))
    .filter((item): item is ParentSectionOrganisationItem => item !== null)
  const historicalProjects = new Set(
    scoped.filter(item => item.flags?.showHistoricalLayers).map(item => item.id),
  )
  const layers = (layerResult.data ?? [])
    .filter(
      item => !item.historicalSourceLayerId || historicalProjects.has(item.projectId),
    )
    .map(item => toParentLayerItem(item as never))
    .filter((item): item is ParentSectionLayerItem => item !== null)
  return { organisations, projects, layers }
}
