// SVELTEKIT
import { goto } from '$app/navigation'
import { navigating, page } from '$app/state'
// COMPONENTS
import HistoryScopeToggle from '#lib/bits/patterns/revisionHistory/HistoryScopeToggle.svelte'
// CONSTANTS
import { NEW_REF } from '#lib/constants.js'
// CONTEXT
import { getHeaderCtrl } from '#lib/context/header.svelte.js'
// LIB
import { navigateOnAdmin } from '#lib/navigation/index.js'
import { authorizeHubList, toHubAuthActor } from '#lib/api/services/authz/hubPolicy.js'
// I18N
import { getLocaleKey, m } from '#lib/i18n.js'
// ICONS
import Eye from 'virtual:icons/proicons/eye'
import EyeOff from 'virtual:icons/proicons/eye-off'
import Funnel from 'virtual:icons/proicons/filter'
import FunnelX from 'virtual:icons/proicons/filter-cancel'
import LayoutGrid from 'virtual:icons/proicons/grid'
import List from 'virtual:icons/proicons/bullet-list'
import LoaderCircle from 'virtual:icons/proicons/spinner'
import Pencil from 'virtual:icons/proicons/pencil'
import FeatureIcon from 'virtual:icons/proicons/location'
import RotateCcw from 'virtual:icons/proicons/arrow-counterclockwise'
import Save from 'virtual:icons/proicons/save'
import Upload from 'virtual:icons/proicons/arrow-upload'
import Table2 from 'virtual:icons/proicons/table'
import Trash2 from 'virtual:icons/proicons/delete'
import ClockIcon from 'virtual:icons/lucide/clock'
import RefreshIcon from 'virtual:icons/proicons/arrow-sync'
import ExpandIcon from 'virtual:icons/proicons/full-screen-maximize'
import Undo2 from 'virtual:icons/proicons/arrow-undo'
import X from 'virtual:icons/proicons/cancel'
// ENUMS
import { FirstClassResource, Panel, ResourcePath } from '#lib/enums.js'
// TYPES
import type { ResourceViewCtx } from '#lib/context/resourceView.svelte.js'
import type { FacetType } from '#lib/context/facets.js'
import type { AdminCtx } from '#lib/context/admin.svelte.js'
import type {
  HeaderActionConfig,
  HeaderButtonActionConfig,
  HeaderCrumb,
  HeaderLayoutMode,
  HeaderProps,
} from '#lib/bits/patterns/layout/header/index.js'

import type { Component } from 'svelte'
import type { FilterState } from '#lib/client/services/filters.types.js'
import type {
  HeaderTitleMenuItemConfig,
  HeaderLayoutRegionConfig,
} from '#lib/bits/patterns/layout/header/header.types.js'

// +++ Table Of Contents
// ═══════════════════════
// TABLE OF CONTENTS
// ═══════════════════════
//
// 0. CONTEXT AND HELPERS
// - isFilterResource
// - getCachedEntityLabel
// - getCachedHeaderTitle
// - getCachedHeaderCrumbs
// - toLayoutActionMeta
//
// 1. DERIVED HEADER STATE
//
// 2. EFFECTS
//
// 3. VIEW ACTION HANDLERS
// - handleCreate
// - handleFilterChange
// - handleAdvanceFromSearch
// - handleAdvanceLayout
// - handleControlsToggle
// - handleFacetChange
//
// 4. FORM ACTION HANDLERS
// - handleReset
// - handleEditingToggle
// - handleSave
// - handleDeleteToggle
// - handlePublishToggle
//
// 5. VISIBILITY RESOLUTION
//
// 6. ACTION MODELS
//
// 7. PUBLIC CONTRACT
// ---

/**
 * Adapter that wires Admin/App context state into the header pattern component API.
 * @param appCtx - Shared app context used for user, form, filter, and UI state.
 * @param adminCtx - Admin context used for resource navigation, facets, and admin actions.
 * @returns Header model exposing `getHeaderProps()` for `<Header />`.
 * @remarks
 * This keeps header UI components presentation-focused while centralizing mapping logic,
 * derived visibility rules, and action handlers in one place.
 */
export function useAdminHeaderModel(
  appCtx: ResourceViewCtx,
  adminCtx: AdminCtx,
): { getHeaderProps: () => HeaderProps } {
  // ---
  /********************
   *  0. CONTEXT AND HELPERS
   ************/
  // +++ Context And Helpers
  const headerCtrl = getHeaderCtrl()

  // Narrow unknown resource keys to the subset that supports filter state.
  function isFilterResource(value: unknown): value is keyof FilterState {
    return typeof value === 'string' && value in appCtx.filters.values
  }

  // Resolve the best cached display label for a resource across localized names and refs.
  function getCachedEntityLabel(
    resourceType: FirstClassResource,
    resource: unknown,
  ): string {
    const localeKey = getLocaleKey()
    const i18n = (resource as { i18n?: Record<string, Record<string, string | null>> })
      ?.i18n
    const localized = i18n?.[localeKey]
    const english = i18n?.en

    switch (resourceType) {
      case FirstClassResource.organisation:
      case FirstClassResource.project:
      case FirstClassResource.layer:
      case FirstClassResource.hub:
        return (
          localized?.name?.trim() ||
          localized?.nameShort?.trim() ||
          english?.name?.trim() ||
          english?.nameShort?.trim() ||
          ((resource as { code?: string }).code ?? '').trim() ||
          ((resource as { id?: string }).id ?? '').trim()
        )

      case FirstClassResource.feature:
        return (
          localized?.title?.trim() ||
          english?.title?.trim() ||
          ((resource as { id?: string }).id ?? '').trim()
        )

      case FirstClassResource.task:
        return `#${((resource as { id?: string }).id ?? '').trim()}`
      default:
        return ((resource as { id?: string }).id ?? '').trim()
    }
  }

  // Resolve the compact cached label used in breadcrumb trails.
  function getCachedCrumbLabel(
    resourceType: FirstClassResource,
    resource: unknown,
    inOrganisationContext: boolean = false,
  ): string {
    switch (resourceType) {
      case FirstClassResource.organisation:
        return (
          appCtx.getContextualOrganisationName(resource as never, false, false) ||
          getCachedEntityLabel(resourceType, resource)
        )

      case FirstClassResource.project:
        return (
          appCtx.getContextualProjectName(
            resource as never,
            false,
            false,
            inOrganisationContext,
          ) || getCachedEntityLabel(resourceType, resource)
        )

      case FirstClassResource.layer:
        return (
          appCtx.getContextualLayerName(resource as never, false, false) ||
          getCachedEntityLabel(resourceType, resource)
        )

      case FirstClassResource.hub: {
        const localeKey = getLocaleKey()
        const i18n = (
          resource as { i18n?: Record<string, Record<string, string | null>> }
        )?.i18n
        const localized = i18n?.[localeKey]
        const english = i18n?.en

        return (
          localized?.nameShort?.trim() ||
          english?.nameShort?.trim() ||
          getCachedEntityLabel(resourceType, resource)
        )
      }
      case FirstClassResource.feature:
        return getCachedEntityLabel(resourceType, resource)
      case FirstClassResource.task:
        return `#${((resource as { id?: string }).id ?? '').trim()}`
      default:
        return ((resource as { id?: string }).id ?? '').trim()
    }
  }

  // Resolve the current header title synchronously from cache when explicit page title is absent.
  function getCachedHeaderTitle(): string {
    const resourceType = adminCtx.activeResourceType
    const resourceRef = adminCtx.activeResourceRef

    if (!resourceType || resourceRef === false) return ''

    const resource = appCtx.getResourceByRefSync(resourceType, resourceRef)

    if (!resource) {
      return resourceType === FirstClassResource.task
        ? `#${resourceRef}`
        : String(resourceRef)
    }

    return getCachedEntityLabel(resourceType, resource) || String(resourceRef)
  }

  // Build the current header breadcrumb trail synchronously from cached admin resources.
  function getCachedHeaderCrumbs(): HeaderCrumb[] {
    const resourceType = adminCtx.activeResourceType
    const resourceRef = adminCtx.activeResourceRef

    if (!resourceType || resourceRef === false) return []

    const resource = appCtx.getResourceByRefSync(resourceType, resourceRef)

    if (!resource) return []

    const toHref = (
      type: FirstClassResource,
      ref: string | undefined,
    ): string | undefined => (ref ? `/admin/${ResourcePath[type]}/${ref}` : undefined)

    const hubFromOrganisation = (organisation: unknown) => {
      const hubId = (organisation as { hubId?: string | null })?.hubId
      return hubId
        ? appCtx.getResourceByIdSync(FirstClassResource.hub, hubId)
        : undefined
    }

    const pushCrumb = (
      list: HeaderCrumb[],
      type: FirstClassResource,
      resourceValue: unknown,
    ): void => {
      if (!resourceValue) return
      const ref =
        type === FirstClassResource.layer
          ? ((resourceValue as { id?: string }).id ?? '').trim()
          : ((resourceValue as { code?: string }).code ?? '').trim()

      const name = getCachedCrumbLabel(
        type,
        resourceValue,
        list.some(crumb =>
          crumb.href?.startsWith(
            `/admin/${ResourcePath[FirstClassResource.organisation]}/`,
          ),
        ),
      )

      if (!name) return

      list.push({ name, href: toHref(type, ref) })
    }

    const crumbs: HeaderCrumb[] = []

    if (resourceType === FirstClassResource.hub) {
      pushCrumb(crumbs, FirstClassResource.hub, resource)
      return crumbs
    }

    if (
      resourceType === FirstClassResource.organisation ||
      resourceType === FirstClassResource.project ||
      resourceType === FirstClassResource.layer ||
      resourceType === FirstClassResource.feature
    ) {
      const hierarchy = appCtx.getHierarchySync(resource as never)
      const organisation = hierarchy.organisation
      const hub = organisation ? hubFromOrganisation(organisation) : undefined

      pushCrumb(crumbs, FirstClassResource.hub, hub)
      if (resourceType !== FirstClassResource.organisation) {
        pushCrumb(crumbs, FirstClassResource.organisation, organisation)
      }
      if (
        resourceType === FirstClassResource.layer ||
        resourceType === FirstClassResource.feature
      ) {
        pushCrumb(crumbs, FirstClassResource.project, hierarchy.project)
      }
      if (resourceType === FirstClassResource.feature) {
        pushCrumb(crumbs, FirstClassResource.layer, hierarchy.layer)
      }

      return crumbs
    }

    if (resourceType === FirstClassResource.task) {
      const taskResource = resource as {
        organisation?: unknown
        project?: unknown
        layer?: unknown
        feature?: unknown
      }

      const organisation = taskResource.organisation
      const project = taskResource.project
      const layer = taskResource.layer
      const feature = taskResource.feature
      const hierarchy = feature ? appCtx.getHierarchySync(feature as never) : null

      pushCrumb(crumbs, FirstClassResource.organisation, organisation)
      pushCrumb(crumbs, FirstClassResource.project, project)
      pushCrumb(crumbs, FirstClassResource.layer, layer ?? hierarchy?.layer)
      pushCrumb(crumbs, FirstClassResource.feature, feature)

      return crumbs
    }

    return []
  }

  function toLayoutActionMeta(
    mode: HeaderLayoutMode | null,
  ): { text: string; icon: Component } | null {
    if (mode === 'card') {
      return { text: m.admin__header_layout_card(), icon: LayoutGrid }
    }
    if (mode === 'table') {
      return { text: m.admin__header_layout_table(), icon: Table2 }
    }
    if (mode === 'list') {
      return { text: m.admin__header_layout_list(), icon: List }
    }
    return null
  }

  function getHeaderIconHoverColor(
    resourceType: FirstClassResource | false,
  ): string | undefined {
    switch (resourceType) {
      case FirstClassResource.hub:
        return 'var(--color-warning)'
      case FirstClassResource.organisation:
        return 'var(--color-primary)'
      case FirstClassResource.project:
        return 'var(--color-accent)'
      case FirstClassResource.layer:
        return 'var(--color-secondary)'
      case FirstClassResource.feature:
        return 'var(--color-primary)'
      case FirstClassResource.task:
        return 'var(--color-pending)'
      default:
        return undefined
    }
  }
  // ---

  /********************
   *  1. DERIVED HEADER STATE
   ************/
  // +++ Derived Header State

  // Mirror the active resource filter text into the header search input value.
  const query = $derived.by(() => {
    const resourceType = adminCtx.activeResourceType
    if (!resourceType || !isFilterResource(resourceType)) {
      return ''
    }
    return appCtx.filters.values[resourceType].text || ''
  })

  // DERIVED :: RESOURCE / ROUTE
  const headerResourceType = $derived(adminCtx.activeResourceType)
  const isIndex = $derived(adminCtx.activeResourceRef === false)
  // Route intent survives child teardown and lazy mounting between read-only views.
  const destinationUrl = $derived(navigating.to?.url ?? page.url)
  const destinationFacet = $derived(
    navigating.to
      ? navigating.to.url.hash.slice(1)
      : (headerCtrl.state.meta.activeFacet ?? adminCtx.activeFacet),
  )
  const isReadOnlyView = $derived(
    /^\/admin\/[^/]+\/[^/]+(?:\/changelog)?\/?$/.test(destinationUrl.pathname) &&
      (destinationUrl.pathname.replace(/\/$/, '').endsWith('/changelog') ||
        ['features', 'users', 'updates', 'events'].includes(destinationFacet || '')),
  )
  // Mounted or outgoing directories may retain search state; the selected form wins.
  const isFormView = $derived(
    !isIndex &&
      !isReadOnlyView &&
      [
        'core',
        'relationships',
        'capabilities',
        'location',
        'fields',
        'images',
        'policies',
        'advanced',
      ].includes(destinationFacet || ''),
  )
  const isChangelog = $derived(destinationUrl.pathname.endsWith('/changelog'))
  const isHistory = $derived(!isIndex && destinationFacet === 'updates')
  const isHistoryView = $derived(isHistory || isChangelog)

  // Resource changes clear history search without changing directory filters.
  $effect(() => {
    adminCtx.activeResourceRef
    adminCtx.activeResourceType
    headerCtrl.historyQuery = ''
    headerCtrl.historyFilters = {}
    headerCtrl.historyFiltersVisible = false
  })
  // Destination tabs define their controls before the lazy index registers its search.
  const isIndexFacet = $derived(
    !isIndex && (destinationFacet === 'features' || destinationFacet === 'users'),
  )
  const isEmbeddedIndex = $derived(
    isIndexFacet || (!isFormView && headerCtrl.state.search?.indexView === true),
  )
  const presentationResourceType = $derived(
    isIndexFacet
      ? destinationFacet === 'features'
        ? FirstClassResource.feature
        : FirstClassResource.user
      : isEmbeddedIndex
        ? (headerCtrl.state.search?.resourceType ?? FirstClassResource.user)
        : headerResourceType,
  )
  const indexControlsReady = $derived(
    !isIndexFacet ||
      (headerCtrl.state.search?.indexView === true &&
        (headerCtrl.state.search.resourceType ?? FirstClassResource.user) ===
          presentationResourceType),
  )
  const presentationListUi = $derived(
    headerCtrl.state.search?.listUi ?? adminCtx.listUi,
  )
  const standalone = $derived(headerCtrl.state.search?.indexControls)
  const layoutModes = $derived.by((): HeaderLayoutMode[] => {
    if (standalone) return ['table', 'card']
    if (isEmbeddedIndex)
      return presentationResourceType === FirstClassResource.feature
        ? ['card', 'table']
        : ['list', 'card']
    if (!headerResourceType) return []
    if (headerResourceType === FirstClassResource.feature) return ['card', 'table']
    if (
      headerResourceType === FirstClassResource.hub ||
      headerResourceType === FirstClassResource.organisation ||
      headerResourceType === FirstClassResource.project ||
      headerResourceType === FirstClassResource.layer
    ) {
      return ['card', 'list']
    }
    return []
  })

  // DERIVED :: HEADER CTRL / VIEW STATE
  const facetItems = $derived(headerCtrl.state.meta.facets)
  const customActiveFacet = $derived(headerCtrl.state.meta.activeFacet)
  const customFacetChangeHandler = $derived(headerCtrl.state.meta.onFacetChange)
  const customViewActions = $derived(headerCtrl.state.meta.viewActions)
  const customTaskActions = $derived(headerCtrl.state.meta.taskActions)
  const customTaskActionContent = $derived(headerCtrl.state.meta.taskActionContent)
  const customCrumbs = $derived(headerCtrl.state.meta.crumbs)
  const titleMenuMetaItems = $derived(headerCtrl.state.meta.titleMenuItems)
  const isTaskHeader = $derived.by(
    () =>
      headerResourceType === FirstClassResource.task ||
      adminCtx.activeResourceType === FirstClassResource.task,
  )
  const layoutMode = $derived(
    standalone?.layout ??
      (presentationResourceType
        ? presentationListUi.state.layoutMode[presentationResourceType]
        : 'card'),
  )
  const isControlBarVisible = $derived(
    standalone?.visible ??
      (presentationResourceType
        ? presentationListUi.state.isControlBarVisible[presentationResourceType]
        : false),
  )
  const showAvatar = $derived(!appCtx.panels.state.settings.isOpen)
  const currentUser = $derived(appCtx.user ?? null)
  const currentUserName = $derived(
    currentUser?.displayUsername ??
      currentUser?.username ??
      (currentUser && 'name' in currentUser ? currentUser.name : null) ??
      null,
  )
  const currentUserImage = $derived(currentUser?.image ?? null)
  const controlsMode = $derived(headerCtrl.state.controlsMode)
  const isEditing = $derived(headerCtrl.state.isEditing)
  const visibility = $derived(headerCtrl.state.visibility)
  const resolvedHeaderTitle = $derived.by((): string => {
    const explicitTitle = headerCtrl.state.meta.title

    if (explicitTitle) return explicitTitle

    return getCachedHeaderTitle()
  })

  const headerIcon = $derived(headerCtrl.state.meta.icon)
  const headerIconHoverColor = $derived(getHeaderIconHoverColor(headerResourceType))
  const formActions = $derived(headerCtrl.state.formActions)
  // Cache presentation only: route callbacks must never survive their owning form.
  const previewAvailabilityKey = $derived.by((): string | null => {
    const resourceType = adminCtx.activeResourceType
    const resourceRef = adminCtx.activeResourceRef
    if (!currentUser || !resourceType || !resourceRef || resourceRef === NEW_REF)
      return null
    const resource = appCtx.getResourceByRefSync(resourceType, resourceRef)
    if (!resource) return null
    return JSON.stringify([
      appCtx.resources.scopeKey,
      currentUser.id,
      currentUser.isAnonymous,
      currentUser.superAdmin,
      currentUser.roles,
      resourceType,
      resourceRef,
      resource,
    ])
  })
  let cachedPreviewKey = $state<string | null>(null)
  let lastPreviewHandler: (() => void) | null = null
  $effect(() => {
    const key = previewAvailabilityKey
    if (key !== cachedPreviewKey) cachedPreviewKey = null
    if (
      key &&
      formActions?.preview &&
      formActions.preview !== lastPreviewHandler &&
      isFormView &&
      !navigating.to
    ) {
      cachedPreviewKey = key
      lastPreviewHandler = formActions.preview
    }
  })
  const hasCachedPreview = $derived(
    previewAvailabilityKey !== null && cachedPreviewKey === previewAvailabilityKey,
  )
  const syncCrumbs = $derived.by(() => getCachedHeaderCrumbs())
  // Stepping may clear the active reference before the new parent records arrive.
  // Hold presentation only, scoped to the same signed-in view and saved feature route.
  const featureDestination = $derived.by(() => {
    const match = /^\/admin\/features\/([^/]+)\/?$/.exec(destinationUrl.pathname)
    if (!match || match[1] === NEW_REF || !currentUser) return null
    return {
      ref: match[1],
      scope: JSON.stringify([
        appCtx.resources.scopeKey,
        currentUser.id,
        currentUser.roles,
        currentUser.superAdmin,
      ]),
    }
  })
  let lastFeatureTrail = $state.raw<{ scope: string; crumbs: HeaderCrumb[] } | null>(
    null,
  )
  const readyTrail = $derived.by(() => {
    if (
      !featureDestination ||
      headerResourceType !== FirstClassResource.feature ||
      adminCtx.activeResourceRef !== featureDestination.ref
    )
      return null
    // A partial cache result must not displace the last complete hierarchy.
    if (
      !['organisations', 'projects', 'layers'].every(path =>
        syncCrumbs.some(c => c.href?.startsWith('/admin/' + path + '/')),
      )
    )
      return null
    return syncCrumbs
  })
  $effect.pre(() => {
    if (!featureDestination) lastFeatureTrail = null
    else if (readyTrail)
      lastFeatureTrail = { scope: featureDestination.scope, crumbs: readyTrail }
  })
  const stableCrumbs = $derived(
    featureDestination
      ? (readyTrail ??
          (lastFeatureTrail?.scope === featureDestination.scope
            ? lastFeatureTrail.crumbs
            : syncCrumbs))
      : syncCrumbs,
  )

  // DERIVED :: NAVIGATION
  const headerHref = $derived.by(() => {
    // People use a standalone management scope outside the resource enum.
    if (page.url.pathname.startsWith('/admin/people/')) return '/admin/people'
    if (!headerResourceType) return undefined
    if (!(headerResourceType in ResourcePath)) return undefined

    if (headerResourceType === FirstClassResource.hub) {
      const actor = toHubAuthActor(appCtx.user)
      const hubId = appCtx.hub?.id ?? null
      if (!hubId) return undefined
      const decision = authorizeHubList(actor, { resourceHubId: hubId })
      if (!decision.allowed) return undefined
    }

    return `/admin/${ResourcePath[headerResourceType as FirstClassResource]}`
  })

  // DERIVED :: FORM ACTION STATE
  const isTainted = $derived(Boolean(formActions?.dirty ?? false))

  const isSubmitting = $derived(Boolean(formActions?.isSubmitting ?? false))
  const isPublishing = $derived(Boolean(formActions?.isPublishing ?? false))
  const isPublished = $derived(Boolean(formActions?.isPublished ?? false))
  const isDeleting = $derived(Boolean(formActions?.isDeleting ?? false))
  const isDeleted = $derived(Boolean(formActions?.isDeleted ?? false))
  const canEdit = $derived(Boolean(formActions?.canEdit ?? true))
  const disableEdit = $derived(Boolean(formActions?.disableEdit ?? false))
  const canPublish = $derived(Boolean(formActions?.canPublish ?? true))
  const isInFlight = $derived(isSubmitting || isPublishing || isDeleting)
  const isPublishBlocked = $derived((isEditing && isTainted) || isInFlight)
  const showDeleteAction = $derived(
    !isIndex && Boolean(formActions?.showDeleteAction ?? false),
  )
  const showPublishAction = $derived(Boolean(formActions?.showPublishAction ?? false))
  const showDeleteMenuAction = $derived(
    showDeleteAction && !isDeleted && Boolean(formActions?.toggleDelete),
  )

  const deleteMenuLabel = $derived(m.forms__delete())
  const publishStatusLabel = $derived(
    isPublished ? m.published() : m.forms__unpublished(),
  )
  const titleMenuItems = $derived.by((): HeaderTitleMenuItemConfig[] => {
    const items = [...titleMenuMetaItems]

    if (!showDeleteMenuAction) return items

    items.push({
      label: deleteMenuLabel,
      onSelect: handleDeleteToggle,
      icon: Trash2,
      class: 'bits-pattern-header__title-menu-item--danger',
      iconClass: 'bits-pattern-header__title-menu-item-icon',
    })

    return items
  })
  // ---
  /********************
   *  2. EFFECTS
   ************/
  // +++ Effects

  // Reset transient edit mode when the active admin resource changes.
  // New-resource routes are create flows and should remain interactive by default.
  $effect(() => {
    adminCtx.activeResourceType
    adminCtx.activeResourceRef
    headerCtrl.setEditing(adminCtx.activeResourceRef === NEW_REF)
  })

  // ---
  /********************
   *  3. VIEW ACTION HANDLERS
   ************/
  // +++ View Action Handlers

  // Navigate to the create flow for the current resource type.
  function handleCreate(): void {
    if (headerCtrl.state.meta.create) {
      headerCtrl.state.meta.create()
      return
    }
    const resourceType = adminCtx.activeResourceType
    if (!resourceType) return
    navigateOnAdmin(adminCtx, resourceType, NEW_REF, 'core')
  }

  // Apply free-text search changes by updating the active resource filter source of truth.
  function handleFilterChange(nextFilterText: string): void {
    const resourceType = adminCtx.activeResourceType
    if (!resourceType || !isFilterResource(resourceType)) return
    appCtx.filters.values[resourceType].text = nextFilterText
  }

  function handleFilterFocusChange(isFocused: boolean): void {
    headerCtrl.isSearchFocused = isFocused
  }

  // Focus the first visible resource row from the header search field.
  function handleAdvanceFromSearch(): void {
    const firstItem = document.querySelector(
      standalone
        ? '[data-index-action]'
        : '[data-entity-index="0"][tabindex], svelte-virtual-list-row [tabindex="0"], svelte-virtual-list-row [tabindex]',
    ) as HTMLElement | null

    firstItem?.focus()
  }

  // Cycle through the supported layout modes for the active resource index view.
  function handleAdvanceLayout(): void {
    const resourceType = presentationResourceType

    if (!resourceType) return

    const supportedModes = layoutModes

    if (supportedModes.length <= 1) return

    const currentMode = presentationListUi.state.layoutMode[
      resourceType
    ] as HeaderLayoutMode
    const currentIndex = Math.max(0, supportedModes.indexOf(currentMode))
    const nextMode = supportedModes[(currentIndex + 1) % supportedModes.length]

    presentationListUi.state.layoutMode[resourceType] = nextMode
  }

  // Toggle the resource control bar beneath the header.
  function handleControlsToggle(): void {
    const resourceType = presentationResourceType

    if (
      !resourceType ||
      (!isEmbeddedIndex &&
        !isFilterResource(resourceType) &&
        resourceType !== FirstClassResource.location)
    )
      return

    presentationListUi.state.isControlBarVisible[resourceType] =
      !presentationListUi.state.isControlBarVisible[resourceType]
  }

  /**
   * Activate the selected tab and persist its hash, including retries after a page fallback.
   * @param ref Facet exposed by the current header.
   * @returns Nothing.
   */
  function handleFacetChange(ref: string): void {
    if (typeof window === 'undefined') return

    // A page can fall back to Profile while the URL still names Fields. Restore
    // the selected facet even when there is no URL change for SvelteKit to project.
    adminCtx.setFacet(ref as FacetType)
    const url = new URL(window.location.href)
    url.hash = ref
    if (url.href === window.location.href) return

    // Each tab selection is a history entry, so Back/Forward can retrace form tabs.
    // Preserve application state without nesting SvelteKit's serialized history metadata.
    goto(url, { shallow: true, replace: false, state: page.state })
  }

  // ---
  /********************
   *  4. FORM ACTION HANDLERS
   ************/
  // +++ Form Action Handlers

  // Reset the current form, or exit a brand-new draft back to the resource index.
  function handleReset(): void {
    if (
      !isTainted &&
      adminCtx.activeResourceRef === NEW_REF &&
      adminCtx.activeResourceType !== false &&
      adminCtx.activeResourceType
    ) {
      navigateOnAdmin(adminCtx, adminCtx.activeResourceType)
      return
    }
    formActions?.reset?.()
  }

  // Toggle edit mode, or exit a new unsaved entity flow when editing is turned off.
  function handleEditingToggle(next: boolean): void {
    if (
      !next &&
      adminCtx.activeResourceRef === NEW_REF &&
      adminCtx.activeResourceType !== false &&
      adminCtx.activeResourceType
    ) {
      navigateOnAdmin(adminCtx, adminCtx.activeResourceType)
      return
    }
    headerCtrl.setEditing(next)
  }

  // Delegate save submission to the current form action contract.
  function handleSave(): void {
    formActions?.submit?.()
  }

  // Delegate delete-menu toggling to the current form action contract.
  function handleDeleteToggle(): void {
    formActions?.toggleDelete?.()
  }

  // Delegate publish-menu toggling to the current form action contract.
  function handlePublishToggle(): void {
    void formActions?.togglePublish?.()
  }

  // ---
  /********************
   *  5. VISIBILITY RESOLUTION
   ************/
  // +++ Visibility Resolution

  // Build automatic header visibility defaults from route shape and header control mode.
  const defaultVisibility = $derived.by(() => {
    const showLayoutToggle = isIndex && layoutModes.length > 1
    const showControlBarToggle =
      isIndex &&
      (isFilterResource(headerResourceType) ||
        headerResourceType === FirstClassResource.location)
    const showViewActionsBase = isIndex && (showLayoutToggle || showControlBarToggle)
    const showFormActionsBase = !isIndex
    const showViewActions =
      controlsMode === 'view'
        ? true
        : controlsMode === 'form' || controlsMode === 'none'
          ? false
          : showViewActionsBase
    const showFormActions =
      controlsMode === 'form'
        ? true
        : controlsMode === 'view' || controlsMode === 'none'
          ? false
          : showFormActionsBase

    return {
      showNew: isIndex,
      showFilter: isIndex,
      showFacets: !isIndex && facetItems.length > 0,
      showLayoutToggle,
      showControlBarToggle,
      showViewActions,
      showFormActions,
      showAvatar,
    }
  })

  // Merge page-level visibility overrides on top of adapter-derived defaults.
  const resolvedVisibility = $derived.by(() => ({
    showNew: visibility.showNew ?? defaultVisibility.showNew,
    showFilter:
      !isFormView &&
      (isReadOnlyView ||
        isHistory ||
        isEmbeddedIndex ||
        (visibility.showFilter ?? defaultVisibility.showFilter)),
    showFacets: visibility.showFacets ?? defaultVisibility.showFacets,
    showViewActions: isFormView
      ? visibility.showViewActions === true && customViewActions.length > 0
      : isHistoryView ||
        isEmbeddedIndex ||
        (visibility.showViewActions ?? defaultVisibility.showViewActions),
    // Task details use the core facet for review, but never own an editable form.
    showFormActions:
      !isTaskHeader &&
      (isFormView ||
        (!isReadOnlyView &&
          !isHistory &&
          !isEmbeddedIndex &&
          (visibility.showFormActions ?? defaultVisibility.showFormActions))),
    showAvatar: visibility.showAvatar ?? defaultVisibility.showAvatar,
    showLayoutToggle:
      visibility.showLayoutToggle ??
      (isEmbeddedIndex || defaultVisibility.showLayoutToggle),
    showControlBarToggle:
      isEmbeddedIndex ||
      (visibility.showControlBarToggle ?? defaultVisibility.showControlBarToggle),
  }))

  // ---
  /********************
   *  6. ACTION MODELS
   ************/
  // +++ Action Models

  const nextLayoutMode = $derived.by(() => {
    if (layoutModes.length <= 1) return null

    const currentIndex = Math.max(
      0,
      layoutModes.indexOf(layoutMode as HeaderLayoutMode),
    )
    return layoutModes[(currentIndex + 1) % layoutModes.length]
  })
  const nextLayoutActionMeta = $derived.by(() => toLayoutActionMeta(nextLayoutMode))
  const historyFilterCount = $derived(
    Object.values(headerCtrl.historyFilters).filter(
      value => value !== undefined && value !== '',
    ).length,
  )
  const historyControlsAction = $derived<HeaderButtonActionConfig>({
    text: historyFilterCount ? `Filters (${historyFilterCount})` : 'Filters',
    class:
      historyFilterCount || headerCtrl.historyFiltersVisible ? 'bg-base-content/6' : '',
    icon: headerCtrl.historyFiltersVisible ? FunnelX : Funnel,
    style: 'ghost',
    color: 'neutral',
    alwaysHideLabel: true,
    attrs: {
      'aria-expanded': headerCtrl.historyFiltersVisible,
      'aria-pressed': headerCtrl.historyFiltersVisible,
    },
    onClick: () => {
      headerCtrl.historyFiltersVisible = !headerCtrl.historyFiltersVisible
    },
  })
  const controlsAction = $derived.by((): HeaderButtonActionConfig | undefined => {
    if (!resolvedVisibility.showControlBarToggle) return undefined

    return {
      text: m.menu_filters(),
      class: 'px-4',
      color: 'neutral',
      style: 'ghost',
      icon: isControlBarVisible ? FunnelX : Funnel,
      alwaysHideLabel: true,
      hideLabelInstantly: true,
      disabled: !indexControlsReady,
      onClick: standalone?.toggleFilters ?? handleControlsToggle,
      attrs: standalone ? { 'aria-pressed': standalone.visible } : undefined,
    }
  })
  const layoutAction = $derived.by((): HeaderButtonActionConfig | undefined => {
    if (!resolvedVisibility.showLayoutToggle || layoutModes.length <= 1)
      return undefined
    if (!nextLayoutActionMeta) return undefined

    return {
      text: nextLayoutActionMeta.text,
      class: 'px-4',
      color: 'neutral',
      style: 'ghost',
      icon: nextLayoutActionMeta.icon,
      alwaysHideLabel: true,
      hideLabelInstantly: true,
      disabled: !indexControlsReady,
      onClick: standalone?.toggleLayout ?? handleAdvanceLayout,
    }
  })
  const featuresAction = $derived.by((): HeaderButtonActionConfig | null => {
    if (formActions?.featuresAction) return formActions.featuresAction
    const resourceType = adminCtx.activeResourceType
    const resourceRef = adminCtx.activeResourceRef
    if (
      !resourceRef ||
      resourceRef === NEW_REF ||
      (resourceType !== FirstClassResource.organisation &&
        resourceType !== FirstClassResource.project &&
        resourceType !== FirstClassResource.layer &&
        resourceType !== FirstClassResource.location)
    )
      return null

    return {
      text: m.omni__title_features(),
      icon: FeatureIcon,
      disabled: isEditing || isInFlight,
      style: adminCtx.activeFacet === 'features' ? 'soft' : 'outline',
      onClick: () =>
        resourceType === FirstClassResource.location
          ? handleFacetChange('features')
          : navigateOnAdmin(adminCtx, resourceType, resourceRef, 'features'),
    }
  })
  // Reuse the permitted Users facet so its action keeps the same visibility and navigation.
  const usersAction = $derived.by((): HeaderButtonActionConfig | null => {
    const usersFacet = facetItems.find(item => item.ref === 'users')
    if (!usersFacet) return null

    return {
      text: usersFacet.label,
      icon: usersFacet.icon,
      disabled: isEditing || isInFlight || usersFacet.disabled,
      style:
        (customActiveFacet ?? adminCtx.activeFacet) === 'users' ? 'soft' : 'outline',
      onClick: () => (customFacetChangeHandler ?? handleFacetChange)('users'),
    }
  })
  // History uses the permitted facet destination outside the editing tabs.
  const historyAction = $derived.by((): HeaderButtonActionConfig | null => {
    const facet = facetItems.find(item => item.ref === 'updates')
    if (!facet && !isHistoryView) return null
    return {
      text: facet?.label ?? 'History',
      icon: ClockIcon,
      disabled: isEditing || isInFlight || facet?.disabled,
      style: isHistory || isChangelog ? 'soft' : 'outline',
      attrs: { 'aria-current': isHistory || isChangelog ? 'page' : undefined },
      onClick: () => (customFacetChangeHandler ?? handleFacetChange)('updates'),
    }
  })
  // Shared history controls retain their slots while route-owned handlers are replaced.
  const historyToolbarActions = $derived.by((): HeaderButtonActionConfig[] =>
    [
      { id: 'history-refresh', text: 'Refresh', icon: RefreshIcon },
      {
        id: 'history-expand',
        text: 'Expand all',
        icon: ExpandIcon,
        attrs: { 'aria-expanded': false },
      },
    ].map(slot => {
      // Outgoing route controls must not override the destination's loading state.
      const action = navigating.to
        ? undefined
        : customViewActions.find(item => item.id === slot.id)
      return {
        ...slot,
        ...action,
        class: 'size-11! shrink-0 p-0!',
        alwaysHideLabel: true,
        hideLabelInstantly: true,
        disabled: !action || Boolean(navigating.to) || action.disabled,
        onClick: navigating.to ? undefined : action?.onClick,
      }
    }),
  )
  const historyFilterAction = $derived<HeaderButtonActionConfig>(
    isChangelog
      ? (customViewActions.find(action => action.id === 'history-filters') ?? {
          text: 'Filters',
          icon: Funnel,
          disabled: true,
          alwaysHideLabel: true,
        })
      : historyControlsAction,
  )
  // History scope switches between the resource and its authorized hierarchy.
  const historyScopeContent = $derived.by((): HeaderLayoutRegionConfig | undefined => {
    const resourceType = adminCtx.activeResourceType
    const resourceRef = adminCtx.activeResourceRef
    if (
      (!isHistory && !isChangelog) ||
      !resourceType ||
      !resourceRef ||
      resourceRef === NEW_REF ||
      !['organisation', 'project', 'layer'].includes(resourceType)
    )
      return undefined
    return {
      component: HistoryScopeToggle,
      props: {
        includeDescendants: isChangelog,
        onSelect: (includeDescendants: boolean) => {
          if (includeDescendants === isChangelog) return
          if (includeDescendants) {
            void goto(
              `/admin/${ResourcePath[resourceType]}/${encodeURIComponent(resourceRef)}/changelog`,
            )
          } else {
            navigateOnAdmin(adminCtx, resourceType, resourceRef, 'updates')
          }
        },
      },
    }
  })
  const primaryAction = $derived.by((): HeaderButtonActionConfig | null => {
    if (!canEdit || (showDeleteAction && isDeleted)) return null

    return {
      text: !isEditing ? m.forms__edit() : isTainted ? m.forms__reset() : m.cancel(),
      color: 'neutral',
      style: isEditing ? 'ghost' : 'soft',
      icon: isEditing && isTainted ? RotateCcw : isEditing ? X : Pencil,
      class: 'bits-pattern-header__form-action-main',
      disabled: disableEdit || isInFlight,
      onClick: () => {
        if (!isEditing) {
          handleEditingToggle(true)
          return
        }

        if (!isTainted) {
          handleReset()
          handleEditingToggle(false)
          return
        }

        handleReset()
      },
    }
  })
  const saveAction = $derived.by((): HeaderButtonActionConfig | null => {
    if (!isEditing || !canEdit) return null

    return {
      text: m.forms__save(),
      color: 'primary',
      style: 'none',
      icon: isSubmitting ? LoaderCircle : Save,
      class: 'bits-pattern-header__form-action-publish',
      // Let submit revalidate the current draft and focus errors, including after a save.
      disabled:
        disableEdit || Boolean(formActions?.disableSave) || !isTainted || isInFlight,
      onClick: handleSave,
    }
  })
  const deleteAction = $derived.by((): HeaderButtonActionConfig | null => {
    if (!(showDeleteAction && isDeleted)) return null

    return {
      text: m.forms__restore(),
      color: 'warning',
      style: 'ghost',
      icon: isDeleting ? LoaderCircle : Undo2,
      disabled: isInFlight,
      onClick: handleDeleteToggle,
    }
  })
  const publishAction = $derived.by((): HeaderActionConfig | null => {
    if (isDeleted || !showPublishAction) return null

    if (canPublish) {
      return {
        kind: 'button' as const,
        text: isPublished ? m.forms__unpublish() : m.forms__publish(),
        color: isPublished ? ('neutral' as const) : ('primary' as const),
        style: isPublished ? ('outline' as const) : ('none' as const),
        icon: isPublishing ? LoaderCircle : isPublished ? EyeOff : Upload,
        class: 'bits-pattern-header__form-action-publish',
        disabled: isPublishBlocked,
        onClick: handlePublishToggle,
      }
    }

    return {
      kind: 'status' as const,
      text: publishStatusLabel,
      icon: isPublished ? Eye : EyeOff,
      class: 'bits-pattern-header__form-action-publish',
      ariaLive: 'polite' as const,
    }
  })

  // Keep the authorized Preview slot across tabs while the current form rebinds its handler.
  const previewAction = $derived.by((): HeaderButtonActionConfig | null => {
    if (isDeleted || (!formActions?.preview && !hasCachedPreview)) return null
    return {
      text: m.publication_preview__button(),
      color: 'neutral',
      style: 'outline',
      icon: Eye,
      disabled: isEditing || isInFlight || !formActions?.preview,
      onClick: formActions?.preview ?? undefined,
    }
  })

  const titleMenuAction = $derived.by(() => ({
    // Tasks never expose title-menu actions, even if shared header state is stale.
    isVisible: !isTaskHeader && titleMenuItems.length > 0,
    ariaLabel: resolvedHeaderTitle
      ? `${resolvedHeaderTitle} actions`
      : 'Header actions',
    items: isTaskHeader ? [] : titleMenuItems,
  }))

  const titleConfig = $derived.by(() => ({
    text: resolvedHeaderTitle,
    icon: (headerIcon ?? undefined) as Component | undefined,
    iconHoverColor: headerIconHoverColor,
    href: headerHref,
    crumbs:
      headerCtrl.draftCrumbs ?? (customCrumbs.length > 0 ? customCrumbs : stableCrumbs),
    menuAction: titleMenuAction,
  }))

  const inlineViewActionContent = $derived(headerCtrl.state.meta.viewActionContent)
  const renderedControlBar = $derived.by(() => headerCtrl.state.layout.controlBar)

  // ---
  /********************
   *  7. PUBLIC CONTRACT
   ************/
  // +++ Public Contract

  // Materialize the final prop object expected by the stateless header pattern.
  const headerProps = $derived<HeaderProps>({
    query: isHistory
      ? headerCtrl.historyQuery
      : (headerCtrl.state.search?.query ?? query),
    title: titleConfig,
    newAction: {
      isCreatable: resolvedVisibility.showNew,
      onCreate: handleCreate,
      label: headerCtrl.state.meta.createOptions?.label,
      disabled: headerCtrl.state.meta.createOptions?.disabled,
    },
    filter: {
      isFilterable: resolvedVisibility.showFilter,
      placeholder: isHistory
        ? 'Search history'
        : (headerCtrl.state.search?.placeholder ?? 'Filter resources'),
      debounceMs: 150,
      onFilter: isHistory
        ? (value: string) => {
            headerCtrl.historyQuery = value
          }
        : (headerCtrl.state.search?.onFilter ?? handleFilterChange),
      onFocusChange: handleFilterFocusChange,
      onAdvanceFromSearch: handleAdvanceFromSearch,
      leading: standalone ? inlineViewActionContent : null,
    },
    facets: {
      items: resolvedVisibility.showFacets ? facetItems : [],
      active: customActiveFacet ?? adminCtx.activeFacet,
      onFacetChange: customFacetChangeHandler ?? handleFacetChange,
    },
    viewActions: {
      isVisible: resolvedVisibility.showViewActions,
      controlsAction: isHistoryView
        ? { ...historyFilterAction, class: 'size-11! shrink-0 p-0!' }
        : (controlsAction ?? customViewActions[0]),
      layoutAction: isHistory || isChangelog ? undefined : layoutAction,
      trailingContent: historyScopeContent,
      extraActions: isHistoryView
        ? historyToolbarActions
        : isIndexFacet && !headerCtrl.state.search?.indexView
          ? []
          : controlsAction
            ? customViewActions
            : customViewActions.slice(1),
      content:
        standalone ||
        isHistoryView ||
        (isIndexFacet && headerResourceType !== FirstClassResource.location)
          ? null
          : inlineViewActionContent,
    },
    taskActions: {
      isVisible:
        customTaskActions.length > 0 || Boolean(customTaskActionContent?.component),
      actions: customTaskActions,
      content: customTaskActionContent,
    },
    formActions: {
      isVisible: resolvedVisibility.showFormActions,
      primaryAction,
      content: formActions?.content ?? null,
      relatedActions: formActions?.relatedActions,
      locationsAction: formActions?.locationsAction ?? null,
      featuresAction,
      usersAction,
      historyAction,
      changelogAction: null,
      saveAction,
      deleteAction,
      publishAction,
      publishPrompt: formActions?.publishPrompt ?? null,
      previewAction,
    },
    avatar: {
      isVisible: resolvedVisibility.showAvatar,
      name: currentUserName,
      src: currentUserImage,
      alt: currentUserName ?? 'Current user',
      transitionDirection: 'right',
      onClick: () => appCtx.panels.togglePanel(Panel.settings),
    },
    controlBar: isHistory ? null : renderedControlBar,
    footer: headerCtrl.state.layout.footer,
  })

  // Expose the fully derived header prop contract to the consuming layout.
  return {
    // Read the fully derived header prop contract lazily from the adapter.
    getHeaderProps: () => headerProps,
  }
  // ---
}
