<script lang="ts">
// HUB TRANSLATION REVIEW
import { setContext } from 'svelte'
import { hubTranslationReviewKey } from '#lib/forms/translationSource.js'
setContext(hubTranslationReviewKey, true)
import FeatureIntentSettings from '#lib/bits/patterns/forms/featureIntent/FeatureIntentSettings.svelte'
// LOADING PRESENTATION
import ResourceFormSkeleton from '#lib/bits/patterns/forms/formSkeleton/ResourceFormSkeleton.svelte'
// DEFERRED FACETS
import Deferred from '#lib/bits/custom/deferred/Deferred.svelte'
// IMAGE INTENTS
import ImageIntentSettings from '#lib/bits/patterns/images/ImageIntentSettings.svelte'
// COMPONENTS

// ROLE HIERARCHY
import { isOrganisationStaffRole } from '#lib/roles/organisation.js'
// COMPONENTS
import HubPoliciesHeader from '#lib/bits/patterns/forms/formI18nSection/components/HubPoliciesHeader.svelte'
// SVELTE
import { page } from '$app/state'
import { tick, untrack } from 'svelte'
// I18N
import { m } from '#lib/i18n.js'
import { normalizeContentLocales } from '#lib/content-locales/model.js'
import { getI18n, getLocaleKey, getLocaleOrder } from '#lib/i18n.js'
// TOAST
import { toast } from 'svelte-sonner'
import { renderMarkdown as renderPolicyMarkdown } from '#lib/services/markdown.js'
// SERVICES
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
  getUserRoleHiddenInputAttrs,
  getRoleFieldNameByUserId,
  isFormLevelIssue,
  prepareSubmitPayloadMeta,
  revalidateAfterSubmitAttempt,
  removeUserRoleSelection,
  resolveOptimisticHeaderStatus,
  resolveFacetTabsWithIssues,
  syncAdminFacetFromHash,
  toIssueMessage,
  updateFormData,
  updateUserRoleSelection,
} from '#lib/client/services/form.js'
import {
  getHubOrganisationHiddenInputAttrs,
  getHubLayerDefaultHiddenInputAttrs,
  getHubSubmitUpdates,
  overrideHubEntityBoolean,
  overrideHubListItemBoolean,
  toHubFormInput,
} from '#lib/client/services/hub.js'
import {
  createDefaultHubPrivacyPolicy,
  createDefaultHubTermsOfService,
} from '#lib/services/policy.js'
import {
  normalizePropertiesForSubmit,
  toStableSignature,
} from '#lib/client/services/project.js'
import {
  addProjectPropertyForType,
  addProjectPropertyValue,
  changeProjectPropertyRankUnified,
  getCurrentProjectProperties,
  getProjectPropertyFieldsForIndex,
  getPropertyFormIssues,
  removeProjectProperty,
  removeProjectPropertyValue,
  reorderProjectPropertyValue,
  resetProjectPropertyLocale,
  scrollWithMovedProperty,
  stopEvent,
  sortProjectPropertyValuesAlphabetically,
  translateProjectPropertyLocale,
  updateProjectPropertyValue,
  updateProjectPropertyBase,
  updateProjectPropertyI18n,
  updateProjectPropertyValueI18n,
} from '#lib/client/services/property.js'
import { setHubImagePresentationMode } from '#lib/client/services/image.js'
// CONTEXT
import { getAdminCtx } from '#lib/context/admin.svelte.js'
import { getHeaderCtrl } from '#lib/context/header.svelte.js'
// REMOTE
import {
  archiveHub,
  getHub,
  getHubs,
  hubForm,
  publishHub,
} from '#lib/api/hub.remote.js'
import { getLayers } from '#lib/api/layer.remote.js'
import {
  toHubAuthActor,
  resolveHubActionPermissions,
} from '#lib/api/services/authz/hubPolicy.js'
import { getOrganisations } from '#lib/api/organisation.remote.js'
// SCHEMA
import { HubPreflightFormData } from '#lib/db/zod/schema/hub.form.js'
// CONFIG
import { NEW_REF, NEW_TITLE } from '#lib/constants.js'
// PROFILE
import type { LocaleSelection } from '#lib/bits/custom/localeControls/localeControls.types.js'
import FormI18nDescriptorProfile from '#lib/bits/patterns/forms/formI18nSection/FormI18nDescriptorProfile.svelte'
import { translateContentField } from '#lib/api/translation.remote.js'
// BITS COMPONENTS
import FormFieldsSection from '#lib/bits/patterns/forms/formFieldsSection/FormFieldsSection.svelte'
import FormHubLayersSection from '#lib/bits/patterns/forms/formHubLayersSection/FormHubLayersSection.svelte'
import FormHubSpecifiersFields from '#lib/bits/patterns/forms/formI18nSection/components/FormHubSpecifiersFields.svelte'
import FormHubSubscriptionSection from '#lib/bits/patterns/forms/formI18nSection/components/FormHubSubscriptionSection.svelte'
import FormOrganisationsSection from '#lib/bits/patterns/forms/formOrganisationsSection/FormOrganisationsSection.svelte'
import FormUserRolesSection from '#lib/bits/patterns/forms/formUserRolesSection/FormUserRolesSection.svelte'
import * as Main from '#lib/bits/custom/main/index.js'
import ResourceViewer from '#lib/bits/patterns/images/ResourceViewer.svelte'
import SectionHeader from '#lib/bits/custom/form/SectionHeader.svelte'
import HubPolicyDocumentBody from '#lib/bits/patterns/policies/hubPolicyDialog/components/HubPolicyDocumentBody.svelte'
import FormSurface from '#lib/bits/patterns/forms/formSurface/FormSurface.svelte'
import {
  formSectionDividerStyles,
  formSelectionSectionStyles,
} from '#lib/bits/patterns/forms/formSurface/formSurface.styles.js'
import { resourceTabsStyles } from '#lib/bits/patterns/forms/formSurface/resourceTabs.styles.js'
import { SectionHeaderPrimitive } from '#lib/bits/custom/form/index.js'
import type { HubOrganisationItem } from '#lib/bits/patterns/forms/formOrganisationsSection/formOrganisationsSection.types.js'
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
import type { HubFacet } from '#lib/navigation/index.js'
// UTILS
import { createSchemaRequiredInferer } from '#lib/utils/form-schema.js'
// ICONS
import Blend from 'virtual:icons/proicons/shape-intersect'
import AdminIcon from 'virtual:icons/proicons/shield'
import ImageIcon from 'virtual:icons/proicons/photo'
import HubIcon from 'virtual:icons/proicons/building-multiple'
import Type from 'virtual:icons/proicons/text'
// ENUMS
import {
  classifierComponentTypes,
  FirstClassResource,
  HubRoleType,
  HubSubscriptionService,
  ImageContextResource,
  specifierComponentTypes,
} from '#lib/enums.js'
// BITS COMPONENTS
import HistorySkeleton from '#lib/bits/patterns/revisionHistory/HistorySkeleton.svelte'
// TYPES
import type { Id, UserRoleDisco } from '#lib/types.js'
import type { User } from '#lib/db/zod/schema/user.types.js'
import type {
  UserRoleFieldNameResolverForm,
  HubOrganisationFieldNameResolverForm,
  FormDataUpdaterForm,
} from '#lib/client/services/form.types.js'
import type { HeaderTransitionSnapshot } from '#lib/client/services/formHeader.types.js'
import type { HubSubscriptionPlacement } from '#lib/api/services/hub.types.js'
import type { ImageCtxEnvelope } from '#lib/db/zod/schema/image.types.js'
import type {
  Property,
  PropertyTranslationOrigin,
} from '#lib/db/zod/schema/property.types.js'
import type {
  Hub,
  HubFormInput,
  HubGetState,
  HubRoleUser,
} from '#lib/db/zod/schema/hub.types.js'
import type { LayerCardProfile } from '#lib/db/zod/schema/layer.types.js'
// TYPES
import type { ImagePresentation } from '#lib/images/presentation.js'

// § Context

const adminCtx = getAdminCtx()
const headerCtrl = getHeaderCtrl()

// § Config

const facetTabs = getAdminFacetTabsForResource(FirstClassResource.hub)
const resolvedFacetTabs = $derived.by(() => {
  const tabs = isNewHubRef
    ? getAdminFacetTabsForResource(FirstClassResource.hub, { coreOnly: true })
    : new Map(facetTabs)
  if (!canEditHub) tabs.delete('updates')
  return tabs
})

const editorCtrl = getEditorCtrl({
  headerCtrl,
  icon: HubIcon,
  facetTabs,
})

// § Config - Derived

const hubRef = $derived(page.params.hub as string)
const locales = $derived(getLocaleOrder(getLocaleKey()))
const activeFacet = $derived(
  adminCtx.activeFacet === false ? 'core' : adminCtx.activeFacet,
)
const cachedHubForRef = $derived(
  adminCtx.view.getResourceByRefSync(FirstClassResource.hub, hubRef) as Hub | undefined,
)
const cachedHubState = $derived(
  cachedHubForRef ? ({ data: cachedHubForRef } as HubGetState) : null,
)

// § State - Elements

let contentsElement: HTMLFormElement | undefined = $state()
let lastSyncedFacetHash = $state('')

// § State - State

let lastHeaderKey = $state('')
let lastFormActionsSignature = $state('')
let suppressFormLevelIssues = $state(false)
let fieldsLayoutMutationVersion = $state(0)
let selectedUsersById = $state<Record<string, User>>({})
let selectedOrganisationsById = $state<Record<string, HubOrganisationItem>>({})
let hasAutoEnteredEditForNew = $state(false)
let settledHubRef = $state<string | null>(null)
let availableHubLayers = $state<LayerCardProfile[]>([])
let hubLayerRequestId = $state(0)
let lastHubLayerOrganisationKey = $state('')
let optimisticHeaderState = $state<HeaderTransitionSnapshot>({
  canEdit: true,
  canPublish: true,
  showDeleteAction: true,
  showPublishAction: true,
  isPublished: false,
  isDeleted: false,
  facets: [],
})

// § State - Data

let hub: HubGetState = $state(null)
let committedHub: HubGetState = $state(null)

const commitHubState = (value: HubGetState): void => {
  committedHub = value
  hub = value
}

const commitSettledHubState = (value: HubGetState): void => {
  commitHubState(value)
  settledHubRef = value?.data?.code ?? null
}

// § Derived State - Flags

const isCoreFacet = $derived(activeFacet === 'core')
const isLayersFacet = $derived(activeFacet === 'layers')
const isFieldsFacet = $derived(activeFacet === 'fields')
const isPoliciesFacet = $derived(activeFacet === 'policies')
const isImagesFacet = $derived(activeFacet === 'images')
const isEditing = $derived(headerCtrl.state.isEditing)
const isNewHubRef = $derived(hubRef === NEW_REF)
const isCoreHub = $derived.by(() => hub?.data?.code === 'core' || hubRef === 'core')

const isCurrentRefLoaded = $derived.by(() => {
  if (isNewHubRef) return true
  return guardRefDesync(hub, committedHub, hubRef)
})
const isCurrentRefSettled = $derived(isNewHubRef || settledHubRef === hubRef)
const optimisticHubData = $derived.by(() =>
  isCurrentRefLoaded ? hub?.data : cachedHubForRef,
)

// § Form

type HubOrganisationSelection = NonNullable<
  HubFormInput['data']['organisations']
>[number]
type HubLayerDefaultSelection = NonNullable<
  HubFormInput['data']['layerDefaults']
>[number]

const configuredHubForm = configureForm<HubFormInput>(() => ({
  form: hubForm,
  onsubmit: (({ data }: { data: HubFormInput }) => {
    const submittedPayload = prepareSubmitPayloadMeta(data, {
      defaultMode: isNewHubRef ? 'create' : 'update',
      resolveUpdateId: () => hub?.data?.id ?? committedHub?.data?.id ?? '',
    })
    if (isNewHubRef) {
      submittedPayload.meta.mode = 'create'
      delete submittedPayload.meta.id
      delete (submittedPayload.meta as { updatedAt?: unknown }).updatedAt
    }

    const baselineFormInput = toHubFormInput(committedHub?.data)
    const currentFormSnapshot = formCtx.form.fields.value() as HubFormInput

    applyChangedRelationField({
      data: submittedPayload.data,
      key: 'properties',
      submittedValue: submittedPayload.data.properties,
      currentValue: currentFormSnapshot.data?.properties,
      baselineValue: baselineFormInput.data?.properties ?? [],
      toEffective: ({ submittedValue, currentValue }) => {
        const raw =
          submittedValue ?? currentValue ?? baselineFormInput.data?.properties ?? []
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
      key: 'layerDefaults',
      submittedValue: submittedPayload.data.layerDefaults,
      currentValue: currentFormSnapshot.data?.layerDefaults,
      baselineValue: baselineFormInput.data?.layerDefaults ?? [],
      toEffective: ({ submittedValue, currentValue }) => {
        const raw =
          submittedValue ?? currentValue ?? baselineFormInput.data?.layerDefaults ?? []
        if (!Array.isArray(raw)) return []
        return raw
          .map(item => ({
            hubId: typeof item?.hubId === 'string' ? item.hubId : '',
            layerId: typeof item?.layerId === 'string' ? item.layerId : '',
            isDefaultVisible: Boolean(item?.isDefaultVisible),
          }))
          .filter(item => item.hubId && item.layerId)
      },
      toComparableEffective: value =>
        (Array.isArray(value) ? value : []).map(item => ({
          layerId: item.layerId,
          isDefaultVisible: Boolean(item.isDefaultVisible),
        })),
      toComparableBaseline: value =>
        (Array.isArray(value) ? value : []).map(item => ({
          layerId: item.layerId,
          isDefaultVisible: Boolean(item.isDefaultVisible),
        })),
      toSignature: toStableSignature,
    })

    return submittedPayload as typeof data
  }) as never,
  ...createResourceFormConfig<HubFormInput>({
    formEl: contentsElement,
    key: hubRef,
    schema: HubPreflightFormData,
    data: toHubFormInput(committedHub?.data),
    submitUpdates: async () =>
      getHubSubmitUpdates({
        hubId: hub?.data?.id,
        entityQuery: getHub({
          ref: hubRef,
          refKey: 'code',
          meta: { ...adminCtx.view.resources.queryMeta, profile: 'admin' },
        }),
        listQuery: getHubs({
          conditions: adminCtx.view.isSuperAdmin()
            ? { isArchived: null, isPublished: null }
            : { isArchived: false, isPublished: null },
          meta: { ...adminCtx.view.resources.queryMeta, profile: 'card' },
        }),
      }),
    adminCtx,
    headerCtrl,
    resourceType: FirstClassResource.hub,
    getEntity: () => hub,
    refreshResource: async ({ data, shouldRedirect }) => {
      const submittedCode = data.data?.code?.trim() ?? ''
      const refreshed = await refreshHub(shouldRedirect ? submittedCode : undefined)
      commitSettledHubState(refreshed)
      profileResetVersion += 1
      window.dispatchEvent(new CustomEvent('refreshImages'))
      if (refreshed?.data) {
        formCtx.form.fields.set(toHubFormInput(refreshed.data))
      }
    },
  }),
}))

const formCtx = $derived(configuredHubForm())
const isRequiredInPreflight = createSchemaRequiredInferer(HubPreflightFormData)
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

const visibleAllIssues = $derived.by((): unknown[] =>
  suppressFormLevelIssues ? [] : (formCtx.allIssues ?? []),
)

const formLevelIssues = $derived.by((): string[] => {
  const messages = visibleAllIssues
    .filter(issue => isFormLevelIssue(issue))
    .map(toIssueMessage)
    .filter((message: string | null): message is string => Boolean(message))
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
    .filter((message: string | null): message is string => Boolean(message))
  return Array.from(new Set(messages))
})

const organisationSectionIssues = $derived.by((): string[] => {
  const messages = visibleAllIssues
    .filter(issue => {
      if (!issue || typeof issue !== 'object' || !('path' in issue)) return false
      const path = (issue as { path?: unknown }).path
      return Array.isArray(path) && path[0] === 'data' && path[1] === 'organisations'
    })
    .map(toIssueMessage)
    .filter((message: string | null): message is string => Boolean(message))
  return Array.from(new Set(messages))
})

const hubLayerSectionIssues = $derived.by((): string[] => {
  const messages = visibleAllIssues
    .filter(issue => {
      if (!issue || typeof issue !== 'object' || !('path' in issue)) return false
      const path = (issue as { path?: unknown }).path
      return Array.isArray(path) && path[0] === 'data' && path[1] === 'layerDefaults'
    })
    .map(toIssueMessage)
    .filter((message: string | null): message is string => Boolean(message))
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

// GLOBAL PROPERTIES

const hubEntityUpdaterForm = $derived(
  formCtx.form as unknown as FormDataUpdaterForm<HubFormInput['data']>,
)
const hubPropertyFormAdapter = $derived(
  formCtx.form as unknown as FormDataUpdaterForm<{ properties?: Property[] }>,
)

function createPropertyActions(getCount: () => number) {
  return {
    add: (event: Event): void => {
      stopEvent(event)
      if (!headerCtrl.state.isEditing && canSubmitHub) {
        headerCtrl.setEditing(true)
      }
      addProjectPropertyForType(
        hubPropertyFormAdapter,
        'classifier',
        '',
        classifierComponentTypes,
        specifierComponentTypes,
        {
          projectId: null,
          hubId: hub?.data?.id ?? null,
          scope: 'hub',
          isDefaultEnabled: false,
        },
      )
      revalidateAfterProgrammaticChange()
    },
    remove: (event: Event, propertyId: Id): void => {
      stopEvent(event)
      removeProjectProperty(hubPropertyFormAdapter, propertyId)
      if (getCount() <= 1) fieldRemoveMode = false
      revalidateAfterProgrammaticChange()
    },
    increaseRank: async (event: Event, propertyId: Id): Promise<void> => {
      stopEvent(event)
      await scrollWithMovedProperty(
        propertyId,
        () => {
          changeProjectPropertyRankUnified(hubPropertyFormAdapter, propertyId, 'up')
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
          changeProjectPropertyRankUnified(hubPropertyFormAdapter, propertyId, 'down')
        },
        async () => {
          await tick()
          await new Promise(resolve => requestAnimationFrame(() => resolve(undefined)))
        },
      )
      revalidateAfterProgrammaticChange()
    },
  }
}

let fieldRemoveMode = $state(false)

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
  updateProjectPropertyBase(hubPropertyFormAdapter, propertyId, key, value)
  revalidateAfterProgrammaticChange()
}

const updatePropertyI18n = (
  propertyId: Id,
  locale: string,
  key: 'label' | 'placeholder' | 'labelGen' | 'placeholderGen',
  value: string | boolean,
): void => {
  updateProjectPropertyI18n(hubPropertyFormAdapter, propertyId, locale, key, value)
  revalidateAfterProgrammaticChange()
}

const addPropertyValue = (propertyId: Id): void => {
  addProjectPropertyValue(hubPropertyFormAdapter, propertyId)
  revalidateAfterProgrammaticChange()
}

/**
 * Sorts options by the selected locale and revalidates the current form.
 * @param propertyId - Property whose options should be sorted.
 * @param locale - Locale supplying the option labels.
 * @returns Nothing; updates option ranks in the form.
 */
const sortPropertyValuesAlphabetically = (propertyId: Id, locale: string): void => {
  sortProjectPropertyValuesAlphabetically(hubPropertyFormAdapter, propertyId, locale)
  revalidateAfterProgrammaticChange()
}

const removePropertyValue = (propertyId: Id, valueId: Id): void => {
  removeProjectPropertyValue(hubPropertyFormAdapter, propertyId, valueId)
  revalidateAfterProgrammaticChange()
}

const movePropertyValue = (propertyId: Id, valueId: Id, targetIndex: number): void => {
  reorderProjectPropertyValue(hubPropertyFormAdapter, propertyId, valueId, targetIndex)
  revalidateAfterProgrammaticChange()
}

const updatePropertyValueI18n = (
  propertyId: Id,
  valueId: Id,
  locale: string,
  key: 'value',
  value: string,
): void => {
  updateProjectPropertyValueI18n(
    hubPropertyFormAdapter,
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
  updateProjectPropertyValue(hubPropertyFormAdapter, propertyId, valueId, key, value)
  revalidateAfterProgrammaticChange()
}

/** Translate missing property content within an optional field or option scope.
 * @param propertyId Definition being edited.
 * @param sourceLocale Source content language.
 * @param targetLocale Target content language.
 * @param origin Optional text field or stable option identity.
 * @returns Whether translations were applied to the form.
 * @remarks Revalidates after successful translation while preserving unrelated cells.
 */
const onTranslatePropertyLocale = async (
  propertyId: Id,
  sourceLocale: string,
  targetLocale: string,
  origin?: PropertyTranslationOrigin,
): Promise<boolean> => {
  const translated = await translateProjectPropertyLocale(
    hubPropertyFormAdapter,
    propertyId,
    sourceLocale,
    targetLocale,
    origin,
  )
  if (translated) revalidateAfterProgrammaticChange()
  return translated
}

const onResetPropertyLocale = (propertyId: Id, targetLocale: string): void => {
  resetProjectPropertyLocale(hubPropertyFormAdapter, propertyId, targetLocale)
  revalidateAfterProgrammaticChange()
}

const hubFieldsInSection = $derived(
  [...getCurrentProjectProperties(hubPropertyFormAdapter)].sort(
    (left, right) => (left.rank ?? 0) - (right.rank ?? 0),
  ),
)

const fieldActions = createPropertyActions(() => hubFieldsInSection.length)

const propertyFormIssues = $derived.by(
  (): Array<{ message: string; path?: Array<string | number> }> =>
    getPropertyFormIssues(visibleAllIssues),
)

const fieldSectionIssues = $derived.by(() => {
  const messages = propertyFormIssues.map(issue => issue.message).filter(Boolean)
  return Array.from(new Set(messages))
})

const fieldSectionIssueItemIds = $derived.by(() => {
  const properties = getCurrentProjectProperties(hubPropertyFormAdapter)
  return Array.from(
    new Set(
      propertyFormIssues
        .map(issue => {
          const path = issue.path
          if (!Array.isArray(path)) return null
          const index = path[2]
          if (typeof index !== 'number') return null
          return properties[index]?.id ?? null
        })
        .filter((id): id is Id => Boolean(id)),
    ),
  )
})

function resolveHubPropertyTypeTag(property: Property): {
  label?: string
  title?: string
  tone: 'global' | 'hub' | 'org' | 'project'
  iconComponent?: typeof Blend
} {
  return property.type === 'classifier'
    ? {
        tone: 'hub',
        title: m.admin__forms_common_categorical_field(),
        iconComponent: Blend,
      }
    : {
        tone: 'hub',
        title: m.admin__forms_common_free_form_field(),
        iconComponent: Type,
      }
}

// USER ROLES

const formUserRoleValues = $derived(
  (formCtx.form.fields.value().data?.userRoles ?? []) as Array<{
    userId: string
    role: string
  }>,
)
const userRoleResolverForm = $derived(
  formCtx.form as unknown as UserRoleFieldNameResolverForm,
)
const userRoleUpdaterForm = $derived(
  formCtx.form as unknown as FormDataUpdaterForm<{
    userRoles?: Array<{ userId: string; role: string }>
  }>,
)
const roleFieldNameByUserId = $derived(getRoleFieldNameByUserId(userRoleResolverForm))
const hiddenUserIdInputAttrs = $derived(
  getUserRoleHiddenInputAttrs(userRoleResolverForm, formUserRoleValues),
)

const hubUserRoles = $derived.by(() => {
  const baseRoles = (hub?.data?.userRoles ?? []) as HubRoleUser[]
  const roleByUserId = new Map(formUserRoleValues.map(role => [role.userId, role.role]))

  return formUserRoleValues.flatMap(formUserRole => {
    const baseRole = baseRoles.find(userRole => userRole.userId === formUserRole.userId)
    if (baseRole) {
      return [
        { ...baseRole, role: roleByUserId.get(formUserRole.userId) ?? baseRole.role },
      ]
    }

    const selectedUser = selectedUsersById[formUserRole.userId]
    if (!selectedUser) return []

    return [
      {
        hubId: hub?.data?.id ?? '',
        userId: formUserRole.userId,
        role: formUserRole.role as HubRoleUser['role'],
        user: {
          id: selectedUser.id,
          name: selectedUser.name,
          username: selectedUser.username,
          displayUsername: selectedUser.displayUsername,
          image: selectedUser.image,
          attribution: selectedUser.attribution,
        },
      } as HubRoleUser,
    ]
  })
})

// ORGANISATIONS

const formOrganisationValues = $derived(
  (formCtx.form.fields.value().data?.organisations ?? []) as Array<{
    organisationId: string
    isCoreInclusive: boolean
    isHubExclusive: boolean
  }>,
)
const formLayerDefaultValues = $derived(
  (formCtx.form.fields.value().data?.layerDefaults ?? []) as Array<{
    hubId: string
    layerId: string
    isDefaultVisible: boolean
  }>,
)
const formSubscriptionPlacement = $derived(
  (formCtx.form.fields.value().data?.subscriptionPlacement ?? {
    hubPanel: false,
    topBar: false,
    menu: true,
  }) as HubSubscriptionPlacement,
)
const organisationResolverForm = $derived(
  formCtx.form as unknown as HubOrganisationFieldNameResolverForm,
)
const hiddenOrganisationInputAttrs = $derived(
  getHubOrganisationHiddenInputAttrs(organisationResolverForm, formOrganisationValues),
)
const hiddenLayerDefaultInputAttrs = $derived(
  getHubLayerDefaultHiddenInputAttrs(
    formCtx.form,
    formLayerDefaultValues.map(item => ({
      hubId: item.hubId,
      layerId: item.layerId,
      isDefaultVisible: item.isDefaultVisible,
    })),
  ),
)

const hubOrganisations = $derived.by(() => {
  const baseById = new Map(
    (hub?.data?.organisations ?? []).map(org => [org.id, org] as const),
  )

  return formOrganisationValues.flatMap<HubOrganisationItem>(selection => {
    const baseOrganisation = baseById.get(selection.organisationId)
    if (baseOrganisation) {
      return [
        {
          ...baseOrganisation,
          isCoreInclusive: selection.isCoreInclusive,
          isHubExclusive: selection.isHubExclusive,
        },
      ]
    }

    const selectedOrganisation = selectedOrganisationsById[selection.organisationId]
    if (!selectedOrganisation) return []

    return [
      {
        ...selectedOrganisation,
        hubId: hub?.data?.id ?? null,
        isCoreInclusive: selection.isCoreInclusive,
        isHubExclusive: selection.isHubExclusive,
      },
    ]
  })
})

const hubLayerItems = $derived.by(() => {
  const localeKey = getLocaleKey()
  const selectedOrganisationIds = new Set(
    formOrganisationValues.map(item => item.organisationId),
  )
  const defaultByLayerId = new Map(
    formLayerDefaultValues.map(item => [item.layerId, item.isDefaultVisible]),
  )

  return availableHubLayers
    .filter(
      layer =>
        !layer.isArchived &&
        (isCoreHub || selectedOrganisationIds.has(layer.organisationId)),
    )
    .map(layer => {
      const project = adminCtx.view.getResourceByIdSync(
        FirstClassResource.project,
        layer.projectId,
      )
      const organisation = adminCtx.view.getResourceByIdSync(
        FirstClassResource.organisation,
        layer.organisationId,
      )
      return {
        id: layer.id,
        organisationId: layer.organisationId,
        organisationName:
          getI18n(organisation, 'name', adminCtx.view.getUserPreferences()) ??
          organisation?.code ??
          layer.organisationId,
        projectNameShort: project?.i18n?.[localeKey]?.nameShort ?? project?.code ?? '-',
        layerName: layer.i18n?.[localeKey]?.name ?? layer.id,
        isDefaultVisible: Boolean(defaultByLayerId.get(layer.id)),
      }
    })
    .sort((left, right) =>
      `${left.projectNameShort} ${left.layerName}`.localeCompare(
        `${right.projectNameShort} ${right.layerName}`,
      ),
    )
})

$effect(() => {
  const organisationIds = isCoreHub
    ? []
    : Array.from(
        new Set(
          formOrganisationValues.map(item => item.organisationId).filter(Boolean),
        ),
      ).sort()
  const organisationKey = organisationIds.join('|')
  const isSuperAdmin = adminCtx.view.isSuperAdmin()
  const requestKey = `${isCoreHub ? 'core' : 'scoped'}:${isSuperAdmin ? 'super' : 'admin'}:${organisationKey}`

  if (lastHubLayerOrganisationKey === requestKey) return
  lastHubLayerOrganisationKey = requestKey

  if (!isCoreHub && organisationIds.length === 0) {
    if (availableHubLayers.length > 0) {
      availableHubLayers = []
    }
    hubLayerRequestId += 1
    return
  }

  const currentRequestId = ++hubLayerRequestId

  void untrack(() =>
    getLayers({
      conditions: isSuperAdmin
        ? { isArchived: null, isPublished: null }
        : { isArchived: false, isPublished: null },
      prisms: isCoreHub ? undefined : { organisation: organisationIds },
      meta: { ...adminCtx.view.resources.queryMeta, profile: 'card' },
    })
      .then(result => {
        if (currentRequestId !== hubLayerRequestId) return
        availableHubLayers = Array.isArray(result?.data) ? result.data : []
      })
      .catch(() => {
        if (currentRequestId !== hubLayerRequestId) return
        availableHubLayers = []
      }),
  )
})

// IMAGE

const optimisticHubImage = $derived(
  (optimisticHubData?.image ?? null) as ImageCtxEnvelope | null,
)
const imageProviderProps = $derived.by(() => {
  const hubData = optimisticHubData
  const isValid = Boolean(hubData?.id)

  return {
    isAdminMode: true,
    isValid,
    image: isValid ? optimisticHubImage : undefined,
    context: isValid
      ? {
          ctxType: ImageContextResource.hub,
          ctxId: hubData?.id,
          hub: hubData ?? undefined,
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
const currentActor = $derived(toHubAuthActor(currentUser))
const hubPermissions = $derived.by(() =>
  resolveHubActionPermissions(
    currentActor,
    hub?.data
      ? {
          resourceId: hub.data.id,
          resourceHubId: hub.data.id,
        }
      : {
          resourceHubId: undefined,
        },
    ['code'],
  ),
)

const canCreateHub = $derived(hubPermissions.canCreate)
const canEditHub = $derived(hubPermissions.canEdit)
const canPublishHub = $derived(hubPermissions.canPublish)
const canDeleteHub = $derived(hubPermissions.canDelete)
const canSubmitHub = $derived(isNewHubRef ? canCreateHub : canEditHub)
const canEditImagePresentationMode = $derived.by(
  () => canSubmitHub && isCurrentRefLoaded && !hub?.data?.isArchived,
)
const canEditImageDropzone = $derived.by(
  () => canEditHub && isCurrentRefLoaded && !hub?.data?.isArchived,
)
const canSetCoreInclusive = $derived(canSubmitHub)
const allowedOrganisationIds = $derived.by(() => {
  if (adminCtx.view.isSuperAdmin()) return null
  const user = adminCtx.view.account.user
  const roles =
    user && typeof user === 'object' && 'roles' in user && Array.isArray(user.roles)
      ? (user.roles as UserRoleDisco[])
      : []
  const ids = roles.flatMap(role =>
    role.type === 'organisation' && isOrganisationStaffRole(role.role)
      ? [role.organisationId]
      : [],
  )
  return ids.length > 0 ? ids : []
})
const allowedOrganisationIdSet = $derived(new Set(allowedOrganisationIds ?? []))

// § Handlers

function revalidateAfterProgrammaticChange(): void {
  revalidateAfterSubmitAttempt({
    wasSubmitAttempted: formCtx.wasSubmitAttempted,
    validate: formCtx.validate,
  })
}

function onRegeneratePolicies(): void {
  updateFormData(hubEntityUpdaterForm, data => {
    const legalContactAddress =
      typeof data.legalContactAddress === 'string' ? data.legalContactAddress : ''
    const localesToUpdate: Array<'en' | 'zhHans' | 'zhHant'> = [
      'en',
      'zhHans',
      'zhHant',
    ]

    for (const localeKey of localesToUpdate) {
      const locale = data.i18n?.[localeKey]
      if (!locale) continue

      locale.privacyPolicy = createDefaultHubPrivacyPolicy(
        localeKey,
        locale.name,
        locale.nameShort,
        legalContactAddress,
      )
      locale.privacyPolicyGen = true
      locale.termsOfService = createDefaultHubTermsOfService(
        localeKey,
        locale.name,
        locale.nameShort,
        legalContactAddress,
      )
      locale.termsOfServiceGen = true
    }

    return data
  })
  revalidateAfterProgrammaticChange()
}

function onToggleSubscriptionAvailability(nextValue: boolean): void {
  updateFormData(hubEntityUpdaterForm, data => {
    data.isSubscriptionAvailable = nextValue
    if (!data.subscriptionService) {
      data.subscriptionService = HubSubscriptionService.substack
    }
    if (!data.subscriptionPlacement) {
      data.subscriptionPlacement = {
        hubPanel: false,
        topBar: false,
        menu: true,
      }
    }
    return data
  })
  revalidateAfterProgrammaticChange()
}

function onSubscriptionServiceChange(nextValue: HubSubscriptionService): void {
  updateFormData(hubEntityUpdaterForm, data => {
    data.subscriptionService = nextValue
    return data
  })
  revalidateAfterProgrammaticChange()
}

function onToggleSubscriptionPlacement(
  key: keyof HubSubscriptionPlacement,
  nextValue: boolean,
): void {
  updateFormData(hubEntityUpdaterForm, data => {
    data.subscriptionPlacement = {
      hubPanel: Boolean(data.subscriptionPlacement?.hubPanel),
      topBar: Boolean(data.subscriptionPlacement?.topBar),
      menu:
        typeof data.subscriptionPlacement?.menu === 'boolean'
          ? data.subscriptionPlacement.menu
          : true,
      [key]: nextValue,
    }
    return data
  })
  revalidateAfterProgrammaticChange()
}

function onAddUser(user: User): void {
  selectedUsersById[user.id] = user
  hub = addUserRoleSelection({
    form: userRoleUpdaterForm,
    entity: hub,
    user,
    defaultRole: HubRoleType.admin,
    foreignKey: 'hubId',
  })
  revalidateAfterProgrammaticChange()
}

function onRemoveUser(userId: string): void {
  const { [userId]: _removed, ...rest } = selectedUsersById
  selectedUsersById = rest
  hub = removeUserRoleSelection({
    form: userRoleUpdaterForm,
    entity: hub,
    userId,
  })
  revalidateAfterProgrammaticChange()
}

function onRoleChange(userId: string, role: HubRoleType): void {
  hub = updateUserRoleSelection({
    form: userRoleUpdaterForm,
    entity: hub,
    userId,
    role,
  })
  revalidateAfterProgrammaticChange()
}

function onAddOrganisation(organisation: HubOrganisationItem): void {
  if (allowedOrganisationIds && !allowedOrganisationIdSet.has(organisation.id)) return
  selectedOrganisationsById[organisation.id] = organisation
  updateFormData(hubEntityUpdaterForm, data => {
    const existing = data.organisations ?? []
    if (
      existing.some(
        (item: HubOrganisationSelection) => item.organisationId === organisation.id,
      )
    )
      return data
    data.organisations = [
      ...existing,
      {
        organisationId: organisation.id,
        isCoreInclusive: true,
        isHubExclusive: false,
      },
    ]
    return data
  })
  revalidateAfterProgrammaticChange()
}

function onRemoveOrganisation(organisationId: string): void {
  const { [organisationId]: _removed, ...rest } = selectedOrganisationsById
  selectedOrganisationsById = rest
  updateFormData(hubEntityUpdaterForm, data => {
    data.organisations = (data.organisations ?? []).filter(
      (item: HubOrganisationSelection) => item.organisationId !== organisationId,
    )
    const remainingOrganisationIds = new Set(
      data.organisations.map((item: HubOrganisationSelection) => item.organisationId),
    )
    data.layerDefaults = (data.layerDefaults ?? []).filter(
      (item: HubLayerDefaultSelection) => {
        const layer = adminCtx.view.getResourceByIdSync(
          FirstClassResource.layer,
          item.layerId,
        )
        return layer ? remainingOrganisationIds.has(layer.organisationId) : false
      },
    )
    return data
  })
  revalidateAfterProgrammaticChange()
}

function onToggleCoreInclusive(organisationId: string, nextValue: boolean): void {
  if (!canSetCoreInclusive) return
  updateFormData(hubEntityUpdaterForm, data => {
    data.organisations = (data.organisations ?? []).map(
      (item: HubOrganisationSelection) =>
        item.organisationId === organisationId
          ? { ...item, isCoreInclusive: nextValue }
          : item,
    )
    return data
  })
  revalidateAfterProgrammaticChange()
}

function onToggleHubExclusive(organisationId: string, nextValue: boolean): void {
  updateFormData(hubEntityUpdaterForm, data => {
    data.organisations = (data.organisations ?? []).map(
      (item: HubOrganisationSelection) =>
        item.organisationId === organisationId
          ? { ...item, isHubExclusive: nextValue }
          : item,
    )
    return data
  })
  revalidateAfterProgrammaticChange()
}

function onToggleLayerDefault(layerId: string, nextValue: boolean): void {
  updateFormData(hubEntityUpdaterForm, data => {
    const currentHubId = hub?.data?.id ?? committedHub?.data?.id
    if (!currentHubId) return data

    const existing = data.layerDefaults ?? []
    const index = existing.findIndex(
      (item: HubLayerDefaultSelection) => item.layerId === layerId,
    )

    if (index === -1) {
      data.layerDefaults = [
        ...existing,
        {
          hubId: currentHubId,
          layerId,
          isDefaultVisible: nextValue,
        },
      ]
      return data
    }

    data.layerDefaults = existing.map((item: HubLayerDefaultSelection) =>
      item.layerId === layerId
        ? { ...item, hubId: currentHubId, isDefaultVisible: nextValue }
        : item,
    )
    return data
  })
  revalidateAfterProgrammaticChange()
}

const hubFacetOrder = $derived.by(
  () =>
    getAdminFacetOrderForResource(
      FirstClassResource.hub,
      resolvedFacetTabs,
    ) as HubFacet[],
)

const buildFacetNavAction = createFacetNavActionBuilder<HubFacet>({
  resourceType: FirstClassResource.hub,
  getFacetOrder: () => hubFacetOrder,
  getActiveFacet: () => activeFacet as HubFacet,
  navigateToFacet: facet =>
    navigateOnAdmin(adminCtx, FirstClassResource.hub, hubRef, facet),
})

$effect(() => {
  const currentHash = page.url.hash
  if (currentHash === lastSyncedFacetHash) return
  lastSyncedFacetHash = currentHash
  syncAdminFacetFromHash({
    hash: currentHash,
    activeFacet,
    facetOrder: hubFacetOrder,
    adminCtx,
    resourceType: FirstClassResource.hub,
    resourceRef: hubRef,
  })
})

bindAdminFacetHistorySync({
  getFacetOrder: () => hubFacetOrder,
  getActiveFacet: () => adminCtx.activeFacet as HubFacet | false,
  adminCtx,
  resourceType: FirstClassResource.hub,
  getResourceRef: () => hubRef,
})

async function onSearchOrganisations(query: string): Promise<HubOrganisationItem[]> {
  if (Array.isArray(allowedOrganisationIds) && allowedOrganisationIds.length === 0) {
    return []
  }
  const result = await getOrganisations({
    q: query,
    conditions: adminCtx.view.isSuperAdmin()
      ? {
          isArchived: false,
        }
      : {
          id: allowedOrganisationIds,
          isArchived: false,
        },
    prisms: adminCtx.view.scope.prisms,
    meta: { ...adminCtx.view.resources.queryMeta, profile: 'admin' },
  })

  const currentHubId = hub?.data?.id ?? null
  const organisations = Array.isArray(result?.data) ? result.data : []

  return organisations.map(organisation => {
    const assignedHubId =
      typeof organisation.hubId === 'string' ? organisation.hubId : null
    const assignedHubCode =
      typeof organisation.hub?.code === 'string' ? organisation.hub.code : null

    return {
      ...organisation,
      assignedHubCode,
      isAssignedToOtherHub: Boolean(assignedHubId && assignedHubId !== currentHubId),
    }
  })
}

async function refreshHub(ref: string = hubRef): Promise<HubGetState> {
  if (ref === NEW_REF) return null
  try {
    return (await getHub({
      ref,
      refKey: 'code',
      meta: { ...adminCtx.view.resources.queryMeta, profile: 'admin' },
    })) as HubGetState
  } catch {
    return hub ?? committedHub ?? null
  }
}

/**
 * Settles a Hub toggle from its write acknowledgement while the editor owns the route.
 * @param params Toggle field, feedback labels, busy setter and remote command.
 * @returns Completion of the remote write and current-route feedback.
 * @remarks Navigation or scope reload suppresses late local effects.
 */
async function handleHubStateToggle({
  field,
  successWhenTrue,
  successWhenFalse,
  setBusy,
  mutate,
}: {
  field: 'isPublished' | 'isArchived'
  successWhenTrue: string
  successWhenFalse: string
  setBusy: (value: boolean) => void
  mutate: typeof publishHub | typeof archiveHub
}): Promise<void> {
  const hubData = hub?.data
  if (!hubData) return

  const mutationRef = hubRef
  const mutationScope = adminCtx.view.resources.scopeKey
  const ownsRoute = editorCtrl.captureRoute()
  const isCurrentMutation = (): boolean =>
    ownsRoute() &&
    hubRef === mutationRef &&
    adminCtx.view.resources.scopeKey === mutationScope
  const nextState = !hubData[field]
  setBusy(true)

  try {
    const result = await mutate({
      id: hubData.id,
      state: nextState,
      meta: { isAdminRequest: true },
    }).updates(
      getHub({
        ref: hubRef,
        refKey: 'code',
        meta: { ...adminCtx.view.resources.queryMeta, profile: 'detail' },
      }).withOverride(overrideHubEntityBoolean(field, nextState)),
      getHubs({
        conditions: adminCtx.view.isSuperAdmin()
          ? { isArchived: null, isPublished: null }
          : { isArchived: false, isPublished: null },
        meta: { ...adminCtx.view.resources.queryMeta, profile: 'card' },
      }).withOverride(overrideHubListItemBoolean(hubData.id, field, nextState)),
    )

    if (!isCurrentMutation()) return
    // Preserve fresh relations while applying the authoritative changed field.
    if (hub?.data?.id === hubData.id) {
      commitSettledHubState({
        ...hub,
        data: { ...hub.data, ...result.data },
      } as HubGetState)
    }
    toast.success(`${nextState ? successWhenTrue : successWhenFalse} ${hubData.code}`)
  } catch {
    if (!isCurrentMutation()) return
    toast.error(m.long_crazy_peacock_care())
  } finally {
    if (isCurrentMutation()) setBusy(false)
  }
}

async function onPublishToggle(): Promise<void> {
  if (!isCurrentRefLoaded || !canPublishHub) return
  await handleHubStateToggle({
    field: 'isPublished',
    successWhenTrue: m.published(),
    successWhenFalse: m.forms__unpublished(),
    setBusy: value => headerCtrl.setPublishing(value),
    mutate: publishHub,
  })
}

async function onDeleteToggle(): Promise<void> {
  if (!isCurrentRefLoaded || !canDeleteHub) return
  await handleHubStateToggle({
    field: 'isArchived',
    successWhenTrue: m.bad_swift_cheetah_surge(),
    successWhenFalse: m.forms__restored(),
    setBusy: value => headerCtrl.setDeleting(value),
    mutate: archiveHub,
  })
}

// Keep multilingual presentation shared across hub tabs; resetting content must preserve it.
let multilingualExpanded = $state(false)
let contentLocaleSelection = $state<LocaleSelection | null>(null)
let localeSelectionRecord = ''
// Restore every stored language on load; preserve order and hidden chips during edits.
$effect(() => {
  const record = `${hubRef}:${profileResetVersion}`
  const stored = normalizeContentLocales([
    ...locales,
    ...Object.keys(formCtx.form.fields.value().data?.i18n ?? {}),
  ])
  const previous = untrack(() => contentLocaleSelection)
  const reset = localeSelectionRecord !== record || !previous
  const selectedLocales = normalizeContentLocales([
    ...(reset ? [] : previous.selectedLocales),
    ...stored,
  ])
  const visibleLocales = reset
    ? selectedLocales
    : [
        ...previous.visibleLocales,
        ...selectedLocales.filter(locale => !previous.selectedLocales.includes(locale)),
      ]
  if (reset || selectedLocales.join() !== previous.selectedLocales.join())
    contentLocaleSelection = { selectedLocales, visibleLocales }
  localeSelectionRecord = record
})
let profileResetVersion = $state(0)

function onReset(): void {
  profileResetVersion += 1
  fieldRemoveMode = false
  fieldsLayoutMutationVersion += 1
  suppressFormLevelIssues = true
  formCtx.clearSubmitAttemptState()
  if (committedHub?.data) {
    hub = committedHub
    formCtx.form.fields.set(toHubFormInput(committedHub.data))
    return
  }
  formCtx.reset()
}

function onSubmit(): void {
  suppressFormLevelIssues = false
  if (!isCurrentRefLoaded) return
  if (isNewHubRef) {
    formCtx.requestSubmit({ meta: { mode: 'create' } })
    return
  }
  const baseMeta = committedHub?.data
    ? (toHubFormInput(committedHub.data).meta ?? {})
    : undefined
  formCtx.requestSubmit(baseMeta ? { meta: baseMeta } : undefined)
}

function onPresentationModeCommitted(nextMode: ImagePresentation): void {
  if (!canEditImagePresentationMode) return
  setHubImagePresentationMode(hub, nextMode)
  setHubImagePresentationMode(committedHub, nextMode)
}

// § Effects

$effect(() => {
  hubRef
  const cachedCode = cachedHubState?.data?.code
  if (!cachedCode) return
  if (hub?.data?.code === cachedCode) return
  commitHubState(cachedHubState)
})

$effect(() => {
  hubRef
  optimisticHeaderState = captureHeaderTransitionSnapshot(headerCtrl)
})

$effect(() => {
  const ref = hubRef
  adminCtx.view.resources.scopeKey
  return untrack(() =>
    editorCtrl.syncRouteAndLoad({
      ref,
      resetFormActionsSignature: () => {
        headerCtrl.setFormActions({ isPublishing: false, isDeleting: false })
        lastFormActionsSignature = ''
        suppressFormLevelIssues = true
        settledHubRef = null
      },
      setFacetForRef: nextRef => {
        untrack(() => {
          const currentFacet = adminCtx.activeFacet
          // Keep bookmarks while destination data and permission-derived tabs load.
          const nextFacet = currentFacet || 'core'
          adminCtx.setFacet(nextFacet, nextRef, FirstClassResource.hub)
        })
      },
      load: refreshHub,
      commit: commitSettledHubState,
    }),
  )
})

// Validate the requested tab only after the destination's authorization has settled.
$effect(() => {
  if (!isCurrentRefSettled) return
  if (resolvedFacetTabs.has(activeFacet)) return
  adminCtx.setFacet('core', hubRef, FirstClassResource.hub)
})

$effect(() => {
  activeFacet
  contentsElement
  focusFacetFromHash(contentsElement, activeFacet)
})

$effect(() => {
  const title =
    (isNewHubRef ? `${NEW_TITLE} ${m.hub__title()}` : undefined) ??
    headerCtrl.resolveEntityTitle(
      hub?.data?.i18n?.[getLocaleKey()]?.name ?? hub?.data?.code,
      m.hub__title(),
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
  const headerKey = `${hubRef}:${title}:${facetKey}`
  if (headerKey === lastHeaderKey) return
  lastHeaderKey = headerKey
  if (Array.isArray(displayFacets)) {
    headerCtrl.setHeaderForEntity(title, HubIcon, new Map())
    headerCtrl.setFacets(displayFacets)
    return
  }
  headerCtrl.setHeaderForEntity(title, HubIcon, displayFacets)
})

$effect(() => {
  if (!formCtx.wasSubmitAttempted) return
  if (visibleAllIssues.length === 0) return
  const targetFacet = facetIssueSummary.firstFacetWithIssues
  if (!targetFacet) return
  if (activeFacet === targetFacet) return
  adminCtx.setFacet(targetFacet, hubRef, FirstClassResource.hub)
})

$effect(() => {
  if (!hub?.data?.isArchived) return
  if (!headerCtrl.state.isEditing) return
  headerCtrl.setEditing(false)
})

$effect(() => {
  if (!isNewHubRef) return
  if (canCreateHub) return
  navigateOnAdmin(adminCtx, FirstClassResource.hub)
})

$effect(() => {
  if (!isNewHubRef) {
    hasAutoEnteredEditForNew = false
    return
  }
  if (!canSubmitHub) return
  if (hasAutoEnteredEditForNew) return
  if (headerCtrl.state.isEditing) return
  headerCtrl.setEditing(true)
  hasAutoEnteredEditForNew = true
})

$effect(() => {
  if (!isCurrentRefSettled && !isNewHubRef) return
  if (canSubmitHub) return
  if (!headerCtrl.state.isEditing) return
  headerCtrl.setEditing(false)
})

$effect(() => {
  editorCtrl.wireHeaderHandlers({
    reset: onReset,
    submit: onSubmit,
    togglePublish: onPublishToggle,
    toggleDelete: onDeleteToggle,
  })
})

$effect(() => {
  const isImageFacetActive = isImagesFacet
  const status = resolveOptimisticHeaderStatus({
    isSettled: isCurrentRefSettled,
    isImageFacetActive,
    isNewRef: isNewHubRef,
    dirty: isDirty,
    isSubmitting: formCtx.submitting,
    hasIssues: visibleAllIssues.length > 0,
    isPublished: Boolean(hub?.data?.isPublished),
    isDeleted: Boolean(hub?.data?.isArchived),
    canEdit: canSubmitHub,
    canPublish: canPublishHub,
    showDeleteAction: !isNewHubRef && canDeleteHub,
    showPublishAction: !isNewHubRef,
    snapshot: optimisticHeaderState,
  })
  const inertActionOverrides =
    isCurrentRefSettled && !isImageFacetActive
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

<Main.Root
  onDimensionsChange={(width, height) =>
    adminCtx.view.layout.setMainDimensions(width, height)}
>
  <Main.Form
    bind:formEl={contentsElement}
    attrs={formCtx.attributes}
    isReady={Boolean(formCtx.form?.fields && (hub?.data || isNewHubRef))}
  >
    {#if formCtx.form.fields.value().data?.imageIntentSettings !== undefined}
      <input {...imageIntentInputAttrs()}>
    {/if}
    {#snippet fallback()}
      <Main.Facet isVisible={true} fillHeight class="right-0! left-0!">
        <ResourceFormSkeleton resource="hub" facet={activeFacet} {locales} />
      </Main.Facet>
    {/snippet}

    <Main.Facet
      isVisible={isCoreFacet}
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
          hubReview
          onReveal={() =>
            navigateOnAdmin(adminCtx, FirstClassResource.hub, hubRef, 'core')}
          bind:expanded={multilingualExpanded}
          bind:localeSelection={contentLocaleSelection}
          allowAddLocales
          form={formCtx.form}
          fields={formCtx.form.fields.data.i18n}
          defaultLocales={locales}
          recordKey={hubRef}
          resetVersion={profileResetVersion}
          {isEditing}
          {isRequiredInPreflight}
          stickyToolbar
          stickyFieldHeaders={['description']}
          fieldConfigs={[
            { key: 'name', label: m.admin__forms_common_name_full(), kind: 'input' },
            {
              key: 'nameShort',
              label: m.admin__forms_common_name_short(),
              kind: 'input',
            },
            {
              key: 'description',
              label: m.feature__description(),
              kind: 'textarea',
              markdown: true,
            },
          ]}
          showPrimaryLocaleHeader={false}
          localeHeaderPlacement="gutter"
          translate={(source, target, text) =>
            translateContentField({ source, target, text })}
          onChange={revalidateAfterProgrammaticChange}
        >
          {#snippet children(localeState)}
            <div class={formSectionDividerStyles}>
              <FormUserRolesSection
                invitationTarget={isCurrentRefLoaded && !isNewHubRef && hub?.data?.id
                  ? { scope: 'hub', id: hub?.data.id }
                  : undefined}
                icon={AdminIcon}
                layout="list"
                currentUserId={currentActor.userId}
                title={m.admin__forms_hub_admins_title()}
                subtitle={m.admin__forms_hub_admins_subtitle()}
                minCardWidth={250}
                transitionEntityKey={hub?.data?.id ?? hubRef}
                removeSelfResourceLabel={m.resource__hub_singular()}
                issues={userRoleSectionIssues}
                userRoles={hubUserRoles}
                {roleFieldNameByUserId}
                {hiddenUserIdInputAttrs}
                {isEditing}
                isSubmitting={formCtx.submitting}
                isSubmitRequested={formCtx.isSubmitRequested}
                startInAddingMode={isNewHubRef}
                availableRoles={[{ value: HubRoleType.admin, label: 'Admin' }]}
                userQueryParams={{
                  conditions: { isArchived: false },
                }}
                {onAddUser}
                {onRemoveUser}
                {onRoleChange}
              />
            </div>
            {#if !isCoreHub}
              <div class={formSectionDividerStyles}>
                <FormOrganisationsSection
                  class={formSelectionSectionStyles}
                  title={m.maps__organisations()}
                  subtitle={m.hub__organisations_note()}
                  issues={organisationSectionIssues}
                  organisations={hubOrganisations}
                  selections={formOrganisationValues}
                  {hiddenOrganisationInputAttrs}
                  {isEditing}
                  isSubmitting={formCtx.submitting}
                  {canSetCoreInclusive}
                  {onSearchOrganisations}
                  {onAddOrganisation}
                  {onRemoveOrganisation}
                  {onToggleCoreInclusive}
                  {onToggleHubExclusive}
                />
              </div>
            {/if}
            <div class={formSectionDividerStyles}>
              <FormHubSpecifiersFields
                form={formCtx.form}
                {isEditing}
                {isRequiredInPreflight}
              />
            </div>
            <div class={formSectionDividerStyles}>
              <FormHubSubscriptionSection
                onReveal={() =>
                  navigateOnAdmin(adminCtx, FirstClassResource.hub, hubRef, 'core')}
                form={formCtx.form}
                {isEditing}
                isSubscriptionAvailable={Boolean(
                  formCtx.form.fields.value().data?.isSubscriptionAvailable,
                )}
                subscriptionService={(formCtx.form.fields.value().data
                  ?.subscriptionService ??
                  HubSubscriptionService.substack) as HubSubscriptionService}
                {localeState}
                recordKey={hubRef}
                resetVersion={profileResetVersion}
                translate={(source, target, text) =>
                  translateContentField({ source, target, text })}
                onChange={revalidateAfterProgrammaticChange}
                subscriptionPlacement={formSubscriptionPlacement}
                onAvailabilityChange={onToggleSubscriptionAvailability}
                onServiceChange={onSubscriptionServiceChange}
                onPlacementChange={onToggleSubscriptionPlacement}
              />
            </div>
          {/snippet}
        </FormI18nDescriptorProfile>
      </FormSurface>
    </Main.Facet>

    <Main.Facet
      isVisible={isLayersFacet}
      navMode={hubLayerItems.length === 0 ? 'footer' : 'centered'}
      bottomClearance={320}
      transition="fade"
      previousAction={buildFacetNavAction('layers', 'previous')}
      nextAction={buildFacetNavAction('layers', 'next')}
      class="right-0! left-0!"
      attrs={{ 'data-facet-id': 'layers' }}
    >
      <FormSurface class={`${resourceTabsStyles} flex min-h-0 flex-1 flex-col`}>
        <FormHubLayersSection
          class="shrink-0"
          title={m.maps__layers()}
          subtitle={m.admin__forms_hub_layers_subtitle()}
          localeKey={getLocaleKey()}
          items={hubLayerItems}
          issues={hubLayerSectionIssues}
          {hiddenLayerDefaultInputAttrs}
          {isEditing}
          isSubmitting={formCtx.submitting}
          onToggleDefault={onToggleLayerDefault}
          onAdd={() =>
            navigateOnAdmin(adminCtx, FirstClassResource.layer, NEW_REF, 'core')}
        />
      </FormSurface>
    </Main.Facet>

    <Main.Facet
      isVisible={isFieldsFacet}
      navMode={hubFieldsInSection.length === 0 ? 'footer' : 'centered'}
      bottomClearance={320}
      transition="fade"
      class="bits-theme right-0! left-0! flex min-h-0 flex-col gap-4"
      previousAction={buildFacetNavAction('fields', 'previous')}
      nextAction={buildFacetNavAction('fields', 'next')}
      attrs={{ 'data-facet-id': 'fields' }}
    >
      <FormSurface class={`${resourceTabsStyles} flex min-h-0 flex-1 flex-col`}>
        <!-- Empty fields fill the facet; populated fields retain trailing scroll clearance. -->
        <FormFieldsSection
          hubReview
          onReveal={() =>
            navigateOnAdmin(adminCtx, FirstClassResource.hub, hubRef, 'fields')}
          bind:multilingual={multilingualExpanded}
          bind:localeSelection={contentLocaleSelection}
          class="shrink-0"
          icon={Type}
          keepHeader
          items={hubFieldsInSection}
          title={m.admin__forms_common_fields()}
          description={m.admin__forms_common_fields_subtitle()}
          issues={fieldSectionIssues}
          actions={fieldActions}
          issueItemIds={fieldSectionIssueItemIds}
          layoutMutationVersion={fieldsLayoutMutationVersion}
          canEdit={canSubmitHub && isCurrentRefLoaded}
          {isEditing}
          removeMode={fieldRemoveMode}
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
              getCurrentProjectProperties(hubPropertyFormAdapter).findIndex(
                candidate => candidate.id === propertyId,
              ),
            getPropertyFields: (_propertyId, propertyIndex) =>
              getProjectPropertyFieldsForIndex(formCtx.form, propertyIndex),
            resolveSourceTag: resolveHubPropertyTypeTag,
          }}
        />
      </FormSurface>
    </Main.Facet>

    <Main.Facet
      isVisible={isPoliciesFacet}
      bottomClearance={320}
      transition="fade"
      previousAction={buildFacetNavAction('policies', 'previous')}
      nextAction={buildFacetNavAction('policies', 'next')}
      class="right-0! left-0!"
      attrs={{ 'data-facet-id': 'policies' }}
    >
      <FormSurface>
        <FormI18nDescriptorProfile
          hubReview
          onReveal={() =>
            navigateOnAdmin(adminCtx, FirstClassResource.hub, hubRef, 'policies')}
          bind:expanded={multilingualExpanded}
          bind:localeSelection={contentLocaleSelection}
          allowAddLocales
          form={formCtx.form}
          fields={formCtx.form.fields.data.i18n}
          defaultLocales={locales}
          recordKey={hubRef}
          resetVersion={profileResetVersion}
          {isEditing}
          {isRequiredInPreflight}
          stackNames={false}
          showPrimaryLocaleHeader={false}
          localeHeaderPlacement="gutter"
          stickyFieldHeaders
          stickyToolbar
          horizontalToolbar
          fieldConfigs={[
            {
              key: 'privacyPolicy',
              markdown: true,
              label: 'Privacy Policy',
              kind: 'textarea',
              renderHtml: false,
            },
            {
              key: 'termsOfService',
              markdown: true,
              label: 'Terms of Service',
              kind: 'textarea',
              renderHtml: false,
            },
          ]}
          translate={(source, target, text) =>
            translateContentField({ source, target, text })}
          onChange={revalidateAfterProgrammaticChange}
        >
          {#snippet toolbarHeader(toolbar)}
            <HubPoliciesHeader
              {toolbar}
              disabled={!isEditing}
              onRegenerate={onRegeneratePolicies}
            />
          {/snippet}
          {#snippet renderValue(_field, value)}
            <HubPolicyDocumentBody
              html={renderPolicyMarkdown(value)}
              class="min-w-0 overflow-x-auto break-words"
            />
          {/snippet}
        </FormI18nDescriptorProfile>
      </FormSurface>
    </Main.Facet>
    <Main.Facet
      extraScroll={320}
      isVisible={activeFacet === 'location'}
      class="right-0! left-0!"
      transition="fade"
      fillHeight={true}
      previousAction={buildFacetNavAction('location', 'previous')}
      nextAction={buildFacetNavAction('location', 'next')}
      attrs={{ 'data-facet-id': 'location' }}
    >
      <FormSurface>
        {#if hub?.data?.id}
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
            onReveal={() =>
              navigateOnAdmin(adminCtx, FirstClassResource.hub, hubRef, 'location')}
            draft={formCtx.form.fields.value().data?.featureIntentSettings as
              | string
              | undefined}
            revision={hub?.data?.modifiedAt}
            onDraftChange={draft =>
              formCtx.form.fields.data.featureIntentSettings.set(draft)}
            scopeType="hub"
            scopeId={hub.data.id}
            disabled={!isEditing || formCtx.submitting}
          />
        {/if}
      </FormSurface>
    </Main.Facet>
    <Main.Facet
      isVisible={activeFacet === 'advanced'}
      class="right-0! left-0!"
      transition="fade"
      previousAction={buildFacetNavAction('advanced', 'previous')}
      nextAction={buildFacetNavAction('advanced', 'next')}
      attrs={{ 'data-facet-id': 'advanced' }}
    >
      <FormSurface>
        {#if hub?.data?.id}
          <div class="flex min-w-0 flex-col pb-6">
            <ImageIntentSettings
              scopeType="hub"
              scopeId={hub.data.id}
              disabled={!isEditing || formCtx.submitting}
              resetVersion={profileResetVersion}
              onChange={onImageIntentSettingsChange}
            />
          </div>
        {/if}
      </FormSurface>
    </Main.Facet>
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
            class="text-muted-foreground flex h-full w-full items-center justify-center p-6 text-center text-sm"
          >
            {m.admin__forms_hub_image_save_hint()}
          </div>
        {/if}
      </div>
    </FormSurface>
  </Main.Facet>
  <Main.Facet
    isVisible={activeFacet === 'updates' && canEditHub}
    class="right-0! left-0!"
    attrs={{ 'data-facet-id': 'updates' }}
  >
    {#if activeFacet === 'updates' &&
      canEditHub &&
      isCurrentRefLoaded &&
      optimisticHubData?.id}
      {#key `${optimisticHubData.id}:${optimisticHubData.modifiedAt}:${adminCtx.view.account.user?.id}`}
        <Deferred
          load={() =>
            import('#lib/bits/patterns/revisionHistory/AdminResourceHistory.svelte')}
        >
          {#snippet pending()}
            <HistorySkeleton />
          {/snippet}
          {#snippet children(module)}
            <module.default resource="hub" resourceId={optimisticHubData.id} />
          {/snippet}
        </Deferred>
      {/key}
    {/if}
  </Main.Facet>
</Main.Root>
