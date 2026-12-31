// SVELTE
import { page } from '$app/state'
import { goto } from '$app/navigation'
// INDOOR
import {
  searchPremises,
  findStation,
  stations,
  premisesPath,
  premisesCode,
} from '#lib/indoor/registry.js'
// CONTEXT
import { usePanelResources } from '#lib/context/panel-resources.svelte.js'
import { stationLines } from '#lib/routing/mtrLines.js'
// SEARCH
import { matchesResourceIndexSearch } from '#lib/resources/indexQuery.js'
// UI
import { toast } from 'svelte-sonner'
// AUTHORIZATION
import { hasDurableAccount, requestAccountUpgrade } from '#lib/auth/upgrade.js'
// SERVICES
import { initAddNewFeature } from '#lib/client/services/feature.js'
// CONTEXT
import type { AppCtx } from '#lib/context/app.svelte.js'
import { dismissActiveFeatureNavigation, navigate } from '#lib/navigation/index.js'
import type { OmniCtx } from '#lib/context/omni.svelte.js'
import type { ResponsiveCtx } from '#lib/context/responsive.svelte.js'
// ENUMS
import { OmniCollection, OmniMode } from '#lib/enums.js'
// CONTEXT
import { hasElevatedChrome } from '#lib/layout/chrome.js'
// I18N
import { getI18n, m } from '#lib/i18n.js'
// TYPES
import type { Feature } from '#lib/db/zod/schema/feature.types.js'
import type {
  OmnibarProps,
  OmnibarResultSection,
} from '#lib/bits/patterns/bars/omnibar/index.js'
import type { DeepPartial, Locale, LocaleKey, Resource } from '#lib/types.js'
import type { NewFeatureTask } from '#lib/api/services/taskCreation.types.js'
// SEARCH POLICY
import { OMNIBAR_SEARCH_POLICY } from '#lib/bits/patterns/bars/omnibar/searchBudget.js'
// UTILS
import { getOmnibarAvailableViewportHeight } from '#lib/bits/patterns/bars/omnibar/omnibar.utils.js'

const COLLECTION_OPEN_DELAY_MS = 2000

/**
 * Adapter that maps app, omni, and responsive context state into the omnibar pattern API.
 * @param appCtx Shared app context for active resources and i18n labels.
 * @param omniCtx Omni domain context for search/navigation actions.
 * @param responsiveCtx Responsive context for elevated chrome and layout offsets.
 * @param getMapCenter Optional camera capability supplied by the public route.
 * @returns Omnibar model exposing `getOmnibarProps()` for `<Omnibar />`.
 */
export function useOmnibarModel(
  appCtx: AppCtx,
  omniCtx: OmniCtx,
  responsiveCtx: ResponsiveCtx,
  getMapCenter?: () => [number, number] | null,
): {
  getOmnibarProps: () => OmnibarProps
} {
  let premisesExpanded = $state<'station' | 'mall' | null>(null)
  // Keep collection rows and navigation indices in the same displayed-title order.
  const stationWalkItems = $derived(
    stations
      .map(station => ({
        id: station.id,
        label: getI18n(station, 'name', appCtx.view.getUserPreferences()),
        lineBadges: stationLines(station.id).map(line => ({
          id: line.id,
          color: line.color,
          label: getI18n(line, 'name', appCtx.view.getUserPreferences()),
        })),
      }))
      .sort(
        (left, right) =>
          left.label.localeCompare(right.label) || left.id.localeCompare(right.id),
      ),
  )
  const stationWalkIndex = $derived(
    /^\/(?:premises|buildings)\//.test(page.url.pathname) &&
      page.url.searchParams.get('walk') === 'mtr-stations'
      ? stationWalkItems.findIndex(
          station => station.id === premisesCode(page.url.pathname.split('/')[2] ?? ''),
        )
      : -1,
  )

  /** Opens one member of the temporary station walk. @param index Displayed-title position. @returns Nothing. */
  function selectStationWalkIndex(index: number): void {
    const station = stationWalkItems[index]
    if (!station) return
    omniCtx.closeTray()
    void goto(`${premisesPath(station.id)}?walk=mtr-stations`)
  }

  /** Leaves the temporary walk while retaining the current premises. @returns Nothing. */
  function closeStationWalk(): void {
    omniCtx.resetToSearch(false)
    const url = new URL(page.url.href)
    url.searchParams.delete('walk')
    void goto(url)
  }
  const resourceTypes = ['layer', 'project', 'organisation'] as const
  const resourceLists = resourceTypes.map(type =>
    usePanelResources(
      appCtx.view,
      type,
      () => omniCtx.searchQueryTerm,
      'panel',
      () => omniCtx.state.isTrayOpen && Boolean(omniCtx.searchQueryTerm.trim()),
      0,
    ),
  )

  /**
   * Activates a search result or applies its independent filter control.
   * @param type Resource hierarchy level.
   * @param id Selected resource identity.
   * @param control Whether the separate filter/target control was pressed.
   * @returns Completion after the scope and its dependent queries update.
   */
  async function selectResource(
    type: (typeof resourceTypes)[number],
    id: string,
    control = false,
  ): Promise<void> {
    const scope = appCtx.view.scope
    try {
      if (type === 'layer') {
        if (control) await scope.isolateLayer(id)
        else if (!scope.prisms.layer.includes(id)) await scope.toggleLayer(id)
      } else if (type === 'project') {
        if (control) await scope.toggleProject(id)
        else if (!scope.isProjectDefaultLayersActive(id))
          await scope.activateProjectWithDefaultLayers(id)
      } else {
        if (control) await scope.toggleOrganisation(id)
        else if (!scope.isOrganisationDefaultLayersActive(id))
          await scope.activateOrganisationWithDefaultLayers(id)
      }
      const feature = appCtx.getActiveFeature()
      if (feature && !scope.prisms.layer.includes(feature.layerId)) {
        navigate('/')
        omniCtx.setMode(OmniMode.search)
      }
      if (!control) omniCtx.closeTray()
    } catch (error) {
      console.error('[Omni search] Resource action failed:', error)
      toast.error(m.resource_action_failed())
    }
  }

  /**
   * Projects matching authorized resource rows in specific-to-broad order.
   * @returns Matching resource rows with independent controls; the shared policy allocates previews.
   */
  function getResourceSections(): Omit<OmnibarResultSection, 'limit'>[] {
    if (!omniCtx.searchQueryTerm.trim()) return []
    const scope = appCtx.view.scope
    return resourceTypes.map((type, index) => ({
      collectionType: type,
      loading: resourceLists[index].searchPending,
      onSelection: (id: string) => void selectResource(type, id),
      results: resourceLists[index].rows
        .filter(
          row =>
            !row.isArchived && matchesResourceIndexSearch(row, omniCtx.searchQueryTerm),
        )
        .map(row => {
          const name = getI18n(
            row as Resource,
            'name',
            appCtx.view.getUserPreferences(),
          )
          const selected = scope.prisms[type].includes(row.id)
          return {
            ref: row.id,
            name,
            count: 0,
            collectionType: type,
            enabled:
              type === 'layer'
                ? selected
                : type === 'project'
                  ? scope.isProjectDefaultLayersActive(row.id)
                  : scope.isOrganisationDefaultLayersActive(row.id),
            control: {
              kind: type === 'layer' ? ('target' as const) : ('filter' as const),
              label:
                type === 'layer'
                  ? m.panel__isolate_layer({ name })
                  : selected
                    ? m.panel__unpin({ name })
                    : m.panel__pin({ name }),
              pressed: type === 'layer' ? undefined : selected,
              onClick: () => void selectResource(type, row.id, true),
            },
          }
        }),
    }))
  }

  type FeatureNavigationSource =
    | Feature
    | import('#lib/db/zod/schema/feature.types.js').FeatureFromCollection
    | DeepPartial<NewFeatureTask>['feature']
    | null
    | undefined

  /**
   * Normalizes feature-like navigation sources so the omnibar can read both
   * persisted features and in-progress new-feature drafts through one path.
   * @param source Active feature or draft feature payload.
   * @returns The localized i18n container used by navigation title helpers.
   */
  function getFeatureNavigationI18n(
    source: FeatureNavigationSource,
  ): Feature['i18n'] | null | undefined {
    return source?.i18n as Feature['i18n'] | null | undefined
  }

  /**
   * Resolve feature text for navigation chrome across locale fallbacks.
   * Titles follow the same translation preferences as feature cards; address
   * labels may explicitly allow generated geocoding results.
   * @param source Feature-like payload to read translated fields from.
   * @param field I18n field name to resolve.
   * @param fallback Fallback text if no value exists.
   * @param allowGenerated Whether generated translations are acceptable.
   * @returns The best available field value for the current locale order.
   */
  function getFeatureNavigationText(
    source: FeatureNavigationSource,
    field: 'displayAddress' | 'title',
    fallback: string,
    allowGenerated: boolean,
  ): string {
    const i18n = getFeatureNavigationI18n(source)

    if (!i18n) {
      return fallback
    }

    return getI18n(
      { i18n },
      field,
      appCtx.view.getUserPreferences(),
      fallback,
      allowGenerated,
    )
  }

  function handleSearchTermChange(value: string): void {
    premisesExpanded = null
    omniCtx.setSearchTerm(value)

    if (value !== '' && !omniCtx.state.isTrayOpen) {
      omniCtx.openTray()
    }
  }

  function handleToggleTray(): void {
    if (omniCtx.state.isTrayOpen) {
      omniCtx.closeTray()
      return
    }

    omniCtx.openTray()
  }

  function handleToggleCard(): void {
    omniCtx.closeTray()
    omniCtx.toggleCard()
  }

  function handleNavigationClose(): void {
    if (omniCtx.isNewFeatureMode) {
      omniCtx.cancelNewFeature()
      return
    }

    const didDismiss = dismissActiveFeatureNavigation({
      hasActiveFeature: Boolean(appCtx.getActiveFeature()),
      isCardOpen: omniCtx.state.isCardOpen,
      closeCard: () => {
        omniCtx.closeCard()
      },
      resetActiveFeature: () => appCtx.resetActiveFeature(),
      resetToSearch: () => omniCtx.resetToSearch(),
      setIntentionallyClosing: value => {
        omniCtx.isIntentionallyClosing = value
      },
    })

    if (didDismiss) {
      return
    }
  }

  function handleDismiss(): void {
    if (omniCtx.state.mode === OmniMode.search) {
      omniCtx.clearSearchOrCloseTray()
      return
    }

    omniCtx.close()
  }

  function handleSelectCollectionIndex(index: number): void {
    omniCtx.setMode(OmniMode.navigation, { openCard: false })
    omniCtx.navToIndex(index)

    setTimeout(() => {
      omniCtx.openCard()
    }, COLLECTION_OPEN_DELAY_MS)
  }

  function getCollectionMetaText(): string {
    const activeFeature = appCtx.getActiveFeature()
    const collection = appCtx.getActiveCollection()

    if (omniCtx.isNewFeatureMode) {
      return m.smart_crazy_cuckoo_play()
    }

    if (omniCtx.isFeatureMode) {
      return getFeatureNavigationText(activeFeature, 'displayAddress', '', true)
    }

    if (!collection) return ''

    const collectionTitle = getI18n(
      collection.i18n as Record<Locale | LocaleKey, { name: string }>,
      'name',
      appCtx.view.getUserPreferences(),
      m.location(),
    )

    if (!activeFeature) {
      return collectionTitle
    }

    const collectionIndex = omniCtx.navIndex + 1
    const collectionSize =
      collection.totalCount === undefined
        ? collection.items.length
        : (collection.totalCount ?? '…')

    return `${collectionTitle} (${collectionIndex} of ${collectionSize})`
  }

  function getFeatureTitle(): string {
    if (omniCtx.isNewFeatureMode) {
      return getFeatureNavigationText(
        appCtx.view.draft.current?.feature,
        'title',
        m.red_arable_herring_trust(),
        false,
      )
    }

    return getFeatureNavigationText(
      appCtx.getActiveFeature() ?? undefined,
      'title',
      '',
      false,
    )
  }

  function getCollectionItems(): Array<{ id: string; label: string }> {
    return (appCtx.getActiveCollection()?.items ?? []).map(item => ({
      id: item.id,
      label: getI18n(item, 'title', appCtx.view.getUserPreferences()),
    }))
  }

  function getSearchSections(): OmnibarResultSection[] {
    const sections: Omit<OmnibarResultSection, 'limit'>[] = [
      ...(['station', 'mall'] as const).map(collectionType => ({
        collectionType,
        onLoadMore: () => {
          premisesExpanded = premisesExpanded === collectionType ? null : collectionType
        },
        results: searchPremises(omniCtx.state.searchTerm)
          .filter(venue =>
            collectionType === 'station'
              ? appCtx.showMtrStations && Boolean(findStation(venue.id))
              : !findStation(venue.id) &&
                (venue.kind === 'complex'
                  ? appCtx.showComplexInteriorMaps !== false
                  : appCtx.showBuildingInteriorMaps !== false),
          )
          .map(venue => ({
            ref: venue.id,
            name:
              collectionType === 'station'
                ? getI18n(venue, 'name', appCtx.view.getUserPreferences())
                : `${getI18n(venue, 'name', appCtx.view.getUserPreferences())} · ${venue.id}`,
            lineBadges:
              collectionType === 'station'
                ? stationLines(venue.id).map(line => ({
                    id: line.id,
                    color: line.color,
                    label: getI18n(line, 'name', appCtx.view.getUserPreferences()),
                  }))
                : undefined,
            count: 0,
            collectionType,
          })),
        onSelection: (code: string) => {
          void appCtx.station.open(code)
          omniCtx.closeTray()
        },
      })),
      {
        collectionType: OmniCollection.feature,
        results: omniCtx.searchResults.feature ?? [],
        totalCount: appCtx.view.resources.featureQueries.search.totalCount,
        hasMore: appCtx.view.resources.featureQueries.search.hasMore,
        loading: omniCtx.searchPending,
        onLoadMore: () => void omniCtx.expandSearchSection(OmniCollection.feature),
        onSelection: omniCtx.searchHandlers.feature,
      },
      ...getResourceSections(),
      {
        collectionType: OmniCollection.neighbourhood,
        results: omniCtx.searchResults.neighbourhood ?? [],
        onLoadMore: () =>
          void omniCtx.expandSearchSection(OmniCollection.neighbourhood),
        onSelection: omniCtx.searchHandlers.neighbourhood,
        onPreview: (id, active) => appCtx.view.divisionCtx.previewDivision(id, active),
      },
      {
        collectionType: OmniCollection.walk,
        loading: omniCtx.searchPending,
        results: [
          ...(appCtx.showMtrStations &&
          (!omniCtx.state.searchTerm.trim() ||
            matchesResourceIndexSearch(
              { id: 'mtr-stations', i18n: { en: { name: 'MTR stations 港鐵 港铁' } } },
              omniCtx.state.searchTerm,
            ))
            ? [
                {
                  ref: 'mtr-stations',
                  name: 'MTR stations',
                  count: stations.length,
                  collectionType: OmniCollection.walk,
                },
              ]
            : []),
          ...(omniCtx.searchResults.walk ?? []),
        ],
        onLoadMore: () => void omniCtx.expandSearchSection(OmniCollection.walk),
        onSelection: ref =>
          ref === 'mtr-stations'
            ? selectStationWalkIndex(0)
            : omniCtx.searchHandlers.walk(ref),
      },
    ]
    return OMNIBAR_SEARCH_POLICY.filter(policy =>
      sections.some(section => section.collectionType === policy.type),
    )
      .map(policy => ({
        ...sections.find(section => section.collectionType === policy.type)!,
        limit: policy.limit as number,
      }))
      .filter(section =>
        premisesExpanded
          ? section.collectionType === premisesExpanded
          : !omniCtx.searchSection || section.collectionType === omniCtx.searchSection,
      )
      .map(section => ({
        ...section,
        limit: premisesExpanded
          ? section.results.length
          : omniCtx.searchSection
            ? Math.max(section.limit, omniCtx.searchSectionLimit)
            : section.limit,
      }))
  }

  return {
    getOmnibarProps: () => {
      const stationWalk = stationWalkIndex >= 0
      const collectionItems = stationWalk ? stationWalkItems : getCollectionItems()
      const currentIndex = stationWalk ? stationWalkIndex : omniCtx.navIndex
      const collectionLength = collectionItems.length
      // A closed tray only needs the input. Build result groups when they can be displayed.
      const sections = omniCtx.state.isTrayOpen ? getSearchSections() : []

      return {
        mode: stationWalk ? OmniMode.navigation : omniCtx.state.mode,
        hasElevatedChrome: hasElevatedChrome(
          appCtx.view.layout.getEffectiveAppMainWidth(),
          responsiveCtx.visibleWindowHeight,
        ),
        horizontalOffset: appCtx.view.layout.getAppMainOffsetX(),
        effectiveAppMainWidth: appCtx.view.layout.getEffectiveAppMainWidth(),
        availableViewportHeight: getOmnibarAvailableViewportHeight(
          responsiveCtx.visibleWindowHeight,
          appCtx.view.layout.menuClearanceHeight,
        ),
        search: {
          viewport: {
            height: responsiveCtx.visibleWindowHeight,
            offsetTop: responsiveCtx.viewport?.offsetTop ?? 0,
          },
          expanded: Boolean(premisesExpanded) || Boolean(omniCtx.searchSection),
          term: omniCtx.state.searchTerm,
          updating:
            omniCtx.state.searchTerm !== omniCtx.searchQueryTerm ||
            sections.some(section => section.loading),
          isTrayOpen: omniCtx.state.isTrayOpen,
          sections,
          onSearchTermChange: handleSearchTermChange,
          onOpenTray: () => omniCtx.openTray(),
          onCloseTray: () => omniCtx.closeTray(),
          onSelectFirstResult: () => {
            const sections = getSearchSections()
            // Pending rows still display the previous search, not these incoming matches.
            const localStation = sections.find(
              section =>
                section.collectionType === 'station' && section.results.length > 0,
            )
            if (localStation) {
              localStation.onSelection(localStation.results[0].ref)
              return
            }
            if (sections.some(section => section.loading)) return
            const section = sections.find(section => section.results.length > 0)
            if (section) section.onSelection(section.results[0].ref)
          },
          onClearSearchOrCloseTray: () => omniCtx.clearSearchOrCloseTray(),
          // Match the contribution guard before issuing any account-only Place queries.
          canStartPlaceSearch: () => {
            if (hasDurableAccount(appCtx.view.account.user)) return true
            requestAccountUpgrade('contribution', window.location.href)
            return false
          },
          onPreviewPlace: coordinates => {
            const map = appCtx.mapController
            if (!map) return
            map.easeTo({
              center: coordinates,
              offset: [appCtx.view.layout.getAppMainOffsetX(), 0],
              zoom: 17,
              duration: 300,
            })
            const marker = document.createElement('div')
            marker.setAttribute('aria-hidden', 'true')
            marker.dataset.placePreview = ''
            marker.className =
              'bg-primary pointer-events-none absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-lg'
            return map.showReferencePoint?.(coordinates, marker)
          },
          onCreateFeature: (event, place) => {
            if (place && !appCtx.view.draft.current)
              appCtx.mapController?.jumpTo({ center: place.coordinates, zoom: 17 })
            void initAddNewFeature(appCtx.view, omniCtx, event, { getMapCenter, place })
          },
        },
        navigation: {
          isTrayOpen: omniCtx.state.isTrayOpen,
          isCardOpen: omniCtx.state.isCardOpen,
          isCardOpeningPending: omniCtx.isCardOpeningPending,
          showArrows:
            stationWalk ||
            (omniCtx.state.mode !== OmniMode.feature &&
              !omniCtx.isNewFeatureMode &&
              collectionLength > 0),
          showCollectionSwitcher:
            stationWalk ||
            (omniCtx.state.mode !== OmniMode.feature && !omniCtx.isNewFeatureMode),
          leftDisabled: currentIndex <= 0,
          rightDisabled:
            collectionLength === 0 ||
            (currentIndex >= collectionLength - 1 &&
              (stationWalk || !omniCtx.collectionHasMore)),
          hasMore: !stationWalk && omniCtx.collectionHasMore,
          loading:
            !stationWalk && appCtx.view.resources.featureQueries.collection.loading,
          onLoadMore: () => void omniCtx.loadMoreCollection(),
          collectionMetaText: stationWalk
            ? `MTR stations (${currentIndex + 1} of ${stations.length})`
            : getCollectionMetaText(),
          featureTitle: stationWalk
            ? collectionItems[currentIndex].label
            : getFeatureTitle(),
          navTitle: stationWalk ? 'MTR stations' : omniCtx.navTitle,
          items: collectionItems,
          currentIndex,
          onPrevious: () =>
            stationWalk
              ? selectStationWalkIndex(currentIndex - 1)
              : omniCtx.navPrevious(),
          onNext: () =>
            stationWalk ? selectStationWalkIndex(currentIndex + 1) : omniCtx.navNext(),
          onToggleTray: handleToggleTray,
          onToggleCard: stationWalk ? handleToggleTray : handleToggleCard,
          onClose: stationWalk ? closeStationWalk : handleNavigationClose,
          onSelectIndex: stationWalk
            ? selectStationWalkIndex
            : handleSelectCollectionIndex,
          onCloseTray: () => omniCtx.closeTray(),
        },
        onDismiss: stationWalk ? closeStationWalk : handleDismiss,
      }
    },
  }
}
