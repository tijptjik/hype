<script lang="ts">
// SHARED CONTENT LOCALES
import type { LocaleSelection } from '#lib/bits/custom/localeControls/localeControls.types.js'
let multilingualExpanded = $state(false)
let contentLocaleSelection = $state<LocaleSelection | null>(null)

import { translationPromptAttributes } from '#lib/forms/translationReview.js'
import FeatureIntentSettings from '#lib/bits/patterns/forms/featureIntent/FeatureIntentSettings.svelte'
// LOADING PRESENTATION
import ResourceFormSkeleton from '#lib/bits/patterns/forms/formSkeleton/ResourceFormSkeleton.svelte'
// DEFERRED FACETS
import Deferred from '#lib/bits/custom/deferred/Deferred.svelte'
// IMAGE PUBLICATION
import PublishUnclassifiedImagesDialog from '#lib/bits/patterns/images/PublishUnclassifiedImagesDialog.svelte'
// IMAGE INTENTS
import ImageIntentSettings from '#lib/bits/patterns/images/ImageIntentSettings.svelte'
// COMPONENTS

// BITS COMPONENTS

import { ProjectFlagsSchema, show3dAddressOptions } from '#lib/projects/flags.js'
import { Card, Switch } from '#lib/bits/custom/index.js'
import { SimpleTooltip } from '#lib/bits/core/index.js'
import InfoIcon from 'virtual:icons/proicons/info'
import MatchLocationIcon from 'virtual:icons/proicons/location'
import { getLocationUpdatePolicy } from '#lib/api/location.remote.js'
import LocationPolicyPanel from '#lib/bits/patterns/forms/locationUpdatePolicy/LocationPolicyPanel.svelte'
import FormMarkerStyleSection from '#lib/bits/patterns/forms/formMarkerStyleSection/FormMarkerStyleSection.svelte'
import { isMarkerStyleCode, type MarkerStyleCode } from '#lib/features/markerStyle.js'
// PRESENTATION
import { DEFAULT_CARD_STYLE } from '#lib/features/cardStyle.js'
// SVELTE
import { goto } from '$app/navigation'
import { page } from '$app/state'
import { tick, untrack } from 'svelte'
// ENUMS
import {
  classifierComponentTypes,
  specifierComponentTypes,
} from '#lib/client/services/fieldComponents.js'
// I18N
import { m } from '#lib/i18n.js'
import { getI18n, getLocaleKey, getLocaleOrder } from '#lib/i18n.js'
// CONTENT LOCALES
import ContentLocaleDefaults from '#lib/bits/patterns/forms/contentLocaleDefaults/ContentLocaleDefaults.svelte'
import MultilingualDefaults from '#lib/bits/patterns/forms/contentLocaleDefaults/MultilingualDefaults.svelte'
import type { MultilingualSettingKey } from '#lib/content-locales/settings.js'
import { contentLocaleOptions } from '#lib/bits/patterns/forms/contentLocaleDefaults/contentLocaleOptions.js'
import { contentLocaleFormIssues } from '#lib/bits/patterns/forms/contentLocaleDefaults/contentLocaleForm.js'
import {
  DEFAULT_MARKER_SPACING,
  MAX_MARKER_SPACING,
  readProjectSettings,
} from '#lib/projects/mapSettings.js'
import { ContentLocaleSettingsSchema } from '#lib/content-locales/settings.js'
import { normalizeContentLocales } from '#lib/content-locales/model.js'
import { resolveContentLocales } from '#lib/content-locales/resolve.js'
// TOAST
import { toast } from 'svelte-sonner'
// PROFILE
import FormI18nDescriptorProfile from '#lib/bits/patterns/forms/formI18nSection/FormI18nDescriptorProfile.svelte'
import { translateContentField } from '#lib/api/translation.remote.js'
// PUBLICATION
import { publicationPreviewUrl } from '#lib/publication/preview.js'
import { canPreviewPublication } from '#lib/publication/permissions.js'
// SERVICES
import {
  isCustomProjectLicense,
  normalizeProjectLicense as normalizeSharedProjectLicense,
  projectLicenseLeafMediaTypes,
} from '#lib/client/services/licence.js'
import {
  addUserRoleSelection,
  applyChangedRelationField,
  bindAdminFacetHistorySync,
  captureHeaderTransitionSnapshot,
  createFacetNavActionBuilder,
  createResourceFormConfig,
  focusFacetFromHash,
  getEditorCtrl,
  guardRefDesync,
  prepareSubmitPayloadMeta,
  revalidateAfterSubmitAttempt,
  removeUserRoleSelection,
  resolveOptimisticHeaderStatus,
  resolveFacetTabsWithIssues,
  syncAdminFacetFromHash,
  toFormLevelIssueMessages,
  toIssueMessage,
  updateFormData,
  updateUserRoleSelection,
} from '#lib/client/services/form.js'
import {
  createMapRenderTitleMenuItem,
  refreshMapRender,
} from '#lib/client/services/map.js'
import { getNameForToast } from '#lib/client/services/resource.js'
import {
  getCapabilityKeysFromDefinitions,
  getCapabilityLabel,
  normalizeProjectCapabilities,
  isAssessmentProperty,
  normalizeProjectRoleCapabilities,
} from '#lib/capabilities.js'
import {
  getProjectSubmitUpdates,
  normalizeProjectCapabilitiesForSubmit,
  normalizeProjectLayersForSubmit,
  normalizePropertiesForSubmit,
  resolveProjectCapabilityDefinitionState,
  resolveProjectCapabilitySourceOrganisationId,
  resolveDefaultProjectOrganisationIdForCreate,
  seedOwnerRolesForNewProject as resolveOwnerRoleSeedForNewProject,
  toComparableProjectUserRolesForSubmit,
  toDenseProperties,
  toProjectCapabilitiesAndRolesForToggle,
  toStableSignature,
  toUserRolesForCapabilityToggle,
  toUserRolesWithRoleChange,
  toProjectFormInput,
} from '#lib/client/services/project.js'
import {
  addProjectPropertyForType,
  changeProjectPropertyRankUnified,
  getCurrentProjectProperties,
  getPropertyFormIssues,
  getProjectPropertyFieldsForIndex,
  removeProjectProperty,
  resetProjectPropertyLocale,
  scrollWithMovedProperty,
  sortProjectPropertyValuesAlphabetically,
  stopEvent,
  translateProjectPropertyLocale,
  updateProjectPropertyValue,
  updateProjectPropertyBase,
  updateProjectPropertyI18n,
  updateProjectPropertyValueI18n,
  addProjectPropertyValue,
  removeProjectPropertyValue,
  reorderProjectPropertyValue,
} from '#lib/client/services/property.js'
import { setProjectImagePresentationMode } from '#lib/client/services/image.js'
// CONTEXT
import { getAdminCtx } from '#lib/context/admin.svelte.js'
import { getHeaderCtrl } from '#lib/context/header.svelte.js'
// REMOTE
import {
  archiveProject,
  getProject,
  getProjectMapStyles,
  getProjects,
  projectForm,
  publishProject,
} from '#lib/api/project.remote.js'
import { getLayers } from '#lib/api/layer.remote.js'
import { getFeatures } from '#lib/api/feature.remote.js'
import { getOrganisation, getOrganisations } from '#lib/api/organisation.remote.js'
// SCHEMA
import { ProjectPreflightFormData } from '#lib/db/zod/schema/project.form.js'
// CONFIG
import { NEW_REF, NEW_TITLE } from '#lib/constants.js'
// BITS COMPONENTS
import PublishChildrenDialog from '#lib/bits/patterns/resource/PublishChildrenDialog.svelte'
import { Checkbox } from '#lib/bits/custom/index.js'
import FormCardStyleSection from '#lib/bits/patterns/forms/formCardStyleSection/FormCardStyleSection.svelte'
import type { CardStyleCode } from '#lib/features/cardStyle.js'
import FormSurface from '#lib/bits/patterns/forms/formSurface/FormSurface.svelte'
import {
  formSectionDividerStyles,
  formSelectionSectionStyles,
} from '#lib/bits/patterns/forms/formSurface/formSurface.styles.js'
import { resourceTabsStyles } from '#lib/bits/patterns/forms/formSurface/resourceTabs.styles.js'
// PEOPLE
import PeopleFields from '#lib/bits/patterns/people/PeopleFields.svelte'
import FormFieldsSection from '#lib/bits/patterns/forms/formFieldsSection/FormFieldsSection.svelte'
import FormMapStyleSection from '#lib/bits/patterns/forms/formMapStyleSection/FormMapStyleSection.svelte'
import FormParentSection from '#lib/bits/patterns/forms/formParentSection/FormParentSection.svelte'
import FormProjectLayersSection from '#lib/bits/patterns/forms/formProjectLayersSection/FormProjectLayersSection.svelte'
import FormProjectLicenseSection from '#lib/bits/patterns/forms/formProjectLicenseSection/FormProjectLicenseSection.svelte'
import FormSpecifiersFields from '#lib/bits/patterns/forms/formI18nSection/components/FormSpecifiersFields.svelte'
import FormUserRolesSection from '#lib/bits/patterns/forms/formUserRolesSection/FormUserRolesSection.svelte'
import * as Main from '#lib/bits/custom/main/index.js'
import ProjectCapabilities from '#lib/bits/patterns/capabilities/projectCapabilities/ProjectCapabilities.svelte'
import ResourceViewer from '#lib/bits/patterns/images/ResourceViewer.svelte'

import type { ParentSectionOrganisationItem } from '#lib/bits/patterns/forms/formParentSection/index.js'
import type { MapStyleSelectionItem } from '#lib/bits/patterns/forms/formMapStyleSection/index.js'
import type { UserCapabilityMatrixRow } from '#lib/bits/patterns/capabilities/userCapabilityMatrix/index.js'
import { SectionHeader, SectionHeaderPrimitive } from '#lib/bits/custom/form/index.js'
// ICONS
import LanguagesIcon from 'virtual:icons/lucide/languages'
import DataModelIcon from 'virtual:icons/lucide/database'
import ImageIcon from 'virtual:icons/proicons/photo'
import MembersIcon from 'virtual:icons/proicons/person-multiple'
// ADAPTERS
import { useImageProviderModel } from '#lib/adapters/image/index.js'
// FACTORIES
import { configureForm } from '#lib/factories.svelte.js'
// COMPONENTS
import ImageProvider from '#lib/providers/ImageProvider.svelte'
// NAVIGATION
import {
  getAdminFacetOrderForResource,
  getAdminFacetTabsForResource,
  navigateOnAdmin,
} from '#lib/navigation/index.js'
import type { ProjectFacet } from '#lib/navigation/index.js'
// AUTHZ
import {
  authorizeProjectDelete,
  authorizeProjectPublish,
  authorizeProjectUpdate,
  canCreateAnyProject,
  canSetProjectParentOrganisation,
  resolveProjectParentOrganisationScope,
  toProjectAuthActor,
} from '#lib/api/services/authz/project.js'
// UTILS
import { createSchemaRequiredInferer } from '#lib/utils/form-schema.js'
// ICONS
import Blend from 'virtual:icons/proicons/shape-intersect'
import ProjectIcon from 'virtual:icons/proicons/grid'
import Type from 'virtual:icons/proicons/text'
// ENUMS
import {
  FirstClassResource,
  ImageContextResource,
  ProjectRoleType,
} from '#lib/enums.js'
// BITS COMPONENTS
import ScopedFeatureIndexSkeleton from '#lib/bits/patterns/resource/adminFeatureIndex/ScopedFeatureIndexSkeleton.svelte'
import HistorySkeleton from '#lib/bits/patterns/revisionHistory/HistorySkeleton.svelte'
// TYPES
import type { CapabilityDefinitions, CapabilityKey } from '#lib/capabilities.types.js'
import type {
  FormDataUpdaterForm,
  UserRoleFieldNameResolverForm,
} from '#lib/client/services/form.types.js'
import type { HeaderTransitionSnapshot } from '#lib/client/services/formHeader.types.js'
import type { ResourceContext, Id } from '#lib/types.js'
import type { ProjectLicense } from '#lib/db/zod/schema/projectLicense.types.js'
import type { ImageCtxEnvelope } from '#lib/db/zod/schema/image.types.js'
import type {
  Property,
  PropertyTranslationOrigin,
} from '#lib/db/zod/schema/property.types.js'
import type { User } from '#lib/db/zod/schema/user.types.js'
import type { OrganisationGetState } from '#lib/db/zod/schema/organisation.types.js'
import type {
  ProjectBooleanField,
  ProjectCurrentFormDraft,
  ProjectFormInput,
  ProjectGetResponse,
  ProjectOwnerRoleSeedOrganisation,
  ProjectRoleCapabilities,
  ProjectRoleUser,
  ProjectSubmitBaselineRelations,
  ProjectSubmitDraft,
} from '#lib/db/zod/schema/project.types.js'
// TYPES
import type { ImagePresentation } from '#lib/images/presentation.js'

// § Context

const adminCtx = getAdminCtx()
const headerCtrl = getHeaderCtrl()

// § Config

const facetTabs = getAdminFacetTabsForResource(FirstClassResource.project)
const resolvedFacetTabs = $derived.by(() => {
  const tabs = isNewProjectRef
    ? getAdminFacetTabsForResource(FirstClassResource.project, {
        coreOnly: true,
      })
    : new Map(facetTabs)
  if (!canEditProject) tabs.delete('updates')
  if (shouldHideCapabilitiesFacet) tabs.delete('capabilities')
  return tabs
})

const editorCtrl = getEditorCtrl({
  headerCtrl,
  icon: ProjectIcon,
  facetTabs,
})

// § Config - Derived

const projectRef = $derived(page.params.project as string)
const locales = $derived(getLocaleOrder(getLocaleKey()))
const currentLocaleKey = $derived(getLocaleKey())
const activeFacet = $derived(
  adminCtx.activeFacet === false ? 'core' : adminCtx.activeFacet,
)
const parentOrganisationId = $derived(page.url.searchParams.get('parentId') ?? '')
const cachedProjectForRef = $derived(
  adminCtx.view.getResourceByRefSync(FirstClassResource.project, projectRef) as
    | ProjectGetResponse['data']
    | undefined,
)
const cachedProjectState = $derived(
  cachedProjectForRef ? ({ data: cachedProjectForRef } as ProjectGetState) : null,
)

// § State - Elements

let contentsElement: HTMLFormElement | undefined = $state()
let lastSyncedFacetHash = $state('')

// § State - State

let lastHeaderKey = $state('')
let lastFormActionsSignature = $state('')
let suppressFormLevelIssues = $state(false)
let fieldsLayoutMutationVersion = $state(0)
let isProjectFieldResetInProgress = $state(false)
let selectedUsersById = $state<Record<string, User>>({})
let selectedParentOrganisationById = $state<
  Record<string, ParentSectionOrganisationItem>
>({})
let availableMapStyles = $state<MapStyleSelectionItem[]>([])
let selectedMapStyleSnapshot = $state<MapStyleSelectionItem | null>(null)
let isMapStyleScopeLoading = $state(false)
let autoSeededOwnerOrganisationIds = $state<Set<string>>(new Set())
let ownerRoleSeedAttempt = $state(0)
let hasAutoEnteredEditForNew = $state(false)
let hierarchy = $state<ResourceContext | null>(null)
let fieldRemoveMode = $state(false)
let settledProjectRef = $state<string | null>(null)
let optimisticHeaderState = $state<HeaderTransitionSnapshot>({
  canEdit: true,
  canPublish: true,
  showDeleteAction: true,
  showPublishAction: true,
  isPublished: false,
  isDeleted: false,
  facets: [],
})
let lastSettledProjectResourceHubId = $state<string | null | undefined>(undefined)
let stableCapabilityFacetVisibilityKey = $state('')
let stableProjectCapabilityDefinitions = $state<CapabilityDefinitions>(
  {} as CapabilityDefinitions,
)
let stableEnabledProjectCapabilityKeys = $state<CapabilityKey[]>([])
let stableProjectCapabilityLabelByKey = $state<Partial<Record<CapabilityKey, string>>>(
  {},
)
let stableCapabilityMatrixRows = $state<UserCapabilityMatrixRow[]>([])
let showDisabledFields = $state(false)
let useCustomLicenseLabels = $state(false)
let customLicenseLabels = $state({
  text: '',
  image: '',
  data: '',
})
let lastLicenseEditorSyncKey = $state('')

// § State - Data

type ProjectGetState = ProjectGetResponse | null
let project = $state.raw<ProjectGetState>(null)
let committedProject = $state.raw<ProjectGetState>(null)

const commitProjectState = (value: ProjectGetState): void => {
  committedProject = value
  project = value
}

const commitSettledProjectState = (value: ProjectGetState): void => {
  commitProjectState(value)
  settledProjectRef = value?.data?.code ?? null
}

function isProjectStateForRef(state: ProjectGetState, ref: string): boolean {
  if (!state?.data || ref === NEW_REF) return false
  return state.data.code === ref
}

// § Derived State - Flags

const isCoreFacet = $derived(activeFacet === 'core')
const isCapabilitiesFacet = $derived(activeFacet === 'capabilities')
const isLayersFacet = $derived(activeFacet === 'layers')
const isFieldsFacet = $derived(activeFacet === 'fields')
const isImagesFacet = $derived(activeFacet === 'images')

const projectFacetOrder = $derived.by(
  () =>
    getAdminFacetOrderForResource(
      FirstClassResource.project,
      resolvedFacetTabs,
    ) as ProjectFacet[],
)

const buildFacetNavAction = createFacetNavActionBuilder<ProjectFacet>({
  resourceType: FirstClassResource.project,
  getFacetOrder: () => projectFacetOrder,
  getActiveFacet: () => activeFacet as ProjectFacet,
  navigateToFacet: facet =>
    navigateOnAdmin(adminCtx, FirstClassResource.project, projectRef, facet),
})

$effect(() => {
  const currentHash = page.url.hash
  if (currentHash === lastSyncedFacetHash) return
  lastSyncedFacetHash = currentHash
  syncAdminFacetFromHash({
    hash: currentHash === '#policies' ? '#advanced' : currentHash,
    activeFacet,
    facetOrder: projectFacetOrder,
    adminCtx,
    resourceType: FirstClassResource.project,
    resourceRef: projectRef,
  })
})

bindAdminFacetHistorySync({
  getFacetOrder: () => projectFacetOrder,
  getActiveFacet: () => adminCtx.activeFacet as ProjectFacet | false,
  adminCtx,
  resourceType: FirstClassResource.project,
  getResourceRef: () => projectRef,
})
const isEditing = $derived(headerCtrl.state.isEditing)
const isNewProjectRef = $derived(projectRef === NEW_REF)
const activeProject = $derived.by(() =>
  isProjectStateForRef(project, projectRef) ? project : null,
)
const activeCommittedProject = $derived.by(() =>
  isProjectStateForRef(committedProject, projectRef) ? committedProject : null,
)
const activeProjectData = $derived(activeProject?.data ?? null)
const activeCommittedProjectData = $derived(activeCommittedProject?.data ?? null)

const isCurrentRefLoaded = $derived.by(() => {
  if (isNewProjectRef) return true
  return guardRefDesync(
    activeProject as unknown as OrganisationGetState,
    activeCommittedProject as unknown as OrganisationGetState,
    projectRef,
  )
})
const isCurrentRefSettled = $derived(
  isNewProjectRef || settledProjectRef === projectRef,
)
const optimisticProjectData = $derived.by(() =>
  isCurrentRefLoaded ? activeProjectData : cachedProjectForRef,
)
const optimisticProjectHierarchy = $derived.by(() => {
  const projectData = optimisticProjectData
  if (!projectData) return null
  return adminCtx.view.getHierarchySync(projectData)
})
const effectiveProjectResourceHubId = $derived.by(() => {
  const liveHubId = hierarchy?.organisation?.hubId
  if (typeof liveHubId === 'string' || liveHubId === null) return liveHubId

  const optimisticHubId = optimisticProjectHierarchy?.organisation?.hubId
  if (typeof optimisticHubId === 'string' || optimisticHubId === null) {
    return optimisticHubId
  }

  return lastSettledProjectResourceHubId ?? null
})

// § Form

// ═══════════════════════
// 1. FORM CONFIG + SUBMIT SHAPING
// ═══════════════════════

// Descriptor language visibility and translation jobs reset with the form.
let profileResetVersion = $state(0)
let locationPolicyResetVersion = $state(0)
// Main remote-form configuration for project create/update.
const configuredProjectForm = configureForm(() => ({
  form: projectForm as never,
  initialErrors: false,
  onsubmit: (({ data }: { data: ProjectSubmitDraft }) => {
    // Normalize submit envelope (`meta` + `data`) and enforce mode/id invariants.
    const submittedPayload = prepareSubmitPayloadMeta(data as ProjectSubmitDraft, {
      defaultMode: isNewProjectRef ? 'create' : 'update',
      resolveUpdateId: () =>
        activeProjectData?.id ?? activeCommittedProjectData?.id ?? '',
    })
    if (isNewProjectRef) {
      submittedPayload.meta.mode = 'create'
      delete submittedPayload.meta.id
      delete (submittedPayload.meta as { updatedAt?: unknown }).updatedAt
    }
    // Guard against sparse form-array payloads (e.g. `data.properties.0 = undefined`)
    // so preflight always receives a dense object array.
    submittedPayload.data.properties = toDenseProperties(
      submittedPayload.data.properties as ProjectFormInput['data']['properties'],
    )

    // Last committed server state used as baseline for changed-only relation submission.
    const baselineFormInput = toProjectFormInput(activeCommittedProjectData, {
      organisationId: parentOrganisationId,
    })

    // Current in-memory form snapshot (post-user edits).
    const currentFormSnapshot = formCtx.form.fields.value() as ProjectCurrentFormDraft
    // Normalize project capability availability and enforce organisation scope.
    const normalizedProjectCapabilities = normalizeProjectCapabilitiesForSubmit({
      submittedCapabilities: submittedPayload.data.capabilities,
      fallbackCapabilities: currentFormSnapshot.data?.capabilities,
      availableCapabilityKeys: availableProjectCapabilityKeys,
    })
    submittedPayload.data.capabilities = normalizedProjectCapabilities

    // Submit userRoles only when materially changed.
    applyChangedRelationField({
      data: submittedPayload.data,
      key: 'userRoles',
      submittedValue: submittedPayload.data.userRoles,
      currentValue: currentFormSnapshot.data?.userRoles,
      baselineValue:
        (baselineFormInput.data as ProjectSubmitBaselineRelations).userRoles ?? [],
      toEffective: ({ submittedValue, currentValue }) =>
        submittedValue ?? currentValue ?? [],
      toComparableEffective: value =>
        toComparableProjectUserRolesForSubmit(value, {
          availableCapabilityKeys: availableProjectCapabilityKeys,
          normalizedProjectCapabilities,
        }),
      toComparableBaseline: value =>
        toComparableProjectUserRolesForSubmit(value, {
          availableCapabilityKeys: availableProjectCapabilityKeys,
          normalizedProjectCapabilities,
        }),
      toSignature: toStableSignature,
    })

    // Submit properties only when materially changed and with canonical ranks.
    applyChangedRelationField({
      data: submittedPayload.data,
      key: 'properties',
      submittedValue: submittedPayload.data.properties,
      currentValue: currentFormSnapshot.data?.properties,
      baselineValue:
        (baselineFormInput.data as ProjectSubmitBaselineRelations).properties ?? [],
      toEffective: ({ currentValue }) => {
        const liveProperties = untrack(() => [...currentProjectProperties])
        // Always prefer the live form snapshot for properties so header-only cards
        // (for inherited scopes) still contribute full rank updates.
        const raw =
          liveProperties ??
          currentValue ??
          (baselineFormInput.data as ProjectSubmitBaselineRelations).properties ??
          []
        if (!Array.isArray(raw)) return []
        return normalizePropertiesForSubmit(raw as Array<Record<string, unknown>>)
      },
      toComparableEffective: value => value,
      toComparableBaseline: value =>
        normalizePropertiesForSubmit(value as Array<Record<string, unknown>>),
      toSignature: toStableSignature,
    })

    applyChangedRelationField({
      data: submittedPayload.data,
      key: 'license',
      submittedValue: submittedPayload.data.license,
      currentValue: currentFormSnapshot.data?.license,
      baselineValue:
        (baselineFormInput.data as ProjectSubmitBaselineRelations).license ??
        normalizeSharedProjectLicense(undefined, organisationAttributionFallback),
      toEffective: ({ submittedValue, currentValue }) =>
        normalizeSharedProjectLicense(
          (submittedValue ?? currentValue) as ProjectLicense | null | undefined,
          organisationAttributionFallback,
        ),
      toComparableEffective: value => value,
      toComparableBaseline: value =>
        normalizeSharedProjectLicense(
          value as ProjectLicense | null | undefined,
          organisationAttributionFallback,
        ),
      toSignature: toStableSignature,
    })

    submittedPayload.meta.licenseTouched = Object.hasOwn(
      submittedPayload.data,
      'license',
    )

    applyChangedRelationField({
      data: submittedPayload.data,
      key: 'layers',
      submittedValue: submittedPayload.data.layers,
      currentValue: currentFormSnapshot.data?.layers,
      baselineValue:
        (baselineFormInput.data as ProjectSubmitBaselineRelations).layers ?? [],
      // Always shape layers from the live section projection so drag/toggle edits
      // cannot drift from the nested form snapshot used by preflight/submit.
      toEffective: () => {
        const layers = getProjectLayerSubmitValues() ?? []
        // Include the fallback in the changed payload even if the layer section was untouched.
        if (layers.length > 0 && !layers.some(layer => layer.isDefaultVisible)) {
          layers[0].isDefaultVisible = true
        }
        return layers
      },
      toComparableEffective: value => value,
      toComparableBaseline: value =>
        normalizeProjectLayersForSubmit(value as Array<Record<string, unknown>>),
      toSignature: toStableSignature,
    })

    return submittedPayload as typeof data
  }) as never,
  ...createResourceFormConfig({
    formEl: contentsElement,
    key: projectRef,
    schema: ProjectPreflightFormData as never,
    data: toProjectFormInput(activeCommittedProjectData, {
      organisationId: parentOrganisationId,
    }),
    submitUpdates: async () =>
      getProjectSubmitUpdates({
        projectId: activeProjectData?.id,
        entityQuery: getProject({
          ref: projectRef,
          refKey: 'code',
          meta: { ...adminCtx.view.resources.queryMeta, profile: 'admin' },
        }),
        listQuery: getProjects({
          conditions: adminCtx.view.isSuperAdmin() ? {} : { isArchived: false },
          prisms: adminCtx.view.scope.prisms,
          meta: { ...adminCtx.view.resources.queryMeta, profile: 'card' },
        }),
        extraQueries: [
          getLayers({
            conditions: adminCtx.view.isSuperAdmin()
              ? { isArchived: null, isPublished: null }
              : { isArchived: false, isPublished: null },
            prisms: adminCtx.view.scope.prisms,
            meta: { ...adminCtx.view.resources.queryMeta, profile: 'card' },
          }),
          getFeatures({
            conditions: adminCtx.view.isSuperAdmin()
              ? { isArchived: null, isPublished: null }
              : { isArchived: false, isPublished: null },
            prisms: adminCtx.view.scope.prisms,
            meta: { ...adminCtx.view.resources.queryMeta, profile: 'card' },
          }),
        ],
      }) as never,
    adminCtx,
    headerCtrl,
    resourceType: FirstClassResource.project,
    getEntity: () => activeProject,
    refreshResource: async ({ data, shouldRedirect }) => {
      // Reload committed entity after successful submit (or non-redirect save).
      const submittedCode = data.data?.code?.trim() ?? ''
      const refreshed = await refreshProject(shouldRedirect ? submittedCode : undefined)
      commitSettledProjectState(refreshed)
      profileResetVersion += 1
      window.dispatchEvent(new CustomEvent('refreshImages'))
      if (data.data?.locationUpdatePolicy && activeCommittedProjectData?.id) {
        await getLocationUpdatePolicy({
          projectId: activeCommittedProjectData.id,
        }).refresh()
      }
    },
  }),
}))

// Bound form controller for template/actions.
const formCtx = $derived(configuredProjectForm())
const localeOptions = $derived(contentLocaleOptions(getLocaleKey()))
const localeSettingsPatch = $derived(
  readProjectSettings(formCtx.form.fields.value().data?.settings),
)

/**
 * Stage an explicit Project locale override or reset in the normal remote form.
 * @param locales Ordered tags, or undefined to inherit without copying defaults.
 * @returns Nothing; normal save, reset and concurrency handling remain in charge.
 */
function setContentLocales(locales: string[] | undefined): void {
  updateFormData(projectEntityUpdaterForm, data => {
    data.settings = {
      ...localeSettingsPatch,
      contentLocales: locales ? normalizeContentLocales(locales) : null,
    }
    return data
  })
  revalidateAfterProgrammaticChange()
}

/** Stage independent multilingual defaults through the existing authorized settings form.
 * @param patch Explicit boolean overrides or null reset markers. @returns Nothing.
 */
function setMultilingualDefaults(
  patch: Partial<Record<MultilingualSettingKey, boolean | null>>,
): void {
  updateFormData(projectEntityUpdaterForm, data => {
    data.settings = { ...localeSettingsPatch, ...patch }
    return data
  })
  revalidateAfterProgrammaticChange()
}

/** Set the visual offset only. Geographic positions remain unchanged.
 * @param percent Whole percentage of the marker diameter.
 * @returns Nothing. The standard project form owns validation and saving.
 */
function setMarkerSpacing(percent: number): void {
  updateFormData(projectEntityUpdaterForm, data => {
    data.settings = { ...localeSettingsPatch, markerSpacingPercent: percent }
    return data
  })
  revalidateAfterProgrammaticChange()
}

/** Register the settings patch, never the derived inherited array.
 * @returns Hidden JSON attributes consumed by the settings schema.
 */
function getHiddenLocaleSettingsAttrs(): Record<string, unknown> {
  const { as } = formCtx.form.fields.data.settings as unknown as {
    as(type: 'hidden', value: string): Record<string, unknown>
  }
  return as('hidden', JSON.stringify(localeSettingsPatch))
}
// All locale controls edit the same Project authoring and presentation preferences.
const projectFlags = $derived(
  ProjectFlagsSchema.parse(formCtx.form.fields.value().data?.flags ?? {}),
)

const historicalStatus = $derived(m.project_permanently_closed())
const [beforeStatus, afterStatus] = $derived(
  m.project_show_historical_layers().split(historicalStatus),
)

/**
 * Updates one project flag while retaining other evolving preferences.
 * @param checked Whether Feature editors should offer 3D address units.
 * @returns Nothing; updates and revalidates the project form draft.
 */
function setShow3dAddressOptions(checked: boolean | null): void {
  updateFormData(projectEntityUpdaterForm, data => {
    data.flags = { ...projectFlags, show3dAddressOptions: checked === true }
    return data
  })
  revalidateAfterProgrammaticChange()
}

/**
 * Updates a project preference without replacing other project flags.
 * @param key Project preference being edited.
 * @param checked Next switch value.
 * @returns Nothing; updates and revalidates the form draft.
 */
function setImagePublicationFlag(
  key:
    | 'showMtrStations'
    | 'showComplexInteriorMaps'
    | 'showBuildingInteriorMaps'
    | 'onlyFeaturedMtrShops'
    | 'showHistoricalLayers'
    | 'allowFeatureDescriptions'
    | 'locationBasedFeatureNames',
  checked: boolean | null,
): void {
  updateFormData(projectEntityUpdaterForm, data => {
    data.flags = { ...projectFlags, [key]: checked === true }
    return data
  })
  revalidateAfterProgrammaticChange()
}

/** Registers the extensible flags object with the remote form.
 * @returns Hidden JSON field attributes for server validation.
 */
function getHiddenProjectFlagsAttrs(): Record<string, unknown> {
  const { as } = formCtx.form.fields.data.flags as unknown as {
    as(type: 'hidden', value: string): Record<string, unknown>
  }
  return as('hidden', JSON.stringify(projectFlags))
}

const useAllInOrgContext = $derived(
  formCtx.form.fields.value().data?.useAllInOrgContext === true ||
    formCtx.form.fields.value().data?.useAllInOrgContext === 'true',
)

/**
 * Updates the shared organisation-context naming policy for all descriptor languages.
 * @param checked - Whether this project should be labelled All beside its organisation.
 * @returns Nothing after updating form state and validation.
 */
function setUseAllInOrgContext(checked: boolean): void {
  updateFormData(projectEntityUpdaterForm, data => {
    data.useAllInOrgContext = checked
    return data
  })
  revalidateAfterProgrammaticChange()
}

// Required-field resolver from preflight schema.
const isRequiredInPreflight = createSchemaRequiredInferer(ProjectPreflightFormData)
// Dirty flag exposed to header actions.
const isDirty = $derived(Boolean(formCtx.dirty))
/** Stages image policy edits in the normal resource form. */
function onImageIntentSettingsChange(value: string | undefined): void {
  const current = formCtx.form.fields.value()
  if (current.data?.imageIntentSettings === value) return
  formCtx.form.fields.set({
    ...current,
    data: { ...current.data, imageIntentSettings: value },
  })
}

/** Returns native JSON transport attributes for the staged image policy. */
function imageIntentInputAttrs(): Record<string, unknown> {
  return (
    formCtx.form.fields.data.imageIntentSettings as unknown as {
      as(type: 'hidden', value: string): Record<string, unknown>
    }
  ).as('hidden', String(formCtx.form.fields.value().data?.imageIntentSettings))
}

// Narrowed form adapter for property-only mutators.
const projectPropertyFormAdapter = $derived(
  formCtx.form as unknown as FormDataUpdaterForm<{ id?: Id; properties?: Property[] }>,
)
const currentProjectProperties = $derived(
  getCurrentProjectProperties(projectPropertyFormAdapter),
)
const formProjectLayerValues = $derived(
  (formCtx.form.fields.value().data?.layers ?? []) as Array<{
    id: string
    rank?: number
    isDefaultVisible?: boolean
  }>,
)
const projectLayersInSection = $derived.by(() => {
  const baseLayers = (activeProjectData?.layers ?? []).filter(
    layer => !layer.isArchived,
  )
  const overridesById = new Map(
    formProjectLayerValues.map(layer => [layer.id, layer] as const),
  )

  return [...baseLayers]
    .map(layer => {
      const override = overridesById.get(layer.id)
      return {
        ...layer,
        rank: override?.rank ?? layer.rank ?? 0,
        isDefaultVisible: override?.isDefaultVisible ?? layer.isDefaultVisible,
      }
    })
    .sort((left, right) => {
      const rankDiff = (left.rank ?? 0) - (right.rank ?? 0)
      if (rankDiff !== 0) return rankDiff
      return left.id.localeCompare(right.id)
    })
})
const currentProjectShortName = $derived(
  activeProjectData
    ? getI18n(activeProjectData, 'nameShort', adminCtx.view.getUserPreferences())
    : '',
)

// ═══════════════════════
// 2. PROPERTY FORM ACTIONS + MUTATORS
// ═══════════════════════

const fieldActions = {
  add: (event: Event): void => {
    stopEvent(event)
    if (!headerCtrl.state.isEditing && canSubmitProject) {
      headerCtrl.setEditing(true)
    }
    addProjectPropertyForType(
      projectPropertyFormAdapter,
      'classifier',
      activeProjectData?.id ?? '',
      classifierComponentTypes,
      specifierComponentTypes,
    )
    revalidateAfterProgrammaticChange()
  },
  remove: (event: Event, propertyId: Id): void => {
    stopEvent(event)
    const target = currentProjectProperties.find(property => property.id === propertyId)
    if (target && target.scope !== 'project') {
      updateProjectPropertyBase(
        projectPropertyFormAdapter,
        propertyId,
        'isEnabled',
        false,
      )
    } else {
      removeProjectProperty(projectPropertyFormAdapter, propertyId)
      if (projectFieldsInSection.length <= 1) fieldRemoveMode = false
    }
    revalidateAfterProgrammaticChange()
  },
  increaseRank: async (event: Event, propertyId: Id): Promise<void> => {
    stopEvent(event)
    await scrollWithMovedProperty(
      propertyId,
      () => {
        changeProjectPropertyRankUnified(projectPropertyFormAdapter, propertyId, 'up')
      },
      async () => {
        await tick()
        await new Promise(resolve => requestAnimationFrame(() => resolve(undefined)))
      },
    )
    revalidateAfterProgrammaticChange()
  },
  decreaseRank: async (event: Event, propertyId: Id): Promise<void> => {
    stopEvent(event)
    await scrollWithMovedProperty(
      propertyId,
      () => {
        changeProjectPropertyRankUnified(projectPropertyFormAdapter, propertyId, 'down')
      },
      async () => {
        await tick()
        await new Promise(resolve => requestAnimationFrame(() => resolve(undefined)))
      },
    )
    revalidateAfterProgrammaticChange()
  },
}

function replaceProjectLayerFormValues(
  layers: Array<{ id: string; isDefaultVisible: boolean }>,
): void {
  updateFormData(projectEntityUpdaterForm, data => {
    data.layers = layers.map((layer, rank) => ({
      id: layer.id,
      rank,
      isDefaultVisible: layer.isDefaultVisible,
    }))
    return data
  })
  revalidateAfterProgrammaticChange()
}

function onToggleProjectLayerDefault(layerId: string, nextValue: boolean): void {
  const nextLayers = projectLayersInSection.map(layer => ({
    id: layer.id,
    isDefaultVisible:
      layer.id === layerId ? nextValue : Boolean(layer.isDefaultVisible),
  }))
  replaceProjectLayerFormValues(nextLayers)
}

function onMoveProjectLayer(sourceLayerId: string, targetLayerId: string): void {
  const nextLayers = projectLayersInSection.map(layer => ({
    id: layer.id,
    isDefaultVisible: Boolean(layer.isDefaultVisible),
  }))
  const sourceIndex = nextLayers.findIndex(layer => layer.id === sourceLayerId)
  const targetIndex = nextLayers.findIndex(layer => layer.id === targetLayerId)
  if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) return

  const [movedLayer] = nextLayers.splice(sourceIndex, 1)
  if (!movedLayer) return
  nextLayers.splice(targetIndex, 0, movedLayer)
  replaceProjectLayerFormValues(nextLayers)
}

/**
 * Builds the canonical layer payload from the live layer section projection.
 *
 * @returns Dense layer rows in current UI order with explicit visibility flags.
 */
function getProjectLayerSubmitValues(): ProjectFormInput['data']['layers'] {
  return projectLayersInSection.map((layer, rank) => ({
    id: layer.id,
    rank,
    isDefaultVisible: Boolean(layer.isDefaultVisible),
  }))
}

// Update base property fields (`key`, `component`, numeric bounds, translatability).
const updatePropertyBase = (
  propertyId: Id,
  key:
    | 'key'
    | 'component'
    | 'min'
    | 'max'
    | 'isTranslatable'
    | 'dateResolution'
    | 'timeMaxHour'
    | 'dataType'
    | 'cardinality'
    | 'presentation'
    | 'audience'
    | 'isDefaultEnabled'
    | 'isEnabled',
  value: string | number | null | boolean,
): void => {
  updateProjectPropertyBase(projectPropertyFormAdapter, propertyId, key, value)
  revalidateAfterProgrammaticChange()
}

// Update property i18n fields for a locale.
const updatePropertyI18n = (
  propertyId: Id,
  locale: string,
  key: 'label' | 'placeholder' | 'labelGen' | 'placeholderGen',
  value: string | boolean,
): void => {
  updateProjectPropertyI18n(projectPropertyFormAdapter, propertyId, locale, key, value)
  revalidateAfterProgrammaticChange()
}

// Append a new value option to a classifier property.
const addPropertyValue = (propertyId: Id): void => {
  addProjectPropertyValue(projectPropertyFormAdapter, propertyId)
  revalidateAfterProgrammaticChange()
}

const sortPropertyValuesAlphabetically = (propertyId: Id, locale: string): void => {
  sortProjectPropertyValuesAlphabetically(
    projectPropertyFormAdapter,
    propertyId,
    locale,
  )
  revalidateAfterProgrammaticChange()
}

// Remove a value option from a classifier property.
const removePropertyValue = (propertyId: Id, valueId: Id): void => {
  removeProjectPropertyValue(projectPropertyFormAdapter, propertyId, valueId)
  revalidateAfterProgrammaticChange()
}

// Reorder property value options.
const movePropertyValue = (propertyId: Id, valueId: Id, targetIndex: number): void => {
  reorderProjectPropertyValue(
    projectPropertyFormAdapter,
    propertyId,
    valueId,
    targetIndex,
  )
  revalidateAfterProgrammaticChange()
}

// Update localised value text for a property value row.
const updatePropertyValueI18n = (
  propertyId: Id,
  valueId: Id,
  locale: string,
  key: 'value',
  value: string,
): void => {
  updateProjectPropertyValueI18n(
    projectPropertyFormAdapter,
    propertyId,
    valueId,
    locale,
    key,
    value,
  )
  revalidateAfterProgrammaticChange()
}

const updatePropertyValue = (
  propertyId: Id,
  valueId: Id,
  key: 'value' | 'icon',
  value: string,
): void => {
  updateProjectPropertyValue(
    projectPropertyFormAdapter,
    propertyId,
    valueId,
    key,
    value,
  )
  revalidateAfterProgrammaticChange()
}

const isPropertyEnabled = (property: Property): boolean =>
  property.scope === 'project'
    ? true
    : typeof (property as Property & { isEnabled?: boolean }).isEnabled === 'boolean'
      ? Boolean((property as Property & { isEnabled?: boolean }).isEnabled)
      : Boolean(property.isDefaultEnabled)

const getInheritedTailSpecificity = (property: Property): number => {
  if (property.scope === 'organisation') return 0
  if (property.scope === 'hub' && property.hubId) return 1
  if (property.scope === 'hub') return 2
  return 3
}

const getPropertyDisplayName = (property: Property): string =>
  (property.i18n?.en?.label ?? property.key ?? '').toString().toLowerCase()

// Translation review can switch tabs before native FormData collects the edited controls.
// Retain visited cards only for this edit session, keeping unrelated forms lightweight.
let editingFieldsRef = $state<string | null>(null)
$effect(() => {
  if (!isEditing) editingFieldsRef = null
  else if (isFieldsFacet) editingFieldsRef = projectRef
})

const projectFieldsInSection = $derived.by(() => {
  if (!isFieldsFacet && editingFieldsRef !== projectRef) return []
  const rows = [...currentProjectProperties]

  const sorted = rows.sort((left, right) => {
    const leftDisabledInherited = left.scope !== 'project' && !isPropertyEnabled(left)
    const rightDisabledInherited =
      right.scope !== 'project' && !isPropertyEnabled(right)
    if (leftDisabledInherited !== rightDisabledInherited) {
      return leftDisabledInherited ? 1 : -1
    }

    if (leftDisabledInherited && rightDisabledInherited) {
      const specificityDiff =
        getInheritedTailSpecificity(left) - getInheritedTailSpecificity(right)
      if (specificityDiff !== 0) return specificityDiff
      return getPropertyDisplayName(left).localeCompare(getPropertyDisplayName(right))
    }

    return (left.rank ?? 0) - (right.rank ?? 0)
  })

  return sorted.map((property, rank) => ({
    ...property,
    rank,
  }))
})

const isPropertyVisible = (property: Property): boolean =>
  showDisabledFields || isPropertyEnabled(property)

const enabledProjectFieldWindowSize = $derived.by(() => {
  if (!isFieldsFacet) return 0
  const firstDisabledInheritedIndex = projectFieldsInSection.findIndex(
    property => property.scope !== 'project' && !isPropertyEnabled(property),
  )
  return firstDisabledInheritedIndex >= 0
    ? firstDisabledInheritedIndex
    : projectFieldsInSection.length
})

const isProjectFieldsLoading = $derived.by(() => {
  if (!isFieldsFacet) return false
  if (isNewProjectRef) return false
  if (projectFieldsInSection.length > 0) return false
  return !isCurrentRefSettled
})

// ═══════════════════════
// 3. PROPERTY ISSUE DERIVATION
// ═══════════════════════

// Optional gate for suppressing form-level issues during controlled transitions.
const visibleAllIssues = $derived.by((): unknown[] =>
  suppressFormLevelIssues ? [] : (formCtx.allIssues ?? []),
)

// De-duplicated form-level issue messages for section header display.
const formLevelIssues = $derived.by((): string[] => {
  return toFormLevelIssueMessages(visibleAllIssues)
})

const parentOrganisationIssues = $derived.by((): string[] => {
  const messages = visibleAllIssues
    .filter(issue => {
      if (!issue || typeof issue !== 'object' || !('path' in issue)) return false
      const path = (issue as { path?: unknown }).path
      return Array.isArray(path) && path[0] === 'data' && path[1] === 'organisationId'
    })
    .map(toIssueMessage)
    .filter((message): message is string => Boolean(message))
  return Array.from(new Set(messages))
})

const userRoleSectionIssues = $derived.by((): string[] => {
  const messages = visibleAllIssues
    .filter(issue => {
      if (!issue || typeof issue !== 'object' || !('path' in issue)) return false
      const path = (issue as { path?: unknown }).path
      return Array.isArray(path) && path[0] === 'data' && path[1] === 'userRoles'
    })
    .map(toIssueMessage)
    .filter((message): message is string => Boolean(message))
  return Array.from(new Set(messages))
})

const facetIssueState = $derived.by(() =>
  resolveFacetTabsWithIssues({
    issues: visibleAllIssues,
    facets: resolvedFacetTabs,
    formEl: contentsElement,
  }),
)
const facetIssueSummary = $derived(facetIssueState.facetIssueSummary)
const resolvedFacetTabsWithIssues = $derived(facetIssueState.facetTabsWithIssues)

$effect(() => {
  const properties = formCtx.form.fields.value().data?.properties as
    | ProjectFormInput['data']['properties']
    | undefined
  if (!Array.isArray(properties)) return
  const dense = toDenseProperties(properties)
  if (dense.length === properties.length) return

  updateFormData(projectEntityUpdaterForm, data => {
    data.properties = dense as ProjectFormInput['data']['properties']
    return data
  })
})

// Property-scoped issue rows parsed from the full issue list.
const propertyFormIssues = $derived.by(
  (): Array<{ message: string; path?: Array<string | number> }> =>
    getPropertyFormIssues(visibleAllIssues),
)

const fieldSectionIssues = $derived.by(() => {
  if (!isFieldsFacet) return []
  const messages = propertyFormIssues
    .map(issue => issue.message)
    .filter(Boolean)
    .map(message => String(message))
  return Array.from(new Set(messages))
})

const projectLayerSectionIssues = $derived.by((): string[] => {
  const messages = visibleAllIssues
    .filter(issue => {
      if (!issue || typeof issue !== 'object' || !('path' in issue)) return false
      const path = (issue as { path?: unknown }).path
      return Array.isArray(path) && path[0] === 'data' && path[1] === 'layers'
    })
    .map(toIssueMessage)
    .filter((message): message is string => Boolean(message))
  return Array.from(new Set(messages))
})

const fieldSectionIssueItemIds = $derived.by(() => {
  if (!isFieldsFacet) return []
  const properties = currentProjectProperties
  const ids = propertyFormIssues
    .map(issue => {
      const path = issue.path
      if (!Array.isArray(path)) return null
      const index = path[2]
      if (typeof index !== 'number') return null
      const property = properties[index]
      return property?.id ?? null
    })
    .filter((id): id is Id => Boolean(id))
  return Array.from(new Set(ids))
})

function resolveProjectPropertyCardPresentation(property: Property): 'full' | 'header' {
  return property.scope === 'project' ? 'full' : 'header'
}

function resolveProjectPropertyTitleHref(property: Property): string | null {
  if (!canSubmitProject) return null

  if (property.scope === 'organisation' && property.organisationId) {
    const organisationCode =
      adminCtx.view.cache.organisation.get(property.organisationId)?.code ??
      property.organisationId
    return `/admin/organisations/${organisationCode}#fields`
  }

  if (property.scope === 'hub') {
    const hubCodeFromProperty = (
      property as Property & { hub?: { code?: string | null } }
    ).hub?.code
    const hubCode = property.hubId
      ? (hubCodeFromProperty ??
        adminCtx.view.cache.hub.get(property.hubId)?.code ??
        'core')
      : 'core'
    return `/admin/hubs/${hubCode}#fields`
  }

  return null
}

function resolveProjectPropertySourceTag(property: Property): {
  label: string
  tone: 'global' | 'hub' | 'org' | 'project'
  title?: string
  iconComponent?: typeof Blend
} {
  const typeTag =
    property.type === 'classifier'
      ? {
          title: m.admin__forms_common_categorical_field(),
          iconComponent: Blend,
        }
      : {
          title: m.admin__forms_common_free_form_field(),
          iconComponent: Type,
        }

  if (property.scope === 'project') {
    return { label: m.deft_mealy_ant_vent().toLowerCase(), tone: 'project', ...typeTag }
  }

  if (property.scope === 'organisation') {
    return { label: m.any_small_midge_aim().toLowerCase(), tone: 'org', ...typeTag }
  }

  if (property.scope === 'hub') {
    if (property.hubId) {
      const hubCode = adminCtx.view.cache.hub.get(property.hubId)?.code ?? null
      if (hubCode && hubCode !== 'core')
        return {
          label: m.hub__title().replace(/s$/iu, '').toLowerCase(),
          tone: 'hub',
          ...typeTag,
        }
    }
    return { label: 'global', tone: 'global', ...typeTag }
  }

  return { label: m.deft_mealy_ant_vent().toLowerCase(), tone: 'project', ...typeTag }
}

// ═══════════════════════
// 4. USER ROLE FORM STATE + PROJECTIONS
// ═══════════════════════

// Current editable user-role rows from form state.
const formUserRoleValues = $derived(
  (formCtx.form.fields.value().data?.userRoles ?? []) as Array<{
    userId: string
    role: string
    capabilities?: ProjectRoleCapabilities
  }>,
)
// Narrowed adapter for user-role mutators.
const userRoleUpdaterForm = $derived(
  formCtx.form as unknown as FormDataUpdaterForm<{
    userRoles?: Array<{
      userId: string
      role: string
      capabilities?: ProjectRoleCapabilities
    }>
  }>,
)
// Resolver for role-field names/hidden attrs in template wiring.
const userRoleFieldResolverForm = $derived(
  formCtx.form as unknown as UserRoleFieldNameResolverForm,
)
// Generic entity-data update adapter for project form payload.
const projectEntityUpdaterForm = $derived(
  formCtx.form as unknown as FormDataUpdaterForm<ProjectFormInput['data']>,
)
// Hidden-input attrs for stable userId submission across role rows.
const hiddenUserIdInputAttrs = $derived.by(() => {
  const rows = userRoleFieldResolverForm.fields.data?.userRoles ?? []
  return formUserRoleValues
    .map((userRole, index) => {
      const userId = typeof userRole.userId === 'string' ? userRole.userId : ''
      if (!userId) return null
      return rows[index]?.userId?.as('hidden', userId)
    })
    .filter(Boolean) as Array<Record<string, unknown>>
})
const hiddenProjectCapabilityInputAttrs = $derived.by(() => {
  const capabilityFields = formCtx.form.fields.data.capabilities
  return availableProjectCapabilityKeys
    .map(capabilityKey => {
      const field = capabilityFields?.[capabilityKey]
      if (!field || typeof field.as !== 'function') return null
      const value = formProjectCapabilities[capabilityKey] ? 'true' : 'false'
      return field.as('hidden', value)
    })
    .filter(Boolean) as Array<Record<string, unknown>>
})
/**
 * Registers the JSON license input handled by the project's preprocessing schema.
 * @returns Hidden attributes from this form's dynamically typed license field.
 * @remarks The schema accepts serialized JSON and normalizes it into the license object.
 */
function getHiddenProjectLicenseAttrs(): Record<string, unknown> {
  const { as } = formCtx.form.fields.data.license as unknown as {
    as(type: 'hidden', value: string): Record<string, unknown>
  }
  if (typeof as !== 'function') return {}
  return as('hidden', JSON.stringify(formProjectLicense)) as Record<string, unknown>
}

/**
 * Register the optional Locations JSON draft with the native Project remote form.
 * @returns Bound hidden attributes; the schema validates the policy and revision.
 */
function getHiddenLocationPolicyAttrs(): Record<string, unknown> {
  const { as } = formCtx.form.fields.data.locationUpdatePolicy as unknown as {
    as(type: 'hidden', value: string): Record<string, unknown>
  }
  return as('hidden', String(formCtx.form.fields.value().data?.locationUpdatePolicy))
}

const stagedLocationPolicy = $derived.by(() => {
  const value = formCtx.form.fields.value().data?.locationUpdatePolicy
  return typeof value === 'string' ? value : undefined
})

/**
 * Stage one policy transport shared by Locations and Advanced settings.
 * @param value Merged policy JSON, or undefined when all settings match the baseline.
 * @returns Nothing; the normal Project save/cancel flow owns persistence.
 */
function onLocationPolicyChange(value: string | undefined): void {
  updateFormData(projectEntityUpdaterForm, data => {
    if (value === undefined) delete data.locationUpdatePolicy
    else data.locationUpdatePolicy = value
    return data
  })
  revalidateAfterProgrammaticChange()
}

const hiddenProjectLayerInputAttrs = $derived.by(() => {
  const layerValues = getProjectLayerSubmitValues() ?? []

  return layerValues.flatMap((layer, index) => {
    const layerId = typeof layer.id === 'string' ? layer.id : ''
    if (!layerId) return []

    const fields = formCtx.form.fields.data.layers[index]
    return [
      fields.id.as('hidden', layerId),
      fields.rank.as('hidden', layer.rank ?? index),
      fields.isDefaultVisible.as('hidden', layer.isDefaultVisible ? 'true' : 'false'),
    ]
  })
})
const hiddenUserRoleCapabilityInputAttrs = $derived.by(() => {
  const rows = userRoleFieldResolverForm.fields.data?.userRoles ?? []
  return formUserRoleValues.flatMap(
    (userRole, index) =>
      availableProjectCapabilityKeys
        .map(capabilityKey => {
          const field = rows[index]?.capabilities?.[capabilityKey]
          if (!field || typeof field.as !== 'function') return null
          const value =
            normalizeProjectRoleCapabilities(userRole.capabilities)[capabilityKey] ===
            true
              ? 'true'
              : 'false'
          return field.as('hidden', value)
        })
        .filter(Boolean) as Array<Record<string, unknown>>,
  )
})

const organisationAttributionFallback = $derived.by(() => {
  const selectedOrganisation = selectedParentOrganisation
  const localeName =
    (
      selectedOrganisation?.i18n as
        | Record<string, { name?: string; nameShort?: string } | undefined>
        | undefined
    )?.[currentLocaleKey]?.nameShort ??
    (
      selectedOrganisation?.i18n as
        | Record<string, { name?: string; nameShort?: string } | undefined>
        | undefined
    )?.[currentLocaleKey]?.name ??
    selectedOrganisation?.i18n?.en?.nameShort ??
    selectedOrganisation?.i18n?.en?.name ??
    (
      hierarchy?.organisation?.i18n as
        | Record<string, { name?: string; nameShort?: string } | undefined>
        | undefined
    )?.[currentLocaleKey]?.nameShort ??
    (
      hierarchy?.organisation?.i18n as
        | Record<string, { name?: string; nameShort?: string } | undefined>
        | undefined
    )?.[currentLocaleKey]?.name ??
    hierarchy?.organisation?.i18n?.en?.nameShort ??
    hierarchy?.organisation?.i18n?.en?.name ??
    ''
  return typeof localeName === 'string' ? localeName : ''
})

const formProjectLicense = $derived.by(() =>
  normalizeSharedProjectLicense(
    formCtx.form.fields.value().data?.license as ProjectLicense | undefined,
    organisationAttributionFallback,
  ),
)

const baselineProjectLicense = $derived.by(() =>
  normalizeSharedProjectLicense(
    activeCommittedProjectData?.license as ProjectLicense | undefined,
    organisationAttributionFallback,
  ),
)

const hasLicenseChanges = $derived.by(
  () =>
    toStableSignature(formProjectLicense) !== toStableSignature(baselineProjectLicense),
)

const licenseWizardChoiceCards = [
  {
    key: 'publicDomain' as const,
    title: m.admin__project_license_choice_public_domain_title(),
    description: m.admin__project_license_choice_public_domain_description(),
  },
  {
    key: 'conditional' as const,
    title: m.admin__project_license_choice_conditional_title(),
    description: m.admin__project_license_choice_conditional_description(),
  },
  {
    key: 'allRightsReserved' as const,
    title: m.admin__project_license_choice_all_rights_reserved_title(),
    description: m.admin__project_license_choice_all_rights_reserved_description(),
  },
]

const licenseRightRows = [
  {
    key: 'BY' as const,
    label: 'BY',
    description: m.admin__project_license_condition_by_description(),
  },
  {
    key: 'SA' as const,
    label: 'SA',
    description: m.admin__project_license_condition_sa_row_description(),
  },
  {
    key: 'NC' as const,
    label: 'NC',
    description: m.admin__project_license_condition_nc_row_description(),
  },
] satisfies Array<{
  key: 'BY' | 'SA' | 'NC'
  label: string
  description: string
}>

function onApplyProjectLicense(params: {
  license: ProjectLicense
  useCustomLicenseLabels: boolean
  customLicenseLabels: typeof customLicenseLabels
}): void {
  useCustomLicenseLabels = params.useCustomLicenseLabels
  customLicenseLabels = params.customLicenseLabels

  updateFormData(projectEntityUpdaterForm, data => {
    data.license = {
      ...params.license,
      meta: {
        ...params.license.meta,
        history: formProjectLicense.meta.history ?? [],
      },
    }
    return data
  })
  revalidateAfterProgrammaticChange()
}

function syncLicenseEditorStateFromForm(): void {
  useCustomLicenseLabels = isCustomProjectLicense(formProjectLicense)
  customLicenseLabels = {
    text: formProjectLicense.media.text.license,
    image: formProjectLicense.media.image.license,
    data: formProjectLicense.media.data.license,
  }
}

// Select field names keyed by userId for role dropdown binding.
const roleFieldNameByUserId = $derived.by(() => {
  const rows = userRoleFieldResolverForm.fields.data?.userRoles ?? []
  return Object.fromEntries(
    formUserRoleValues.map((userRole, index) => [
      userRole.userId,
      rows[index]?.role?.as('select')?.name ?? '',
    ]),
  ) as Record<string, string>
})

// Display-ready project role rows merged from persisted roles + current form edits.
const projectUserRoles = $derived.by(() => {
  const baseRoles = (activeProjectData?.userRoles ?? []) as ProjectRoleUser[]
  const baseProjectId = activeProjectData?.id ?? ''
  const roleByUserId = new Map(formUserRoleValues.map(role => [role.userId, role]))

  return formUserRoleValues.flatMap(formUserRole => {
    const baseRole = baseRoles.find(userRole => userRole.userId === formUserRole.userId)
    if (baseRole) {
      const formRole = roleByUserId.get(formUserRole.userId)
      return [
        {
          ...baseRole,
          role: formRole?.role ?? baseRole.role,
          capabilities: normalizeProjectRoleCapabilities(
            formRole?.capabilities ?? baseRole.capabilities,
          ),
        },
      ]
    }

    const selectedUser = selectedUsersById[formUserRole.userId]
    if (!selectedUser) return []

    return [
      {
        projectId: baseProjectId,
        userId: formUserRole.userId,
        role: formUserRole.role,
        capabilities: normalizeProjectRoleCapabilities(formUserRole.capabilities),
        user: {
          id: selectedUser.id,
          name: selectedUser.name,
          username: selectedUser.username,
          displayUsername: selectedUser.displayUsername,
          image: selectedUser.image,
          attribution: selectedUser.attribution,
        },
      } as ProjectRoleUser,
    ]
  })
})

// CAPABILITIES

const capabilityIssues = $derived.by((): string[] => {
  const messages = visibleAllIssues
    .filter(issue => {
      if (!issue || typeof issue !== 'object' || !('path' in issue)) return false
      const path = (issue as { path?: unknown }).path
      if (!Array.isArray(path)) return false
      return (
        path[0] === 'data' && (path[1] === 'capabilities' || path[1] === 'userRoles')
      )
    })
    .map(toIssueMessage)
    .filter((message: string | null): message is string => Boolean(message))
  return Array.from(new Set(messages))
})

const capabilitySourceOrganisationId = $derived.by(() =>
  resolveProjectCapabilitySourceOrganisationId({
    formOrganisationId: String(formCtx.form.fields.data.organisationId.value() ?? ''),
    optimisticOrganisationId: optimisticProjectData?.organisationId,
    committedOrganisationId: activeCommittedProjectData?.organisationId,
    hierarchyOrganisationId: hierarchy?.organisation?.id,
  }),
)

const projectCapabilityDefinitionState = $derived.by(() =>
  resolveProjectCapabilityDefinitionState({
    organisationId: capabilitySourceOrganisationId,
    isNewProjectRef,
    hierarchyOrganisation: hierarchy?.organisation,
    selectedOrganisation: selectedParentOrganisationById[
      capabilitySourceOrganisationId
    ] as
      | ({ capabilities?: CapabilityDefinitions } & ParentSectionOrganisationItem)
      | undefined,
  }),
)
const organisationCapabilityDefinitions = $derived(
  projectCapabilityDefinitionState.definitions,
)
const isProjectCapabilitySourceResolved = $derived(
  projectCapabilityDefinitionState.isResolved,
)

const availableProjectCapabilityKeys = $derived(
  getCapabilityKeysFromDefinitions(stableProjectCapabilityDefinitions),
)
const hasAnyProjectCapabilitiesConfigured = $derived(
  availableProjectCapabilityKeys.length > 0,
)
// Only reveal the optional tab after its source resolves; retained matrix data
// can belong to the previous project while the destination is loading.
const shouldHideCapabilitiesFacet = $derived(
  !isProjectCapabilitySourceResolved ||
    getCapabilityKeysFromDefinitions(organisationCapabilityDefinitions).length === 0,
)
const isHeaderTransitionSettled = $derived.by(
  () =>
    isCurrentRefSettled &&
    !formCtx.submitting &&
    !headerCtrl.state.formActions?.isPublishing &&
    !headerCtrl.state.formActions?.isDeleting,
)

const formProjectCapabilities = $derived(
  normalizeProjectCapabilities(formCtx.form.fields.value().data?.capabilities),
)

const enabledProjectCapabilityKeys = $derived.by(() =>
  availableProjectCapabilityKeys.filter(key => formProjectCapabilities[key] === true),
)

const projectCapabilityLabelByKey = $derived.by(
  () =>
    Object.fromEntries(
      availableProjectCapabilityKeys.map(key => {
        const label =
          stableProjectCapabilityDefinitions[key]?.i18n?.[currentLocaleKey] ||
          stableProjectCapabilityDefinitions[key]?.i18n?.en ||
          getCapabilityLabel(key, currentLocaleKey)
        return [key, label]
      }),
    ) as Partial<Record<CapabilityKey, string>>,
)

$effect(() => {
  const nextVisibilityKey = `${projectRef}:${capabilitySourceOrganisationId}`
  const hasLiveCapabilities =
    getCapabilityKeysFromDefinitions(organisationCapabilityDefinitions).length > 0
  const isSameCapabilitySource =
    stableCapabilityFacetVisibilityKey === nextVisibilityKey
  const shouldCommitLiveDefinitions =
    !isSameCapabilitySource ||
    hasLiveCapabilities ||
    (isHeaderTransitionSettled && isProjectCapabilitySourceResolved)

  if (!shouldCommitLiveDefinitions) return
  stableCapabilityFacetVisibilityKey = nextVisibilityKey
  stableProjectCapabilityDefinitions = organisationCapabilityDefinitions
})

$effect(() => {
  if (!isHeaderTransitionSettled) return
  if (!isProjectCapabilitySourceResolved) return
  if (activeFacet !== 'capabilities') return
  if (hasAnyProjectCapabilitiesConfigured) return
  adminCtx.setFacet('core', projectRef, FirstClassResource.project)
})

$effect(() => {
  const liveHubId = hierarchy?.organisation?.hubId
  if (!isHeaderTransitionSettled) return
  if (liveHubId === undefined) return
  lastSettledProjectResourceHubId = liveHubId
})

const capabilityMatrixRows = $derived.by(() =>
  !isCapabilitiesFacet
    ? []
    : projectUserRoles
        .filter(userRole => userRole.role !== ProjectRoleType.user)
        .map(userRole => ({
          userId: userRole.userId,
          name: userRole.user?.name ?? userRole.userId,
          role: String(userRole.role),
          capabilities: normalizeProjectRoleCapabilities(userRole.capabilities),
        })),
)

$effect(() => {
  const nextVisibilityKey = `${projectRef}:${capabilitySourceOrganisationId}`
  const hasLiveCapabilities =
    getCapabilityKeysFromDefinitions(organisationCapabilityDefinitions).length > 0
  const shouldCommitLiveRenderState =
    stableCapabilityFacetVisibilityKey !== nextVisibilityKey ||
    hasLiveCapabilities ||
    (isHeaderTransitionSettled && isProjectCapabilitySourceResolved)

  if (!shouldCommitLiveRenderState) return
  stableEnabledProjectCapabilityKeys = [...enabledProjectCapabilityKeys]
  stableProjectCapabilityLabelByKey = { ...projectCapabilityLabelByKey }
  stableCapabilityMatrixRows = [...capabilityMatrixRows]
})

$effect(() => {
  const organisationId = parentOrganisationIdValue
  if (!organisationId) return

  const selected = selectedParentOrganisationById[organisationId] as
    | { capabilities?: CapabilityDefinitions }
    | undefined
  const hasCapabilities =
    selected?.capabilities && typeof selected.capabilities === 'object'
  // Advanced locale inheritance needs the same authorized parent profile.
  const hasLocaleSettings = ContentLocaleSettingsSchema.safeParse(
    selectedParentOrganisationById[organisationId]?.settings,
  ).success
  if (hasCapabilities && hasLocaleSettings) return

  let cancelled = false
  void getOrganisation({
    ref: organisationId,
    refKey: 'id',
    meta: { ...adminCtx.view.resources.queryMeta, profile: 'admin' },
  }).then(result => {
    if (cancelled) return
    if (!result?.data) return

    selectedParentOrganisationById = {
      ...selectedParentOrganisationById,
      [organisationId]: result.data as ParentSectionOrganisationItem,
    }
  })

  return () => {
    cancelled = true
  }
})

$effect(() => {
  const nextKey = `${projectRef}:${activeCommittedProjectData?.modifiedAt ?? 'new'}`
  if (nextKey === lastLicenseEditorSyncKey) return
  lastLicenseEditorSyncKey = nextKey
  syncLicenseEditorStateFromForm()
})

// IMAGE

const optimisticProjectImage = $derived(
  (optimisticProjectData?.image ?? null) as ImageCtxEnvelope | null,
)
let isRefreshingMapRender = $state(false)
const imageProviderProps = $derived.by(() => {
  const projectData = optimisticProjectData
  const projectHierarchy = hierarchy ?? optimisticProjectHierarchy
  const isValid = Boolean(projectData?.id && projectHierarchy)

  return {
    isAdminMode: true,
    isValid,
    image: isValid ? optimisticProjectImage : undefined,
    context:
      isValid && projectHierarchy
        ? {
            ctxType: ImageContextResource.project,
            ctxId: projectData?.id,
            organisation: projectHierarchy.organisation,
            project: projectData,
          }
        : undefined,
  }
})
const imageProviderModel = useImageProviderModel(
  () => page,
  () => imageProviderProps,
)

// § Auth

const currentUser = $derived(adminCtx.view.account.user)
const currentHub = $derived(adminCtx.view.hub)
const authActor = $derived.by(() => toProjectAuthActor(currentUser))
const createContextHubId = $derived.by(() =>
  currentHub?.isCore ? null : (currentHub?.id ?? null),
)
const canCreateProject = $derived.by(() =>
  canCreateAnyProject(authActor, { resourceHubId: createContextHubId }),
)
const canEditProject = $derived.by(() => {
  const projectData = optimisticProjectData
  if (!projectData) return false
  return authorizeProjectUpdate(
    authActor,
    {
      resourceId: projectData.id,
      organisationId: projectData.organisationId,
      resourceHubId: effectiveProjectResourceHubId,
    },
    ['code'],
  ).allowed
})
const canSubmitProject = $derived(isNewProjectRef ? canCreateProject : canEditProject)
const canPublishProject = $derived.by(() => {
  const projectData = optimisticProjectData
  if (!projectData) return false
  return authorizeProjectPublish(authActor, {
    resourceId: projectData.id,
    organisationId: projectData.organisationId,
    resourceHubId: effectiveProjectResourceHubId,
  }).allowed
})
const canDeleteProject = $derived.by(() => {
  const projectData = optimisticProjectData
  if (!projectData) return false
  return authorizeProjectDelete(authActor, {
    resourceId: projectData.id,
    organisationId: projectData.organisationId,
    resourceHubId: effectiveProjectResourceHubId,
  }).allowed
})
const canEditImagePresentationMode = $derived(
  canSubmitProject && isCurrentRefLoaded && !optimisticProjectData?.isArchived,
)
const canEditImageDropzone = $derived(
  canEditProject && isCurrentRefLoaded && !optimisticProjectData?.isArchived,
)
const projectTitleMenuItems = $derived.by(() =>
  activeProjectData?.id
    ? [
        ...(canEditProject
          ? [
              {
                label: 'Match locations',
                icon: MatchLocationIcon,
                onSelect: () => {
                  void goto(`/admin/projects/${activeProjectData.id}/match-locations`)
                },
              },
            ]
          : []),
        createMapRenderTitleMenuItem({
          isRefreshing: isRefreshingMapRender,
          onSelect: () => {
            void refreshProjectMapRender()
          },
        }),
      ]
    : [],
)
const canSetParentOrganisation = $derived.by(() => {
  const projectData = optimisticProjectData
  return canSetProjectParentOrganisation({
    actor: authActor,
    isCreateMode: isNewProjectRef,
    createContextHubId,
    source: projectData
      ? {
          resourceId: projectData.id,
          organisationId: projectData.organisationId,
          resourceHubId: effectiveProjectResourceHubId,
        }
      : null,
  })
})
const parentOrganisationIdValue = $derived(
  String(formCtx.form.fields.data.organisationId.value() ?? ''),
)
const hiddenParentOrganisationInputAttrs = $derived.by(() => {
  if (!parentOrganisationIdValue) return null
  return formCtx.form.fields.data.organisationId.as('hidden', parentOrganisationIdValue)
})
const selectedParentOrganisation = $derived.by(() => {
  if (!parentOrganisationIdValue) return null
  const selected = selectedParentOrganisationById[parentOrganisationIdValue]
  if (selected) return selected
  if (hierarchy?.organisation?.id === parentOrganisationIdValue)
    return hierarchy.organisation
  return null
})
const parentLocaleSettings = $derived(
  ContentLocaleSettingsSchema.safeParse(selectedParentOrganisation?.settings),
)
const inheritedContentLocales = $derived(
  resolveContentLocales({
    organisationSettings: parentLocaleSettings.success
      ? parentLocaleSettings.data
      : undefined,
    userLocale: getLocaleKey(),
  }),
)
const selectedMarkerStyle = $derived.by(() => {
  const code = formCtx.form.fields.data.markerStyleCode.value()
  return isMarkerStyleCode(code) ? code : null
})
/**
 * Updates project marker presentation without modifying card or basemap choices.
 * @param code Registered marker renderer, or null for the application default.
 * @returns Nothing; the project form persists the change.
 */
function onSelectMarkerStyle(code: MarkerStyleCode | null): void {
  updateFormData(projectEntityUpdaterForm, data => {
    data.markerStyleCode = code
    return data
  })
  revalidateAfterProgrammaticChange()
}

const selectedCardStyle = $derived(
  formCtx.form.fields.data.cardStyleCode.value() ?? DEFAULT_CARD_STYLE,
)

/**
 * Updates the saved project card style in the current draft.
 * @param code Registered style; null resets to Full.
 * @returns Nothing; the remote project form persists the selection.
 */
function onSelectCardStyle(code: CardStyleCode | null): void {
  updateFormData(projectEntityUpdaterForm, data => {
    data.cardStyleCode = code ?? DEFAULT_CARD_STYLE
    return data
  })
  revalidateAfterProgrammaticChange()
}

const selectedMapStyleCodeValue = $derived(
  String(formCtx.form.fields.data.mapStyleCode.value() ?? ''),
)
const hiddenMapStyleInputAttrs = $derived.by(() =>
  selectedMapStyleCodeValue
    ? [formCtx.form.fields.data.mapStyleCode.as('hidden', selectedMapStyleCodeValue)]
    : [],
)
const selectedMapStyle = $derived.by(() => {
  if (!selectedMapStyleCodeValue) return null

  return (
    availableMapStyles.find(mapStyle => mapStyle.code === selectedMapStyleCodeValue) ??
    (selectedMapStyleSnapshot?.code === selectedMapStyleCodeValue
      ? selectedMapStyleSnapshot
      : null) ??
    ((optimisticProjectData?.mapStyle?.code === selectedMapStyleCodeValue
      ? optimisticProjectData.mapStyle
      : null) as MapStyleSelectionItem | null | undefined) ??
    null
  )
})

let lastMapStyleScopeSignature = $state('')
let lastSuccessfulMapStyleScopeSignature = $state('')

$effect(() => {
  const optimisticMapStyle = optimisticProjectData?.mapStyle as
    | MapStyleSelectionItem
    | null
    | undefined
  const resolvedMapStyle =
    availableMapStyles.find(mapStyle => mapStyle.code === selectedMapStyleCodeValue) ??
    ((optimisticMapStyle?.code === selectedMapStyleCodeValue
      ? optimisticMapStyle
      : null) as MapStyleSelectionItem | null | undefined) ??
    null

  if (!resolvedMapStyle) return

  const currentSnapshot = untrack(() => selectedMapStyleSnapshot)
  if (currentSnapshot === resolvedMapStyle) return
  selectedMapStyleSnapshot = resolvedMapStyle
})

$effect(() => {
  const organisationId = parentOrganisationIdValue
  // Preserve project scope while the editor hydrates; the API also resolves route codes.
  const existingProjectId = !isNewProjectRef
    ? (activeProjectData?.id ?? cachedProjectForRef?.id ?? projectRef)
    : ''
  const nextSignature = existingProjectId
    ? `project:${existingProjectId}:organisation:${organisationId}`
    : organisationId
      ? `organisation:${organisationId}`
      : ''

  if (!nextSignature) {
    availableMapStyles = []
    selectedMapStyleSnapshot = null
    isMapStyleScopeLoading = false
    lastMapStyleScopeSignature = ''
    lastSuccessfulMapStyleScopeSignature = ''
    return
  }

  if (lastMapStyleScopeSignature === nextSignature) {
    return
  }

  lastMapStyleScopeSignature = nextSignature
  lastSuccessfulMapStyleScopeSignature = ''
  availableMapStyles = []
  selectedMapStyleSnapshot = null
  isMapStyleScopeLoading = true

  untrack(() => {
    void (async () => {
      try {
        const response = existingProjectId
          ? await getProjectMapStyles({ projectId: existingProjectId })
          : await getProjectMapStyles({ organisationId })

        if (lastMapStyleScopeSignature !== nextSignature) {
          return
        }

        availableMapStyles = (response.data ?? []) as MapStyleSelectionItem[]
        lastSuccessfulMapStyleScopeSignature = nextSignature
      } catch {
        if (lastMapStyleScopeSignature === nextSignature) {
          availableMapStyles = []
        }
      } finally {
        if (lastMapStyleScopeSignature === nextSignature) {
          isMapStyleScopeLoading = false
        }
      }
    })()
  })
})

$effect(() => {
  if (!selectedMapStyleCodeValue) {
    return
  }

  if (isMapStyleScopeLoading) {
    return
  }

  if (lastSuccessfulMapStyleScopeSignature !== lastMapStyleScopeSignature) {
    return
  }

  if (
    availableMapStyles.some(mapStyle => mapStyle.code === selectedMapStyleCodeValue)
  ) {
    return
  }

  updateFormData(projectEntityUpdaterForm, data => {
    data.mapStyleCode = ''
    return data
  })
  selectedMapStyleSnapshot = null
})

// § Handlers

// i18N CARDS

/**
 * Rechecks server issues after edits once validation has been shown.
 * @returns Nothing.
 */
function revalidateAfterProgrammaticChange(): void {
  revalidateAfterSubmitAttempt({
    wasSubmitAttempted: formCtx.wasSubmitAttempted,
    validate: () => formCtx.validate({ preflightOnly: false }),
  })
}

/** Translate missing property content within an optional field or option scope.
 * @param propertyId Definition being edited.
 * @param sourceLocale Source content language.
 * @param targetLocale Target content language.
 * @param origin Optional text field or stable option identity.
 * @returns Whether translations were applied to the form.
 * @remarks Revalidates after successful translation while preserving unrelated cells.
 */
async function onTranslatePropertyLocale(
  propertyId: Id,
  sourceLocale: string,
  targetLocale: string,
  origin?: PropertyTranslationOrigin,
): Promise<boolean> {
  const translated = await translateProjectPropertyLocale(
    projectPropertyFormAdapter,
    propertyId,
    sourceLocale,
    targetLocale,
    origin,
  )
  if (translated) revalidateAfterProgrammaticChange()
  return translated
}

function onResetPropertyLocale(propertyId: Id, targetLocale: string): void {
  resetProjectPropertyLocale(projectPropertyFormAdapter, propertyId, targetLocale)
  revalidateAfterProgrammaticChange()
}

function onAddUser(user: User): void {
  selectedUsersById[user.id] = user
  project = addUserRoleSelection({
    form: userRoleUpdaterForm,
    entity: project,
    user,
    defaultRole: ProjectRoleType.maintainer,
    foreignKey: 'projectId',
  })
  revalidateAfterProgrammaticChange()
}

function onRemoveUser(userId: string): void {
  const { [userId]: _removedUser, ...rest } = selectedUsersById
  selectedUsersById = rest
  project = removeUserRoleSelection({
    form: userRoleUpdaterForm,
    entity: project,
    userId,
  })
  revalidateAfterProgrammaticChange()
}

function onRoleChange(userId: string, role: ProjectRoleType): void {
  project = updateUserRoleSelection({
    form: userRoleUpdaterForm,
    entity: project,
    userId,
    role,
  })
  updateFormData(userRoleUpdaterForm, data => {
    data.userRoles = toUserRolesWithRoleChange({
      userRoles: data.userRoles,
      userId,
      role,
    }) as typeof data.userRoles
    return data
  })
  revalidateAfterProgrammaticChange()
}

function onToggleProjectCapability(capabilityKey: CapabilityKey, value: boolean): void {
  updateFormData(projectEntityUpdaterForm, data => {
    const next = toProjectCapabilitiesAndRolesForToggle({
      capabilities: data.capabilities,
      userRoles: data.userRoles,
      capabilityKey,
      value,
    })
    data.capabilities = next.capabilities
    data.userRoles = next.userRoles
    return data
  })
  revalidateAfterProgrammaticChange()
}

function onToggleUserCapability(params: {
  userId: string
  capabilityKey: CapabilityKey
  value: boolean
}): void {
  updateFormData(userRoleUpdaterForm, data => {
    data.userRoles = toUserRolesForCapabilityToggle({
      userRoles: data.userRoles,
      userId: params.userId,
      capabilityKey: params.capabilityKey,
      value: params.value,
    }) as typeof data.userRoles
    return data
  })
  revalidateAfterProgrammaticChange()
}

function onReplaceParentOrganisation(
  organisation: ParentSectionOrganisationItem,
): void {
  selectedParentOrganisationById = {
    [organisation.id]: organisation,
  }
  updateFormData(projectEntityUpdaterForm, data => {
    data.organisationId = organisation.id
    return data
  })
  revalidateAfterProgrammaticChange()
}

function onSelectMapStyle(mapStyle: MapStyleSelectionItem): void {
  updateFormData(projectEntityUpdaterForm, data => {
    data.mapStyleCode = mapStyle.code
    return data
  })
  revalidateAfterProgrammaticChange()
}

async function onSearchParentOrganisations(
  query: string,
): Promise<ParentSectionOrganisationItem[]> {
  if (!canSetParentOrganisation) return []

  const profileMeta = {
    ...adminCtx.view.resources.queryMeta,
    profile: 'admin' as const,
  }
  const baseParams = {
    q: query,
    prisms: adminCtx.view.scope.prisms,
    meta: profileMeta,
  }

  const scope = resolveProjectParentOrganisationScope({
    actor: authActor,
    isCreateMode: isNewProjectRef,
    createContextHubId,
    sourceHubId: hierarchy?.organisation?.hubId ?? null,
  })

  if (scope.allowAll) {
    const result = await getOrganisations({
      ...baseParams,
      conditions: { isArchived: false },
    })
    return result.data as ParentSectionOrganisationItem[]
  }

  const queries: Array<Promise<{ data: ParentSectionOrganisationItem[] }>> = []

  if (scope.organisationIds.length > 0) {
    queries.push(
      getOrganisations({
        ...baseParams,
        conditions: {
          id: scope.organisationIds,
          isArchived: false,
        },
      }) as Promise<{ data: ParentSectionOrganisationItem[] }>,
    )
  }

  if (scope.hubIds.length > 0) {
    queries.push(
      getOrganisations({
        ...baseParams,
        conditions: {
          hubId: scope.hubIds,
          isArchived: false,
        },
      }) as Promise<{ data: ParentSectionOrganisationItem[] }>,
    )
  }

  if (queries.length === 0) return []

  const results = await Promise.all(queries)
  const byId = new Map<string, ParentSectionOrganisationItem>()
  for (const result of results) {
    for (const organisation of result.data) {
      byId.set(organisation.id, organisation)
    }
  }

  return Array.from(byId.values())
}

/**
 * Resolves the refreshed project without replacing editor data on query failure.
 * @param ref - Project code, defaulting to the current route.
 * @returns The authoritative project response, or null for a new project.
 * @remarks Query errors propagate so callers retain the last populated form.
 */
async function refreshProject(ref: string = projectRef): Promise<ProjectGetState> {
  if (ref === NEW_REF) return null
  const result = (await getProject({
    ref,
    refKey: 'code',
    meta: { ...adminCtx.view.resources.queryMeta, profile: 'admin' },
  })) as ProjectGetState
  return result
}

/**
 * Persists a resource state change and reconciles affected cached descendants.
 * @param options - State action, feedback, busy handler and explicit child publication choice.
 * @returns Completion of the mutation and cache reconciliation.
 */
async function handleProjectStateToggle({
  field,
  successWhenTrue,
  successWhenFalse,
  setBusy,
  mutate,
  publishChildren = false,
}: {
  publishChildren?: boolean
  field: ProjectBooleanField
  successWhenTrue: string
  successWhenFalse: string
  setBusy: (value: boolean) => void
  mutate: typeof publishProject | typeof archiveProject
}): Promise<void> {
  const previousProject = project
  const previousCommittedProject = committedProject
  const projectData = previousProject?.data
  if (!projectData) return

  const mutationRef = projectRef
  const mutationScope = adminCtx.view.resources.scopeKey
  const mutationCache = adminCtx.view.cacheCtx
  const mutationGeneration = mutationCache.generation
  let committed = false
  const ownsRoute = editorCtrl.captureRoute()
  const isCurrentMutation = (): boolean =>
    ownsRoute() &&
    projectRef === mutationRef &&
    adminCtx.view.resources.scopeKey === mutationScope
  const nextState = !projectData[field]
  const nextProject = {
    ...previousProject,
    data: { ...projectData, [field]: nextState },
  } as ProjectGetState
  setBusy(true)

  const mutation = adminCtx.view.cacheCtx.beginMutation('project', {
    meta: { id: projectData.id },
    data: { [field]: nextState },
  })
  // Publication changes one field; keep the complete editor and its relations mounted.
  commitSettledProjectState(nextProject)
  try {
    const result = await mutate({
      id: projectData.id,
      state: nextState,
      ...(field === 'isPublished' ? { publishChildren } : {}),
      meta: { isAdminRequest: true },
    }).updates(
      // Refresh the explicit queries without duplicating cached query overrides.
      getProject({
        ref: mutationRef,
        refKey: 'code',
        meta: { ...adminCtx.view.resources.queryMeta, profile: 'admin' },
      }),
      getProjects({
        conditions: adminCtx.view.isSuperAdmin() ? {} : { isArchived: false },
        prisms: adminCtx.view.scope.prisms,
        meta: { ...adminCtx.view.resources.queryMeta, profile: 'card' },
      }),
    )
    committed = true
    mutation.settle(true)
    if (!isCurrentMutation()) return

    if (field === 'isPublished')
      pendingImagePublicationId = nextState ? projectData.id : null
    // Settle from the write acknowledgement, never from a possibly empty filtered read.
    if (
      projectRef === mutationRef &&
      adminCtx.view.resources.scopeKey === mutationScope
    ) {
      // Preserve relation and license data delivered by native refreshes during the write.
      const settledProject =
        project?.data?.id === projectData.id ? project : nextProject
      commitSettledProjectState({
        ...settledProject,
        data: { ...settledProject?.data, ...result.data },
      } as ProjectGetState)
    }
    toast.success(
      `${nextState ? successWhenTrue : successWhenFalse} ${getNameForToast(previousProject, 'nameShort')}`,
    )
  } catch {
    mutation.settle(false)
    if (!isCurrentMutation()) return
    if (
      projectRef === mutationRef &&
      adminCtx.view.resources.scopeKey === mutationScope
    ) {
      project = previousProject
      committedProject = previousCommittedProject
    }
    toast.error(m.long_crazy_peacock_care())
    return
  } finally {
    if (isCurrentMutation()) setBusy(false)
    // Navigation does not cancel cache invalidation; account resets already discard the old generation.
    if (committed && mutationCache.generation === mutationGeneration) {
      try {
        await mutationCache.reconcile('project')
      } catch (error) {
        console.warn(
          'Project state saved, but dependent lists could not refresh',
          error,
        )
        if (isCurrentMutation())
          toast.warning(
            'Saved, but some views could not refresh. Please refresh the page.',
          )
      }
    }
  }
}

let pendingPreviewId = $state<string | null>(null)
const canPreview = $derived.by(() => {
  if (!currentUser) return false
  return (
    isCurrentRefLoaded &&
    !optimisticProjectData?.isPublished &&
    !project?.data?.isArchived &&
    canPreviewPublication(currentUser, currentUser.roles ?? [], {
      organisationId: project?.data?.organisationId ?? '',
      projectId: project?.data?.id,
      hubId: effectiveProjectResourceHubId,
    })
  )
})

/**
 * Opens the same descendant choice as publishing, then starts an isolated map preview.
 * @param publishChildren Explicit descendant choice, or undefined to open the dialog.
 * @returns Nothing; navigation creates a fresh map context without changing publication state.
 */
function onPreview(publishChildren?: boolean): void {
  if (!canPreview || !project?.data?.id) return
  if (publishChildren === undefined) {
    pendingPreviewId = project.data.id
    return
  }
  if (pendingPreviewId !== project.data.id) return
  window.location.assign(
    publicationPreviewUrl({ type: 'project', id: project.data.id, publishChildren }),
  )
}

let pendingPublishId = $state<string | null>(null)
let pendingImagePublicationId = $state<string | null>(null)

// Dismiss pending publication when navigation changes the target resource.
$effect(() => {
  projectRef
  pendingImagePublicationId = null
  pendingPublishId = null
  pendingPreviewId = null
})

/** Prompts before publishing drafts below this resource; unpublishing remains immediate.
 * @param publishChildren - Explicit choice, or undefined to open the prompt.
 * @returns Completion of the selected publication action.
 */
async function onPublishToggle(publishChildren?: boolean): Promise<void> {
  if (
    !isCurrentRefLoaded ||
    !canPublishProject ||
    headerCtrl.state.formActions?.isPublishing
  )
    return
  // A delayed dialog choice must never turn into an unpublish after a remote refresh.
  if (publishChildren !== undefined && project?.data?.isPublished) {
    pendingPublishId = null
    return
  }
  if (!project?.data?.isPublished && publishChildren === undefined) {
    pendingPublishId = project?.data?.id ?? null
    return
  }
  pendingPublishId = null
  await handleProjectStateToggle({
    field: 'isPublished',
    successWhenTrue: m.published(),
    successWhenFalse: m.forms__unpublished(),
    setBusy: value => headerCtrl.setPublishing(value),
    mutate: publishProject,
    publishChildren,
  })
}

async function onDeleteToggle(): Promise<void> {
  if (!isCurrentRefLoaded || !canDeleteProject) return
  await handleProjectStateToggle({
    field: 'isArchived',
    successWhenTrue: m.bad_swift_cheetah_surge(),
    successWhenFalse: m.forms__restored(),
    setBusy: value => headerCtrl.setDeleting(value),
    mutate: archiveProject,
  })
}

async function onReset(): Promise<void> {
  profileResetVersion += 1
  locationPolicyResetVersion += 1
  fieldRemoveMode = false
  isProjectFieldResetInProgress = true
  fieldsLayoutMutationVersion += 1
  suppressFormLevelIssues = true
  formCtx.clearSubmitAttemptState()
  if (activeCommittedProjectData && activeCommittedProject) {
    project = activeCommittedProject
    formCtx.reset(toProjectFormInput(activeCommittedProjectData))
    syncLicenseEditorStateFromForm()
  } else {
    autoSeededOwnerOrganisationIds = new Set()
    ownerRoleSeedAttempt += 1
    formCtx.reset()
    syncLicenseEditorStateFromForm()
  }

  await tick()
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
  isProjectFieldResetInProgress = false
}

function normalizePropertyInputIndices(formEl: HTMLFormElement): void {
  const controls = Array.from(
    formEl.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
      '[name^="data.properties["]',
    ),
  )
  if (controls.length === 0) return

  const pattern = /^data\.properties\[(\d+)\](.*)$/u
  const submittedIndices = Array.from(new FormData(formEl).keys())
    .map(name => {
      const match = name.match(pattern)
      return match ? Number(match[1]) : null
    })
    .filter((index): index is number => typeof index === 'number')
  if (submittedIndices.length === 0) return

  const uniqueSortedIndices = Array.from(new Set(submittedIndices)).sort(
    (a, b) => a - b,
  )
  const remapByIndex = new Map<number, number>(
    uniqueSortedIndices.map((index, denseIndex) => [index, denseIndex]),
  )
  const isAlreadyDense = uniqueSortedIndices.every(
    (index, denseIndex) => index === denseIndex,
  )
  if (isAlreadyDense) return

  for (const control of controls) {
    const match = control.name.match(pattern)
    if (!match) continue
    const currentIndex = Number(match[1])
    const nextIndex = remapByIndex.get(currentIndex)
    if (typeof nextIndex !== 'number') continue
    const suffix = match[2] ?? ''
    control.name = `data.properties[${nextIndex}]${suffix}`
  }
}

function onSubmit(): void {
  suppressFormLevelIssues = false
  if (!isCurrentRefLoaded) return

  if (isNewProjectRef) {
    formCtx.requestSubmit({ meta: { mode: 'create' } })
    return
  }

  if (contentsElement) {
    normalizePropertyInputIndices(contentsElement)
  }

  if (contentsElement) {
    const formData = new FormData(contentsElement)
    const propertyEntries = Array.from(formData.entries()).filter(([key]) =>
      key.startsWith('data.properties['),
    )
    const indexRegex = /^data\.properties\[(\d+)\]/u
    const indices = new Set<number>()
    for (const [key] of propertyEntries) {
      const match = key.match(indexRegex)
      if (!match) continue
      indices.add(Number(match[1]))
    }
    const sortedIndices = Array.from(indices).sort((a, b) => a - b)
    const first = sortedIndices[0] ?? 0
    const last = sortedIndices[sortedIndices.length - 1] ?? -1
    const missingIndices: number[] = []
    for (let index = first; index <= last; index += 1) {
      if (!indices.has(index)) missingIndices.push(index)
    }
  }

  updateFormData(projectEntityUpdaterForm, data => {
    data.properties = toDenseProperties(
      data.properties,
    ) as ProjectFormInput['data']['properties']
    data.layers = getProjectLayerSubmitValues()
    return data
  })
  const baseMeta = activeCommittedProjectData
    ? (toProjectFormInput(activeCommittedProjectData).meta ?? {})
    : (toProjectFormInput(null, { organisationId: parentOrganisationId }).meta ?? {})
  formCtx.requestSubmit(baseMeta ? { meta: baseMeta } : undefined)
}

function onPresentationModeCommitted(nextMode: ImagePresentation): void {
  if (!canEditImagePresentationMode) return
  setProjectImagePresentationMode(project, nextMode)
  setProjectImagePresentationMode(committedProject, nextMode)
}

async function refreshProjectMapRender(): Promise<void> {
  await refreshMapRender({
    kind: 'projects',
    id: activeProjectData?.id,
    isRefreshing: isRefreshingMapRender,
    setRefreshing: next => {
      isRefreshingMapRender = next
    },
  })
}

// § Effects

$effect(() => {
  const cachedCode = cachedProjectState?.data?.code
  if (!cachedCode) return
  if (activeProjectData?.code === cachedCode) return
  commitProjectState(cachedProjectState)
})

$effect(() => {
  projectRef
  optimisticHeaderState = captureHeaderTransitionSnapshot(headerCtrl)
})

$effect(() => {
  const ref = projectRef
  // Reload on navigation or authorization scope changes, not reactive query settlement.
  adminCtx.view.resources.scopeKey
  return untrack(() =>
    editorCtrl.syncRouteAndLoad({
      ref,
      resetFormActionsSignature: () => {
        headerCtrl.setFormActions({ isPublishing: false, isDeleting: false })
        lastFormActionsSignature = ''
        suppressFormLevelIssues = true
        settledProjectRef = null
        isRefreshingMapRender = false
        fieldRemoveMode = false
        showDisabledFields = false
        selectedUsersById = {}
        selectedParentOrganisationById = {}
        autoSeededOwnerOrganisationIds = new Set()
        ownerRoleSeedAttempt = 0
        hasAutoEnteredEditForNew = false
        isProjectFieldResetInProgress = false
        project = null
        hierarchy = null
      },
      setFacetForRef: nextRef => {
        untrack(() => {
          const currentFacet = adminCtx.activeFacet
          // Keep bookmarks while destination data and permission-derived tabs load.
          const nextFacet = currentFacet || 'core'
          adminCtx.setFacet(nextFacet, nextRef, FirstClassResource.project)
        })
      },
      load: async ref => {
        // Codes take precedence. Only a missing code permits a second authorized lookup.
        const result = await refreshProject(ref)
        if (result?.data || ref === NEW_REF) return result
        return (await getProject({
          ref,
          refKey: 'id',
          meta: { ...adminCtx.view.resources.queryMeta, profile: 'admin' },
        })) as ProjectGetState
      },
      commit: result => {
        // Redirect only after the controller confirms this route and permission scope are current.
        if (result?.data?.id === ref && result.data.code && result.data.code !== ref) {
          const url = new URL(page.url.href)
          url.pathname = `/admin/projects/${encodeURIComponent(result.data.code)}`
          void goto(url, { replaceState: true })
          return
        }
        commitSettledProjectState(result)
      },
    }),
  )
})

// Validate the requested tab only after the destination's authorization has settled.
$effect(() => {
  if (!isCurrentRefSettled) return
  if (resolvedFacetTabs.has(activeFacet)) return
  adminCtx.setFacet('core', projectRef, FirstClassResource.project)
})

$effect(() => {
  activeFacet
  contentsElement
  focusFacetFromHash(contentsElement, activeFacet)
})

// Keep entity header metadata (title/icon/facets) aligned with loaded organisation data.
$effect(() => {
  // Native project queries own their ancestor labels independently of the index cache.
  const organisation = optimisticProjectHierarchy?.organisation
  const crumbs =
    !isNewProjectRef && organisation
      ? [
          {
            name:
              adminCtx.view.getContextualOrganisationName(organisation, false, false) ||
              organisation.code,
            href: `/admin/organisations/${organisation.code}`,
          },
        ]
      : []
  const title =
    (isNewProjectRef ? `${NEW_TITLE} ${m.deft_mealy_ant_vent()}` : undefined) ??
    headerCtrl.resolveEntityTitle(
      optimisticProjectData?.i18n?.[getLocaleKey()]?.name ??
        optimisticProjectData?.code,
      m.deft_mealy_ant_vent(),
    )
  // Destination tabs are known before entity data settles.
  const displayFacets = resolvedFacetTabsWithIssues
  const facetKey = Array.isArray(displayFacets)
    ? displayFacets
        .map(facet => `${facet.ref}:${facet.hasIssues === true ? '1' : '0'}`)
        .join('|')
    : Array.from(displayFacets.entries())
        .map(
          ([facet, config]) =>
            `${facet}:${typeof config === 'string' ? '0' : config.hasIssues ? '1' : '0'}`,
        )
        .join('|')
  const headerKey = `${projectRef}:${title}:${facetKey}`
  if (headerKey === lastHeaderKey) {
    headerCtrl.setCrumbs(crumbs)
    return
  }
  lastHeaderKey = headerKey
  if (Array.isArray(displayFacets)) {
    headerCtrl.setHeaderForEntity(title, ProjectIcon, new Map())
    headerCtrl.setFacets(displayFacets)
    headerCtrl.setCrumbs(crumbs)
    headerCtrl.setTitleMenuItems(projectTitleMenuItems)
    return
  }
  headerCtrl.setHeaderForEntity(title, ProjectIcon, displayFacets)
  headerCtrl.setCrumbs(crumbs)
  headerCtrl.setTitleMenuItems(projectTitleMenuItems)
})

$effect(() => {
  headerCtrl.setTitleMenuItems(projectTitleMenuItems)
})

$effect(() => {
  if (!formCtx.wasSubmitAttempted) return
  if (visibleAllIssues.length === 0) return
  const targetFacet = facetIssueSummary.firstFacetWithIssues
  if (!targetFacet) return
  if (activeFacet === targetFacet) return
  adminCtx.setFacet(targetFacet, projectRef, FirstClassResource.project)
})

// Archived entities are read-only until restored.
$effect(() => {
  const currentProject = activeProjectData
  if (!currentProject?.id) {
    hierarchy = null
    return
  }

  let cancelled = false
  void adminCtx.view.getHierarchy(currentProject).then(result => {
    if (cancelled) return
    hierarchy = result
  })

  return () => {
    cancelled = true
  }
})

// Archived entities are read-only until restored.
$effect(() => {
  if (!optimisticProjectData?.isArchived) return
  if (!headerCtrl.state.isEditing) return
  headerCtrl.setEditing(false)
})

// New routes are create-only; users without create access are sent back to index.
$effect(() => {
  if (!isNewProjectRef) return
  if (canCreateProject) return
  navigateOnAdmin(adminCtx, FirstClassResource.project)
})

// New entities start in edit mode.
$effect(() => {
  if (!isNewProjectRef) {
    hasAutoEnteredEditForNew = false
    return
  }
  if (!canSubmitProject) return
  if (hasAutoEnteredEditForNew) return
  if (headerCtrl.state.isEditing) return
  headerCtrl.setEditing(true)
  hasAutoEnteredEditForNew = true
})

// Keep unauthorized users out of edit mode if the header state gets toggled externally.
$effect(() => {
  if (!isCurrentRefLoaded && !isNewProjectRef) return
  if (canSubmitProject) return
  if (!headerCtrl.state.isEditing) return
  headerCtrl.setEditing(false)
})

$effect(() => {
  if (!isNewProjectRef) return
  if (parentOrganisationIdValue) return

  const scope = resolveProjectParentOrganisationScope({
    actor: authActor,
    isCreateMode: true,
    createContextHubId,
    sourceHubId: hierarchy?.organisation?.hubId ?? null,
  })
  const defaultOrganisationId = resolveDefaultProjectOrganisationIdForCreate({
    isNewProjectRef,
    currentOrganisationId: parentOrganisationIdValue,
    scope,
  })
  if (!defaultOrganisationId) return

  void getOrganisation({
    ref: defaultOrganisationId,
    refKey: 'id',
    meta: { ...adminCtx.view.resources.queryMeta, profile: 'admin' },
  }).then(result => {
    if (!result?.data) return
    if (parentOrganisationIdValue) return

    selectedParentOrganisationById = {
      [defaultOrganisationId]: result.data as ParentSectionOrganisationItem,
    }
    updateFormData(projectEntityUpdaterForm, data => {
      data.organisationId = defaultOrganisationId
      return data
    })
    revalidateAfterProgrammaticChange()
  })
})

$effect(() => {
  if (!isNewProjectRef) return
  const organisationId = parentOrganisationIdValue
  if (!organisationId) return
  if (formUserRoleValues.length > 0) return
  void resolveOwnerRoleSeedForNewProject({
    organisationId,
    isNewProjectRef,
    formUserRoleValues,
    autoSeededOwnerOrganisationIds,
    ownerRoleSeedAttempt,
    validateAttempt: attempt =>
      attempt === ownerRoleSeedAttempt + 1 &&
      formUserRoleValues.length === 0 &&
      parentOrganisationIdValue === organisationId,
    getOrganisationById: async targetOrganisationId =>
      (await getOrganisation({
        ref: targetOrganisationId,
        refKey: 'id',
        meta: { ...adminCtx.view.resources.queryMeta, profile: 'admin' },
      })) as ProjectOwnerRoleSeedOrganisation,
  }).then(seed => {
    ownerRoleSeedAttempt = seed.nextOwnerRoleSeedAttempt
    if (!seed.shouldMarkSeeded) return

    autoSeededOwnerOrganisationIds = new Set([
      ...Array.from(autoSeededOwnerOrganisationIds),
      organisationId,
    ])
    if (!seed.shouldApply) return

    selectedUsersById = {
      ...selectedUsersById,
      ...seed.selectedOwners,
    }
    updateFormData(projectEntityUpdaterForm, data => {
      data.userRoles = seed.ownerRoles
      return data
    })
    revalidateAfterProgrammaticChange()
  })
})

$effect(() => {
  editorCtrl.wireHeaderHandlers({
    reset: onReset,
    submit: onSubmit,
    togglePublish: onPublishToggle,
    preview: canPreview ? () => onPreview() : null,
    toggleDelete: onDeleteToggle,
  })
})

// Wire stable header action handlers once.
$effect(() => {
  const isImageFacetActive = isImagesFacet
  const status = resolveOptimisticHeaderStatus({
    isSettled: isHeaderTransitionSettled,
    isImageFacetActive,
    isNewRef: isNewProjectRef,
    dirty: isDirty,
    isSubmitting: formCtx.submitting,
    hasIssues: visibleAllIssues.length > 0,
    isPublished: Boolean(optimisticProjectData?.isPublished),
    isDeleted: Boolean(optimisticProjectData?.isArchived),
    canEdit: canSubmitProject,
    canPublish: canPublishProject,
    showDeleteAction: !isNewProjectRef && canDeleteProject,
    showPublishAction: !isNewProjectRef,
    snapshot: optimisticHeaderState,
  })
  const inertActionOverrides =
    isHeaderTransitionSettled && !isImageFacetActive
      ? {}
      : {
          onEditingToggle: () => {},
          onReset: () => {},
          onSave: () => {},
          onDeleteToggle: () => {},
          onPublishToggle: () => {},
        }

  lastFormActionsSignature = editorCtrl.syncHeaderStatus({
    headerCtrl,
    status: {
      ...status,
      ...inertActionOverrides,
    },
    lastSignature: lastFormActionsSignature,
  })
})
</script>

{#snippet settingHelp(label: string, description: string)}
  <SimpleTooltip contentProps={{ role: 'tooltip' }} triggerClass="flex items-center">
    {#snippet trigger()}
      <button
        type="button"
        class="text-muted-foreground hover:text-foreground focus-visible:outline-ring mr-3 inline-flex size-7 shrink-0 items-center justify-center rounded-full transition focus-visible:outline-2"
        aria-label={label}
      >
        <InfoIcon class="size-4" aria-hidden="true" />
      </button>
    {/snippet}
    <span class="block max-w-xs text-sm leading-5">{description}</span>
  </SimpleTooltip>
{/snippet}

<Main.Root
  onDimensionsChange={(width, height) =>
    adminCtx.view.layout.setMainDimensions(width, height)}
>
  <Main.Form
    bind:formEl={contentsElement}
    attrs={{
      ...formCtx.attributes,
      ...translationPromptAttributes(
        selectedParentOrganisation?.settings,
        activeCommittedProjectData?.modifiedAt,
      ),
    }}
    isReady={Boolean(formCtx.form?.fields)}
  >
    {#if formCtx.form.fields.value().data?.imageIntentSettings !== undefined}
      <input {...imageIntentInputAttrs()}>
    {/if}
    {#snippet fallback()}
      <Main.Facet isVisible={true} fillHeight class="right-0! left-0!">
        <ResourceFormSkeleton resource="project" facet={activeFacet} {locales} />
      </Main.Facet>
    {/snippet}

    <Main.Facet
      isVisible={isCoreFacet}
      extraScroll={320}
      transition="fade"
      fillHeight={true}
      previousAction={buildFacetNavAction('core', 'previous')}
      nextAction={buildFacetNavAction('core', 'next')}
      class="right-0! left-0!"
      attrs={{ 'data-facet-id': 'core' }}
    >
      <FormSurface>
        <SectionHeaderPrimitive.Issues issues={formLevelIssues} />
        <FormI18nDescriptorProfile
          bind:expanded={multilingualExpanded}
          bind:localeSelection={contentLocaleSelection}
          onReveal={() =>
            navigateOnAdmin(adminCtx, FirstClassResource.project, projectRef, 'core')}
          form={formCtx.form}
          fields={formCtx.form.fields.data.i18n}
          defaultLocales={locales}
          recordKey={projectRef}
          resetVersion={profileResetVersion}
          {isEditing}
          {isRequiredInPreflight}
          stickyToolbar
          stickyFieldHeaders={['description']}
          showPrimaryLocaleHeader={false}
          localeHeaderPlacement="gutter"
          translate={(source, target, text) =>
            translateContentField({ source, target, text })}
          onChange={revalidateAfterProgrammaticChange}
        >
          {#snippet afterField(field)}
            {#if field === 'nameShort'}
              <div
                class="border-border/50 mt-4 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 border-t pt-4"
              >
                <Checkbox
                  id="project-use-all-in-org-context"
                  checked={useAllInOrgContext}
                  disabled={!isEditing || formCtx.submitting}
                  rightText={m.admin__project_same_as_organisation()}
                  color="accent"
                  size="sm"
                  onCheckedChange={setUseAllInOrgContext}
                />
                <span class="text-muted-foreground text-xs">
                  {m.admin__project_same_as_organisation_hint()}
                </span>
              </div>
            {/if}
          {/snippet}
        </FormI18nDescriptorProfile>

        <div class={formSectionDividerStyles}>
          <FormUserRolesSection
            invitationTarget={isCurrentRefLoaded &&
            !isNewProjectRef &&
            activeProjectData?.id
              ? { scope: 'project', id: activeProjectData.id }
              : undefined}
            icon={MembersIcon}
            layout="list"
            currentUserId={authActor.userId}
            title={m.admin__forms_project_members_title()}
            subtitle={m.admin__forms_project_members_subtitle()}
            transitionEntityKey={activeProjectData?.id ?? projectRef}
            removeSelfResourceLabel={m.resource__project_singular()}
            issues={userRoleSectionIssues}
            userRoles={projectUserRoles}
            {hiddenUserIdInputAttrs}
            {roleFieldNameByUserId}
            {isEditing}
            isSubmitting={formCtx.submitting}
            isSubmitRequested={formCtx.isSubmitRequested}
            startInAddingMode={isNewProjectRef}
            availableRoles={[
              { value: ProjectRoleType.owner, label: m.profile__role_type__owner() },
              { value: ProjectRoleType.maintainer, label: 'Maintainer' },
              {
                value: ProjectRoleType.member,
                label: m.profile__role_type__member(),
              },
              { value: ProjectRoleType.translator, label: 'Translator' },
              { value: ProjectRoleType.user, label: 'User' },
            ]}
            {onAddUser}
            {onRemoveUser}
            {onRoleChange}
          />
        </div>

        <div class={`${formSectionDividerStyles} grid grid-cols-1 xl:grid-cols-3`}>
          <div class="min-w-0">
            <FormMapStyleSection
              class={formSelectionSectionStyles}
              title="Map Style"
              subtitle="Choose the basemap assigned to this project."
              {availableMapStyles}
              {selectedMapStyle}
              {hiddenMapStyleInputAttrs}
              {isEditing}
              isSubmitting={formCtx.submitting}
              isSubmitRequested={formCtx.isSubmitRequested}
              startInAddingMode={isNewProjectRef}
              {onSelectMapStyle}
            />
          </div>
          <div class="border-border min-w-0 border-t xl:border-t-0 xl:border-l">
            <FormMarkerStyleSection
              value={selectedMarkerStyle}
              inputAttrs={formCtx.form.fields.data.markerStyleCode.as(
                'hidden',
                selectedMarkerStyle ?? '',
              )}
              {isEditing}
              disabled={formCtx.submitting}
              isSubmitRequested={formCtx.isSubmitRequested}
              onSelect={onSelectMarkerStyle}
            />
          </div>
          <div class="border-border min-w-0 border-t xl:border-t-0 xl:border-l">
            <FormCardStyleSection
              value={selectedCardStyle}
              inputAttrs={formCtx.form.fields.data.cardStyleCode.as(
                'hidden',
                selectedCardStyle,
              )}
              {isEditing}
              isSubmitting={formCtx.submitting}
              isSubmitRequested={formCtx.isSubmitRequested}
              onSelect={onSelectCardStyle}
            />
          </div>
        </div>

        <!-- Share header and body tracks so wrapped headings keep all three panels aligned. -->
        <div
          class={`${formSectionDividerStyles} grid grid-cols-1 md:grid-rows-[auto_1fr] ${canSetParentOrganisation ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}
          data-project-details-row
        >
          {#if canSetParentOrganisation}
            <div
              class="min-w-0 md:row-span-2 md:grid md:grid-rows-subgrid md:[&>section]:contents"
            >
              <FormParentSection
                wrapTitle
                icon={MembersIcon}
                class={`${formSelectionSectionStyles} [&_article]:h-auto!`}
                title="Parent Organisation"
                subtitle="This project belongs to"
                issues={parentOrganisationIssues}
                parent={selectedParentOrganisation}
                {isEditing}
                isSubmitting={formCtx.submitting}
                isSubmitRequested={formCtx.isSubmitRequested}
                startInAddingMode={isNewProjectRef}
                onSearch={onSearchParentOrganisations}
                onReplaceParent={onReplaceParentOrganisation}
              />
            </div>
          {/if}
          <div
            class={`min-w-0 md:row-span-2 md:grid md:grid-rows-subgrid md:[&>section]:contents ${canSetParentOrganisation ? 'border-border border-t md:border-t-0 md:border-l' : ''}`}
          >
            <FormProjectLicenseSection
              title={m.field_license()}
              subtitle={m.admin__project_license_section_subtitle()}
              attributionPlaceholder={organisationAttributionFallback ||
                m.admin__project_license_attribution_placeholder()}
              license={formProjectLicense}
              choiceCards={licenseWizardChoiceCards}
              rightRows={licenseRightRows}
              leafMediaTypes={[...projectLicenseLeafMediaTypes]}
              {useCustomLicenseLabels}
              {customLicenseLabels}
              {isEditing}
              isSubmitting={formCtx.submitting}
              onApplyLicense={onApplyProjectLicense}
            />
          </div>
          <div
            class="border-border min-w-0 border-t md:row-span-2 md:grid md:grid-rows-subgrid md:border-t-0 md:border-l md:[&>section]:contents"
          >
            <FormSpecifiersFields
              icon={Type}
              subtitle="The unique code used to identify this project."
              title={m.admin__project_identifiers_title()}
              form={formCtx.form}
              fields={['code']}
              {isEditing}
              {isRequiredInPreflight}
            />
          </div>
        </div>
      </FormSurface>
    </Main.Facet>
    <Main.Facet
      isVisible={isCapabilitiesFacet && hasAnyProjectCapabilitiesConfigured}
      transition="fade"
      fillHeight={true}
      previousAction={buildFacetNavAction('capabilities', 'previous')}
      nextAction={buildFacetNavAction('capabilities', 'next')}
      class="right-0! left-0!"
      attrs={{ 'data-facet-id': 'capabilities' }}
    >
      <FormSurface class={`${resourceTabsStyles} flex min-h-0 flex-1 flex-col`}>
        {#if isCapabilitiesFacet && formProjectCapabilities.assessFieldSessions}
          <label class="grid gap-2 p-4">
            Assessment property
            <select
              class="border-border bg-panel rounded-lg border px-3 py-2"
              disabled={!isEditing}
              value={formProjectCapabilities.assessmentPropertyId ?? ''}
              onchange={event => {
                const fieldId = event.currentTarget.value
                updateFormData(projectEntityUpdaterForm, data => {
                  data.capabilities = {
                    ...normalizeProjectCapabilities(data.capabilities),
                    assessmentPropertyId: fieldId || undefined,
                  }
                  return data
                })
                revalidateAfterProgrammaticChange()
              }}
            >
              <option value="">Select a boolean property</option>
              {#each (activeCommittedProjectData?.properties ?? []).filter(
                isAssessmentProperty,
              ) as field (field.id)}
                <option value={field.id}>{field.i18n?.en?.label ?? field.key}</option>
              {/each}
            </select>
          </label>
        {/if}
        <ProjectCapabilities
          class={!isCurrentRefSettled ? 'bits-project-capabilities--transitioning' : ''}
          {capabilityIssues}
          availableCapabilityKeys={availableProjectCapabilityKeys}
          enabledCapabilityKeys={stableEnabledProjectCapabilityKeys}
          capabilityLabelByKey={stableProjectCapabilityLabelByKey}
          matrixRows={stableCapabilityMatrixRows}
          {isEditing}
          onToggleCapability={onToggleProjectCapability}
          onToggleCell={onToggleUserCapability}
        />
      </FormSurface>
    </Main.Facet>
    <Main.Facet
      isVisible={isLayersFacet}
      transition="fade"
      fillHeight={true}
      class="bits-theme right-0! left-0! min-h-0"
      previousAction={buildFacetNavAction('layers', 'previous')}
      nextAction={buildFacetNavAction('layers', 'next')}
      attrs={{ 'data-facet-id': 'layers' }}
    >
      <FormSurface class={`${resourceTabsStyles} flex min-h-0 flex-1 flex-col`}>
        <FormProjectLayersSection
          title="Layer Order"
          subtitle="Drag layers to control project order and choose which ones appear when the project is added to the map."
          items={projectLayersInSection.map(layer => ({
            id: layer.id,
            projectNameShort: currentProjectShortName,
            // Admin ordering must identify layers even when generated labels are hidden publicly.
            layerName: getI18n(
              layer,
              'name',
              adminCtx.view.getUserPreferences(),
              layer.id,
              true,
            ),
            isDefaultVisible: Boolean(layer.isDefaultVisible),
          }))}
          issues={projectLayerSectionIssues}
          {isEditing}
          isSubmitting={formCtx.submitting}
          onToggleDefault={onToggleProjectLayerDefault}
          onMove={onMoveProjectLayer}
        />
      </FormSurface>
    </Main.Facet>
    <Main.Facet
      isVisible={isFieldsFacet}
      navMode={projectFieldsInSection.length === 0 ? 'footer' : 'centered'}
      bottomClearance={320}
      transition="fade"
      class="bits-theme right-0! left-0! min-h-0"
      previousAction={buildFacetNavAction('fields', 'previous')}
      nextAction={buildFacetNavAction('fields', 'next')}
      attrs={{ 'data-facet-id': 'fields' }}
    >
      <FormSurface class={`${resourceTabsStyles} flex min-h-0 flex-1 flex-col`}>
        <!-- Empty fields fill the facet; populated fields retain trailing scroll clearance. -->
        {#if isFieldsFacet && project?.data?.id}
          <PeopleFields projectId={project.data.id} />
        {/if}
        <FormFieldsSection
          bind:localeSelection={contentLocaleSelection}
          bind:multilingual={multilingualExpanded}
          onReveal={() =>
            navigateOnAdmin(adminCtx, FirstClassResource.project, projectRef, 'fields')}
          class="shrink-0"
          icon={Type}
          keepHeader
          items={projectFieldsInSection}
          isLoading={isProjectFieldsLoading}
          title={m.admin__forms_common_fields()}
          description={m.admin__forms_common_fields_subtitle()}
          issues={fieldSectionIssues}
          actions={fieldActions}
          issueItemIds={fieldSectionIssueItemIds}
          layoutMutationVersion={fieldsLayoutMutationVersion}
          forceFlipDisabled={isProjectFieldResetInProgress}
          canEdit={canSubmitProject && isCurrentRefLoaded}
          {isEditing}
          removeMode={fieldRemoveMode}
          isVisibilityOn={showDisabledFields}
          onVisibilityToggle={nextVisible => {
            fieldsLayoutMutationVersion += 1
            showDisabledFields = nextVisible
          }}
          isItemVisible={property => isPropertyVisible(property)}
          onRemoveModeChange={value => {
            fieldRemoveMode = value
          }}
          card={{
            removeMode: fieldRemoveMode,
            locales,
            isEditing,
            isRequiredInPreflight,
            allIssues: visibleAllIssues as Array<{
              message: string
              path?: Array<string | number>
            }>,
            classifierComponents: classifierComponentTypes,
            specifierComponents: specifierComponentTypes,
            onIncreaseRank: fieldActions.increaseRank,
            onDecreaseRank: fieldActions.decreaseRank,
            onRemove: fieldActions.remove,
            onUpdateBase: updatePropertyBase,
            onUpdateI18n: updatePropertyI18n,
            onAddValue: addPropertyValue,
            onSortValuesAlphabetically: sortPropertyValuesAlphabetically,
            onRemoveValue: removePropertyValue,
            onMoveValue: movePropertyValue,
            onUpdateValue: updatePropertyValue,
            onUpdateValueI18n: updatePropertyValueI18n,
            onTranslateLocale: onTranslatePropertyLocale,
            onResetLocale: onResetPropertyLocale,
            getPropertyIndex: (propertyId, _sectionIndex) =>
              currentProjectProperties.findIndex(
                candidate => candidate.id === propertyId,
              ),
            getPropertyFields: (_propertyId, propertyIndex) =>
              getProjectPropertyFieldsForIndex(formCtx.form, propertyIndex),
            resolveCardPresentation: resolveProjectPropertyCardPresentation,
            resolveTitleHref: resolveProjectPropertyTitleHref,
            getMoveWindowSize: () => enabledProjectFieldWindowSize,
            isMoveLocked: property =>
              property.scope !== 'project' && !isPropertyEnabled(property),
            resolveSourceTag: resolveProjectPropertySourceTag,
          }}
        />
      </FormSurface>
    </Main.Facet>

    <Main.Facet
      extraScroll={320}
      isVisible={activeFacet === 'location'}
      transition="fade"
      fillHeight={true}
      previousAction={buildFacetNavAction('location', 'previous')}
      nextAction={buildFacetNavAction('location', 'next')}
      class="right-0! left-0!"
      attrs={{ 'data-facet-id': 'location' }}
    >
      <FormSurface>
        {#if project?.data?.id}
          {#if formCtx.form.fields.value().data?.featureIntentSettings !== undefined}
            <input
              {...formCtx.form.fields.data.featureIntentSettings.as(
                'hidden',
                String(formCtx.form.fields.value().data?.featureIntentSettings),
              )}
            >
          {/if}
          <FeatureIntentSettings
            bind:multilingual={multilingualExpanded}
            bind:localeSelection={contentLocaleSelection}
            draft={formCtx.form.fields.value().data?.featureIntentSettings as
              | string
              | undefined}
            revision={project?.data?.modifiedAt}
            onDraftChange={draft =>
              formCtx.form.fields.data.featureIntentSettings.set(draft)}
            scopeType="project"
            scopeId={project.data.id}
            disabled={!isEditing || formCtx.submitting}
          />
        {/if}
      </FormSurface>
    </Main.Facet>
    <Main.Facet
      isVisible={activeFacet === 'advanced'}
      transition="fade"
      fillHeight={true}
      previousAction={buildFacetNavAction('advanced', 'previous')}
      nextAction={buildFacetNavAction('advanced', 'next')}
      class="right-0! left-0!"
      attrs={{ 'data-facet-id': 'advanced' }}
    >
      <FormSurface>
        <section class="flex min-h-0 flex-col gap-6 pb-6">
          <SectionHeader
            title="New Feature Flow"
            icon={DataModelIcon}
            description="Configure feature addresses, names, descriptions and historical layers."
          />
          <div
            class="mx-6 grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,max(480px,calc((100%_-_2rem)/2))),1fr))] gap-x-8 gap-y-3"
          >
            <Card.Root
              size="md"
              class="border-border bg-foreground/4 min-h-14 rounded-lg border bg-none shadow-none before:hidden"
            >
              <label
                for="project-show-3d-address-options"
                class="flex min-w-0 flex-1 items-center px-5 py-3 text-sm font-semibold"
              >
                {m.project_show_3d_address_options()}
              </label>
              {@render settingHelp(
                m.project_show_3d_address_options(),
                m.project_3d_address_options_help(),
              )}
              <Card.Actions
                padding="md"
                bg="none"
                class="border-border/60 w-auto! min-w-0! shrink-0 border-l"
              >
                <Switch
                  id="project-show-3d-address-options"
                  checked={show3dAddressOptions(projectFlags)}
                  disabled={!isEditing || formCtx.submitting}
                  size="sm"
                  onCheckedChange={setShow3dAddressOptions}
                />
              </Card.Actions>
            </Card.Root>
            {#each [
              {
                key: 'allowFeatureDescriptions',
                label: m.feature_policy_descriptions(),
              },
              {
                key: 'locationBasedFeatureNames',
                label: m.feature_policy_location_names(),
              },
            ] as setting (setting.key)}
              <Card.Root
                size="md"
                class="border-border bg-foreground/4 min-h-14 rounded-lg border bg-none shadow-none before:hidden"
              >
                <label
                  for={`project-${setting.key}`}
                  class="flex min-w-0 flex-1 items-center px-5 py-3 text-sm font-semibold"
                  >{setting.label}</label
                >
                <Card.Actions
                  padding="md"
                  bg="none"
                  class="border-border/60 w-auto! min-w-0! shrink-0 border-l"
                >
                  <Switch
                    id={`project-${setting.key}`}
                    checked={setting.key === 'allowFeatureDescriptions'
                      ? projectFlags.allowFeatureDescriptions !== false
                      : projectFlags.locationBasedFeatureNames === true}
                    disabled={!isEditing || formCtx.submitting}
                    size="sm"
                    onCheckedChange={checked =>
                      setImagePublicationFlag(
                        setting.key as
                          | 'allowFeatureDescriptions'
                          | 'locationBasedFeatureNames',
                        checked,
                      )}
                  />
                </Card.Actions>
              </Card.Root>
            {/each}

            <Card.Root
              size="md"
              class="border-border bg-foreground/4 min-h-14 rounded-lg border bg-none shadow-none before:hidden"
            >
              <label
                for="project-historical-layers"
                class="flex min-w-0 flex-1 items-center px-5 py-3 text-sm font-semibold"
              >
                <span>{beforeStatus}<em>{historicalStatus}</em>{afterStatus}</span>
              </label>
              {@render settingHelp(
                m.project_show_historical_layers(),
                m.project_show_historical_layers_description(),
              )}
              <Card.Actions
                padding="md"
                bg="none"
                class="border-border/60 w-auto! min-w-0! shrink-0 border-l"
              >
                <Switch
                  id="project-historical-layers"
                  checked={projectFlags.showHistoricalLayers === true}
                  disabled={!isEditing || formCtx.submitting}
                  size="sm"
                  onCheckedChange={checked =>
                    setImagePublicationFlag('showHistoricalLayers', checked)}
                />
              </Card.Actions>
            </Card.Root>
          </div>
        </section>
        <section class="flex min-h-0 flex-col gap-6 pb-6">
          <SectionHeader title={m.content_languages_heading()} icon={LanguagesIcon} />
          <div class="mx-6 min-w-0">
            <div
              class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,32rem),1fr))] gap-x-8 gap-y-4"
            >
              <ContentLocaleDefaults
                organisationName={getNameForToast(
                  { data: selectedParentOrganisation },
                  'nameShort',
                )}
                {...{ scope: 'project' as const }}
                value={localeSettingsPatch.contentLocales ?? undefined}
                inheritedLocales={inheritedContentLocales.locales}
                inheritedOrigin={inheritedContentLocales.origin === 'organisation'
                  ? 'organisation'
                  : 'user-default'}
                options={localeOptions}
                disabled={!isEditing ||
                  formCtx.submitting ||
                  (Boolean(parentOrganisationIdValue) && !parentLocaleSettings.success)}
                onChange={setContentLocales}
                issues={contentLocaleFormIssues(visibleAllIssues)}
              />
              <MultilingualDefaults
                {...{ scope: 'project' as const }}
                value={localeSettingsPatch}
                inherited={parentLocaleSettings.success
                  ? parentLocaleSettings.data
                  : undefined}
                disabled={!isEditing ||
                  formCtx.submitting ||
                  (Boolean(parentOrganisationIdValue) && !parentLocaleSettings.success)}
                onChange={setMultilingualDefaults}
              />
            </div>
            <input {...getHiddenLocaleSettingsAttrs()}>
          </div>
        </section>
        {#if project?.data?.id}
          <ImageIntentSettings
            scopeType="project"
            scopeId={project.data.id}
            disabled={!isEditing || formCtx.submitting}
            resetVersion={profileResetVersion}
            onChange={onImageIntentSettingsChange}
          />
        {/if}
        {#if activeCommittedProjectData?.id}
          {#key activeCommittedProjectData.id}
            <LocationPolicyPanel
              projectId={activeCommittedProjectData.id}
              staged={stagedLocationPolicy}
              resetVersion={locationPolicyResetVersion}
              {isEditing}
              saving={formCtx.submitting}
              onChange={onLocationPolicyChange}
            />
          {/key}
        {/if}
        <section class="flex min-h-0 flex-col gap-6 pb-6">
          <SectionHeader
            title="Map display"
            icon={DataModelIcon}
            description="Control station, complex and building interior maps and MTR shops."
          />
          <div
            class="mx-6 grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,max(480px,calc((100%_-_2rem)/2))),1fr))] gap-x-8 gap-y-3"
          >
            <Card.Root
              size="md"
              class="border-border bg-foreground/4 min-h-14 rounded-lg border bg-none shadow-none before:hidden"
            >
              <label
                for="project-marker-spacing"
                class="flex min-w-0 flex-1 items-center px-5 py-3 text-sm font-semibold"
                >{m.project_marker_spacing()}</label
              >
              {@render settingHelp(
                m.project_marker_spacing(),
                m.project_marker_spacing_help(),
              )}
              <Card.Actions
                padding="md"
                bg="none"
                class="border-border/60 w-auto! min-w-0! shrink-0 border-l"
              >
                <input
                  id="project-marker-spacing"
                  type="range"
                  min="0"
                  max={MAX_MARKER_SPACING}
                  step="1"
                  value={localeSettingsPatch.markerSpacingPercent ??
                    DEFAULT_MARKER_SPACING}
                  aria-valuetext={`${localeSettingsPatch.markerSpacingPercent ?? DEFAULT_MARKER_SPACING}%`}
                  class="accent-primary w-24 sm:w-32"
                  disabled={!isEditing || formCtx.submitting}
                  oninput={event => setMarkerSpacing(event.currentTarget.valueAsNumber)}
                >
                <output
                  for="project-marker-spacing"
                  class="w-10 text-right text-sm tabular-nums"
                  >{localeSettingsPatch.markerSpacingPercent ??
                    DEFAULT_MARKER_SPACING}%</output
                >
              </Card.Actions>
            </Card.Root>
            {#each [
              {
                key: 'showMtrStations' as const,
                label: 'Show MTR stations',
                help: 'Show station outlines and indoor-map entry points. On by default.',
              },
              {
                key: 'showComplexInteriorMaps' as const,
                label: 'Show complex interior maps',
                help: 'Show complex outlines and indoor-map entry points when available. On by default.',
              },
              {
                key: 'showBuildingInteriorMaps' as const,
                label: 'Show building interior maps',
                help: 'Show building outlines and indoor-map entry points when available. On by default.',
              },
              {
                key: 'onlyFeaturedMtrShops' as const,
                label: 'Only show featured MTR shops',
                help: 'Show shop names and branding only for Features in the selected project layers. Keep station floors and facilities visible.',
              },
            ] as setting (setting.key)}
              <Card.Root
                size="md"
                class="border-border bg-foreground/4 min-h-14 rounded-lg border bg-none shadow-none before:hidden"
              >
                <label
                  for={`project-${setting.key}`}
                  class="flex min-w-0 flex-1 items-center px-5 py-3 text-sm font-semibold"
                  >{setting.label}</label
                >
                {@render settingHelp(setting.label, setting.help)}
                <Card.Actions
                  padding="md"
                  bg="none"
                  class="border-border/60 w-auto! min-w-0! shrink-0 border-l"
                >
                  <Switch
                    id={`project-${setting.key}`}
                    checked={setting.key === 'onlyFeaturedMtrShops'
                      ? projectFlags[setting.key] === true
                      : projectFlags[setting.key] !== false}
                    disabled={!isEditing || formCtx.submitting}
                    size="sm"
                    onCheckedChange={checked =>
                      setImagePublicationFlag(setting.key, checked)}
                  />
                </Card.Actions>
              </Card.Root>
            {/each}
          </div>
        </section>
      </FormSurface>
    </Main.Facet>
    <div class="hidden" aria-hidden="true">
      <!-- Parent identity is required even when this actor cannot move the project. -->
      {#if hiddenParentOrganisationInputAttrs}
        <input {...hiddenParentOrganisationInputAttrs}>
      {/if}
      {#if stagedLocationPolicy}
        <input {...getHiddenLocationPolicyAttrs()}>
      {/if}
      <input {...getHiddenProjectFlagsAttrs()}>
      <input
        {...formCtx.form.fields.data.useAllInOrgContext.as(
          'hidden',
          useAllInOrgContext ? 'true' : 'false',
        )}
      >
      {#if hasLicenseChanges}
        <input {...getHiddenProjectLicenseAttrs()}>
        <input {...formCtx.form.fields.meta.licenseTouched.as('hidden', true)}>
      {/if}
      {#each hiddenProjectLayerInputAttrs as inputAttrs, index (index)}
        <input {...inputAttrs}>
      {/each}
      {#if formProjectCapabilities.assessmentPropertyId}
        <input
          {...formCtx.form.fields.data.capabilities.assessmentPropertyId.as(
            'hidden',
            formProjectCapabilities.assessmentPropertyId,
          )}
        >
      {/if}
      {#each hiddenProjectCapabilityInputAttrs as inputAttrs, index (index)}
        <input {...inputAttrs}>
      {/each}
      {#each hiddenUserRoleCapabilityInputAttrs as inputAttrs, index (index)}
        <input {...inputAttrs}>
      {/each}
    </div>
  </Main.Form>
  <Main.Facet
    isVisible={isImagesFacet}
    transition="fade"
    fillHeight={true}
    edgeToEdge={true}
    contentClass="h-full overflow-hidden"
    attrs={{ 'data-facet-id': 'images' }}
  >
    <FormSurface class="mb-0! flex h-full min-h-0 flex-col">
      <SectionHeader
        icon={ImageIcon}
        title={m.admin__forms_project_image_title()}
        description={m.admin__forms_project_image_description()}
        class="shrink-0"
      />
      <div class="min-h-0 flex-1">
        {#if imageProviderProps.isValid}
          <ImageProvider model={imageProviderModel}>
            <ResourceViewer
              workspace
              canEditPresentationMode={canEditImagePresentationMode}
              canEditDropzone={canEditImageDropzone}
              {onPresentationModeCommitted}
            />
          </ImageProvider>
        {:else}
          <div
            class="text-base-content/65 flex h-full w-full items-center justify-center p-6 text-center text-sm"
          >
            {m.admin__forms_project_image_save_hint()}
          </div>
        {/if}
      </div>
    </FormSurface>
  </Main.Facet>
  <Main.Facet
    isVisible={activeFacet === 'features'}
    transition="fade"
    fillHeight={true}
    edgeToEdge={true}
    contentClass="h-full overflow-hidden"
    attrs={{ 'data-facet-id': 'features' }}
  >
    {#if activeFacet === 'features' && project?.data?.id}
      {#key project.data.id}
        {@const deferredResourceId = project.data!.id}
        <Deferred
          load={() =>
            import(
              '#lib/bits/patterns/resource/adminFeatureIndex/ScopedFeatureIndex.svelte'
            )}
        >
          {#snippet pending()}
            <ScopedFeatureIndexSkeleton />
          {/snippet}
          {#snippet children(module)}
            <module.default
              embedded
              resourceType="project"
              resourceId={deferredResourceId}
            />
          {/snippet}
        </Deferred>
      {/key}
    {/if}
  </Main.Facet>
  <Main.Facet
    isVisible={activeFacet === 'updates' && canEditProject}
    class="right-0! left-0!"
    attrs={{ 'data-facet-id': 'updates' }}
  >
    {#if activeFacet === 'updates' &&
      canEditProject &&
      isCurrentRefLoaded &&
      optimisticProjectData?.id}
      {#key `${optimisticProjectData.id}:${optimisticProjectData.modifiedAt}:${adminCtx.view.account.user?.id}`}
        <Deferred
          load={() =>
            import('#lib/bits/patterns/revisionHistory/AdminResourceHistory.svelte')}
        >
          {#snippet pending()}
            <HistorySkeleton />
          {/snippet}
          {#snippet children(module)}
            <module.default resource="project" resourceId={optimisticProjectData.id} />
          {/snippet}
        </Deferred>
      {/key}
    {/if}
  </Main.Facet>
</Main.Root>

{#if pendingPublishId && pendingPublishId === project?.data?.id}
  <PublishChildrenDialog
    resourceType="project"
    onChoice={choice => onPublishToggle(choice)}
    onCancel={() => {
      pendingPublishId = null
    }}
  />
{/if}

{#if pendingPreviewId && pendingPreviewId === project?.data?.id}
  <PublishChildrenDialog
    resourceType="project"
    mode="preview"
    onChoice={choice => onPreview(choice)}
    onCancel={() => {
      pendingPreviewId = null
    }}
  />
{/if}

{#if pendingImagePublicationId && pendingImagePublicationId === project?.data?.id}
  <PublishUnclassifiedImagesDialog
    scopeType="project"
    scopeId={pendingImagePublicationId}
    onDone={() => (pendingImagePublicationId = null)}
  />
{/if}
