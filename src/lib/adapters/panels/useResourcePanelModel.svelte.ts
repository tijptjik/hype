// SVELTE
import { onMount } from 'svelte'
import { page } from '$app/state'
// MESSAGING
import { isMessagingInboxPath } from '#lib/messaging/organisation-selection.js'
import { getMessagingOrganisations } from '#lib/api/messaging.remote.js'
// UI
import { toast } from 'svelte-sonner'
// ANALYTICS
import { trackClientProductUsage } from '#lib/analytics/clientProductUsage.js'
// LIB
import { ADMIN_PATH, isMobile } from '#lib/constants.js'
// I18N
import { getI18n, m } from '#lib/i18n.js'
// LABELS
import { getResourcePanelShortName } from './resourcePanelLabels'
import { getProjectDisplayName } from '#lib/projectNames.js'
// CONTEXT
import { getSurfaceNavigation } from '#lib/context/surfaceNavigation.svelte.js'
import { usePanelResources } from '#lib/context/panel-resources.svelte.js'
// NAVIGATION
import {
  getSupportedFacetForResource,
  navigateOnAdminById,
  navigateOnAdmin,
  navigate,
} from '#lib/navigation/index.js'
// ENUMS
import { FirstClassResource, OmniMode, Panel, ResourcePath } from '#lib/enums.js'
// TYPES
import type { ResourceViewCtx } from '#lib/context/resourceView.svelte.js'
import type { AdminCtx } from '#lib/context/admin.svelte.js'
import type { OmniCtx } from '#lib/context/omni.svelte.js'
import type {
  ResourcePanelModel,
  ResourcePanelRow,
  ResourcePanelSection,
} from '#lib/bits/patterns/resourcePanel/index.js'
import type { Resource } from '#lib/types.js'
import type { PanelResourceType } from '#lib/api/services/resourcePage.types.js'

/**
 * Maps shared cache queries and selection/navigation intent into a render-only panel.
 * @param app - Route-owned application context.
 * @param mode - Public prism selection or administration navigation.
 * @param admin - Administration navigation context when applicable.
 * @param omni - Map feature-card navigation context when applicable.
 * @returns Controlled panel state, rows and callbacks; no context reaches the pattern.
 * @remarks Native queries stay in this adapter so panel and index mutations share cache handles.
 */
export function useResourcePanelModel(
  app: ResourceViewCtx,
  mode: 'admin' | 'prisms',
  admin?: AdminCtx,
  omni?: OmniCtx,
): ResourcePanelModel {
  const navigation = admin?.navigation ?? getSurfaceNavigation()
  const panelType = mode === 'admin' ? Panel.admin : Panel.prisms
  const messaging = $derived(
    mode === 'admin' && isMessagingInboxPath(page.url.pathname),
  )
  let messagingOrganisationIds = $state<Set<string> | null>(null)
  let messagingScopeError = $state(false)
  let messagingRetry = $state(0)
  let search = $state({ organisation: '', project: '', layer: '' })
  let tall = $state(false)
  onMount(() => {
    tall = window.innerHeight > 1000
  })
  const types = ['organisation', 'project', 'layer'] as const
  const lists = types.map(type =>
    usePanelResources(
      app,
      type,
      () => search[type],
      'panel',
      () =>
        // Admin scope is synchronized before initialization permits sidebar reads.
        mode === 'admin'
          ? Boolean(app.isInitialised && admin?.isInitialised)
          : app.panels.isPanelOpen(panelType) ||
            app.panels.isPanelOpenVisually(panelType),
    ),
  )

  // Compact panel rows omit hub ownership; use the server-authorised list shared with the inbox.
  $effect(() => {
    if (!messaging) return
    app.account.revision
    messagingRetry
    let current = true
    messagingOrganisationIds = null
    messagingScopeError = false
    void (async () => {
      try {
        const query = getMessagingOrganisations({ meta: { isAdminRequest: true } })
        await query.refresh()
        const organisations = await query
        if (current)
          messagingOrganisationIds = new Set(
            organisations.map(organisation => organisation.id),
          )
      } catch {
        if (current) {
          messagingOrganisationIds = new Set()
          messagingScopeError = true
        }
      }
    })()
    return () => {
      current = false
    }
  })

  /**
   * Handles rejected UI actions while preserving the query's error and retry state.
   * @param action - Selection, refresh or navigation requested by a panel control.
   * @returns Completion after success or visible failure feedback.
   * @remarks Selection may already have changed before a dependent query fails;
   * do not replay the toggle or roll back newer user selections.
   */
  async function runAction(action: () => void | Promise<void>): Promise<void> {
    try {
      await action()
    } catch (error) {
      console.error('[Resource panel] Action failed:', error)
      toast.error(m.resource_action_failed())
    }
  }

  /** Keeps feature-card navigation consistent after disabling or isolating its layer. */
  function closeExcludedFeature(): void {
    const active = omni?.appCtx.getActiveFeature()
    if (active && !app.scope.prisms.layer.includes(active.layerId)) {
      navigate('/')
      omni?.setMode(OmniMode.search)
    }
  }

  /**
   * Matches detail routes against the row's identity, including code-based URLs.
   * @param type - Resource level represented by the row.
   * @param id - Row identity from the authorised panel collection.
   * @returns Whether this row owns the current detail view.
   */
  function isActiveResource(type: PanelResourceType, id: string): boolean {
    if (navigation.getActiveResourceType() !== type) return false
    if (navigation.getActiveResourceId() === id) return true
    // Panel collections carry codes even before the separate detail cache indexes them.
    const resource = lists[types.indexOf(type)].rows.find(row => row.id === id)
    return Boolean(
      resource &&
        'code' in resource &&
        resource.code === navigation.getActiveResourceRef(),
    )
  }

  /**
   * Executes the resource's primary map-selection or administration action.
   * @param type - Resource level whose defaults or layer selection should change.
   * @param id - Selected resource identity.
   * @returns Completion of selection or navigation.
   * @remarks Public row clicks leave organisation and project prism filters unchanged.
   */
  async function primary(type: PanelResourceType, id: string): Promise<void> {
    if (messaging && type === 'organisation') {
      await app.scope.selectOrganisation(id)
      return
    }
    if (mode === 'admin') {
      // Compact dots remove an existing prism even when another detail page is open.
      if (
        (app.panels.isPanelNarrow(Panel.admin) &&
          app.scope.prisms[type].includes(id)) ||
        isActiveResource(type, id)
      )
        await toggle(type, id)
      else if (admin)
        await navigateOnAdminById(
          admin,
          FirstClassResource[type],
          id,
          getSupportedFacetForResource(
            FirstClassResource[type],
            navigation.getActiveFacet(),
          ),
        )
      return
    }
    if (type === 'organisation') {
      trackClientProductUsage({ event: 'organisation.click', entityId: id })
      if (app.scope.isOrganisationDefaultLayersActive(id))
        await app.scope.deactivateOrganisationLayers(id)
      else await app.scope.addOrganisationDefaultLayers(id)
    } else if (type === 'project') {
      if (app.scope.isProjectDefaultLayersActive(id))
        await app.scope.deactivateProjectLayers(id)
      else await app.scope.addProjectDefaultLayers(id)
    } else {
      await app.scope.toggleLayer(id)
      closeExcludedFeature()
    }
  }

  /**
   * Toggles a pin/prism without confusing selection with current page membership.
   * @param type - Hierarchy level to filter, or active layer to toggle.
   * @param id - Resource identity.
   * @returns Completion of the dependent refresh.
   * @remarks Organisation and project filters do not activate default layers.
   */
  async function toggle(type: PanelResourceType, id: string): Promise<void> {
    if (type === 'organisation') {
      if (messaging) await app.scope.selectOrganisation(id)
      else await app.scope.toggleOrganisation(id)
    } else if (type === 'project') {
      await app.scope.toggleProject(id)
    } else {
      await app.scope.toggleLayer(id)
      closeExcludedFeature()
    }
  }

  /**
   * Builds directly joined breadcrumb labels and action callbacks for visible rows.
   * @param type - Resource level to present.
   * @param index - Corresponding query-list index.
   * @returns Rows sorted with prism selections first in admin, or selections and enabled layers first on maps.
   */
  function rows(type: PanelResourceType, index: number): ResourcePanelRow[] {
    const selected = app.scope.prisms[type]
    return lists[index].rows
      .filter(row => {
        if (row.isArchived) return false
        if (!messaging || type !== 'organisation') return true
        return messagingOrganisationIds?.has(row.id) ?? false
      })
      .map(resource => {
        const record = resource as unknown as Resource
        const name = getI18n(record, 'name', app.getUserPreferences())
        const hierarchy = app.getHierarchySync(
          record as Parameters<ResourceViewCtx['getHierarchySync']>[0],
        )
        const organisationName =
          type !== 'organisation' && hierarchy.organisation
            ? getResourcePanelShortName(
                hierarchy.organisation,
                app.getUserPreferences(),
                hierarchy.organisation.code,
              )
            : ''
        const projectName =
          type === 'layer'
            ? getProjectDisplayName(hierarchy.project, app.getUserPreferences(), {
                inOrganisationContext: Boolean(organisationName),
              })
            : null
        const breadcrumbs = [organisationName, projectName].filter(
          (label): label is string => Boolean(label),
        )
        const pinned = selected.includes(resource.id)
        const active = messaging ? pinned : isActiveResource(type, resource.id)
        const enabled =
          mode === 'admin'
            ? pinned
            : type === 'organisation'
              ? app.scope.isOrganisationDefaultLayersActive(resource.id)
              : type === 'project'
                ? app.scope.isProjectDefaultLayersActive(resource.id)
                : pinned
        return {
          id: resource.id,
          name,
          shortName: getResourcePanelShortName(record, app.getUserPreferences(), name),
          breadcrumbs,
          published: resource.isPublished,
          selected: pinned,
          active,
          enabled,
          exclusive: messaging && type === 'organisation',
          primaryLabel: messaging
            ? `Select ${name} messaging inbox`
            : mode === 'admin'
              ? active || (app.panels.isPanelNarrow(Panel.admin) && pinned)
                ? pinned
                  ? m.panel__unpin({ name })
                  : m.panel__pin({ name })
                : m.panel__open({ name })
              : enabled
                ? m.panel__deactivate_layer({ name })
                : m.panel__activate_layer({ name }),
          toggleLabel: messaging
            ? `Select ${name} exclusively`
            : pinned
              ? m.panel__unpin({ name })
              : m.panel__pin({ name }),
          onPrimary: () => runAction(() => primary(type, resource.id)),
          onToggle: () => runAction(() => toggle(type, resource.id)),
          ...(mode === 'prisms' && type === 'layer'
            ? {
                onIsolate: () =>
                  runAction(async () => {
                    await app.scope.isolateLayer(resource.id)
                    closeExcludedFeature()
                    if (isMobile()) app.panels.closePanel(panelType)
                  }),
              }
            : {}),
        }
      })
      .sort((a, b) => {
        // Active map layers share the scope's order so the first visible row owns the basemap.
        if (mode === 'prisms' && type === 'layer' && a.selected && b.selected)
          return selected.indexOf(a.id) - selected.indexOf(b.id)
        return (
          Number(b.selected || (mode === 'prisms' && b.enabled)) -
          Number(a.selected || (mode === 'prisms' && a.enabled))
        )
      })
  }

  const sections: ResourcePanelSection[] = types.map((type, index) => ({
    id: type,
    get title() {
      return type === 'organisation'
        ? m.maps__organisations()
        : type === 'project'
          ? m.maps__projects()
          : m.maps__layers()
    },
    get search() {
      return search[type]
    },
    get rows() {
      return rows(type, index)
    },
    get reorderIds() {
      return mode === 'prisms' && type === 'layer' ? app.scope.prisms.layer : undefined
    },
    onMove:
      mode === 'prisms' && type === 'layer'
        ? (id, destination) => app.scope.moveLayer(id, destination)
        : undefined,
    get loading() {
      return (
        !app.isInitialised ||
        (mode === 'admin' && !admin?.isInitialised) ||
        lists[index].searchPending ||
        (messaging && messagingOrganisationIds === null)
      )
    },
    get error() {
      return Boolean(lists[index].error) || (messaging && messagingScopeError)
    },
    get viewKey() {
      return lists[index].viewKey
    },
    get defaultOpen() {
      return mode === 'admin' || tall
    },
    get isIndexActive() {
      return (
        Boolean(admin) &&
        page.url.pathname.replace(/\/$/, '') === `${ADMIN_PATH}/${ResourcePath[type]}`
      )
    },
    onSearch: value => {
      search[type] = value
    },
    onReset: () => {
      if (!app.scope.prisms[type].length) app.panels.closePanel(panelType)
      else
        void runAction(() => {
          if (type === 'organisation') return app.scope.resetOrganisations()
          if (type === 'project') return app.scope.resetProjects()
          return app.scope.resetLayers()
        })
    },
    onNext: () => lists[index].list.next(),
    onRetry: () => {
      lists[index].retry()
      if (messaging) messagingRetry++
    },
    onVisible: visible => {
      lists[index].list.visibleIds = new Set(visible.map(row => row.id))
    },
    get onNavigate() {
      return admin && !messaging
        ? () => navigateOnAdmin(admin, FirstClassResource[type])
        : undefined
    },
  }))
  return {
    get panel() {
      return {
        panelType,
        position: 'left' as const,
        inline: mode === 'admin' || app.isAdmin(),
        scrollable: false,
        isAdmin: mode === 'admin',
        isNarrow: mode === 'admin' && app.panels.isPanelNarrow(Panel.admin),
      }
    },
    get open() {
      return (
        app.panels.isPanelOpen(panelType) ||
        app.panels.isPanelOpenVisually(panelType) ||
        (mode === 'admin' && app.panels.isPanelNarrow(Panel.admin))
      )
    },
    get title() {
      return mode === 'admin' ? m.menu_admin() : m.maps__title()
    },
    get sections() {
      return messaging
        ? sections.filter(section => section.id === 'organisation')
        : sections
    },
    onClose: () => {
      if (mode === 'admin') {
        app.panels.closePanelVisually(panelType)
        app.panels.togglePanel(panelType)
      } else app.panels.closePanel(panelType)
    },
    // Map pages refresh silently while the user explores; only failures need panel feedback.
    get loadError() {
      return mode === 'prisms' && app.queries.featureLoadState === 'error'
    },
    onRetryFeatures: () => {
      void app.queries.refreshFeatures(false).catch(() => {})
    },
  }
}
