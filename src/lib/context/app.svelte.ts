// SVELTE
import { getContext, setContext, untrack } from 'svelte'
// GEO
import { bbox } from '@turf/bbox'
// CONTEXT
import { AppSelection } from './appSelection.svelte.js'
import { SurfaceNavigation, setSurfaceNavigation } from './surfaceNavigation.svelte.js'
import { ResourceViewCtx, setSurfaceCtx } from './resourceView.svelte.js'
import { CacheCtx } from './cache.svelte.js'
// RESOURCES
import { matchesFeatureProperties } from '#lib/client/services/featureQuery.js'
import { mapResourceProviders } from '#lib/resources/mapProviders.js'
// NAVIGATION
import { navigate } from '#lib/navigation/index.js'
// MAP
import { StationState } from '#lib/indoor/station.svelte.js'
import { isFeaturePointWithinBounds } from '#lib/map/featureSpatial.js'
// ENUMS
import { FirstClassResource } from '#lib/enums.js'
// TYPES
import type { ActiveCollection } from './resourceCollection.types.js'
import type { CollectionNavOptions } from '#lib/client/services/form.types.js'
import type { AccountState } from './account.svelte.js'
import type { MapController } from '#lib/map/controller.js'
import type {
  Feature,
  FeatureFromCollection,
} from '#lib/db/zod/schema/feature.types.js'
import type { FeatureCollection, Feature as GeoJSONFeature } from 'geojson'
import type { DivisionCtx } from './division.svelte.js'
import type { ResponsiveCtx } from './responsive.svelte.js'
import type { Id } from '#lib/types.js'

/** Public map application orchestration. Admin and dashboard routes do not construct it. */
export class AppCtx {
  readonly station = new StationState(() =>
    this.onlyFeaturedMtrShops ? this.featuredIndoorUnits : null,
  )
  private featuredIndoorUnits = $state.raw<ReadonlySet<string>>(new Set())
  readonly view: ResourceViewCtx
  readonly selection = new AppSelection(
    id => this.view.cache.feature.get(id) ?? this.view.features.get(id),
  )
  // Whether the public app is transitioning between feature presentations.
  isTransitioning = $state(false)

  /** Canonical editor destination resolved by publication preview authorization. */
  publicationPreviewExitUrl = $state('/')
  private transitionTimeout: ReturnType<typeof setTimeout> | null = null

  /** Cancels presentation timing when selection changes or the surface unmounts. @returns Nothing. */
  private clearTransition(): void {
    if (this.transitionTimeout !== null) clearTimeout(this.transitionTimeout)
    this.transitionTimeout = null
    this.isTransitioning = false
  }

  readonly navigation = new SurfaceNavigation((type, ref) => {
    if (type === 'organisation' || type === 'project' || type === 'hub')
      return this.view.getResourceByRefSync(type, ref)?.id ?? null
    return ref
  })

  /** Camera capability supplied by the public map renderer; native map ownership stays there. */
  mapController: MapController | null = $state.raw(null)

  /** Reads the current public map center. @returns Coordinates, or null before mount/after teardown. */
  getMapCenter = (): [number, number] | null =>
    this.mapController?.getCamera()?.center ?? null

  /** Reads the footprint at the pin. @param point Selected location. @returns The loaded building or null outdoors. */
  getBuildingAt = (point: [number, number]) =>
    this.mapController?.getBuildingAt?.(point) ??
    Promise.reject(new Error('Map unavailable'))

  /**
   * Creates only the public application's resource and map orchestration.
   * @param divisionCtx Public division filters.
   * @param account Root-owned identity and self-profile data.
   * @param responsiveCtx Root viewport state.
   * @param cacheCtx Root-owned cache.
   */
  constructor(
    divisionCtx: DivisionCtx,
    account: AccountState,
    responsiveCtx: ResponsiveCtx,
    cacheCtx = new CacheCtx(mapResourceProviders),
  ) {
    this.view = new ResourceViewCtx(divisionCtx, account, responsiveCtx, cacheCtx)
    this.view.onUserFeaturesChanged = () => this.postUserFeaturesMutation()
    this.view.onAccountScopeChanged = () => this.resetActiveCollection()
    this.view.queries.queryMap.set(FirstClassResource.feature, {
      queryKey: () => this.view.featuresQueryKey(),
      queryFn: () => this.featuresQueryFn(),
    })
    cacheCtx.installProviders(mapResourceProviders)
    $effect(() => {
      const active =
        this.station.active && this.station.isMtr && this.onlyFeaturedMtrShops
      const input = this.view.filters.featureQueryInput({ includeCounts: false })
      // Indoor matches must cover the full selected scope, independent of outdoor camera bounds.
      this.featuredIndoorUnits = new Set()
      if (!active || !input.prisms?.layer?.length) return
      const query = untrack(() => cacheCtx.createFeatureQuery())
      let current = true
      untrack(() => {
        void (async () => {
          try {
            await query.load(input)
            while (current && query.hasMore && !query.error) await query.next()
            if (current && !query.error)
              this.featuredIndoorUnits = new Set(
                query.rows.flatMap(row => (row.indoorUnitId ? [row.indoorUnitId] : [])),
              )
          } catch (error) {
            if (current) console.error('Could not load featured indoor shops:', error)
          }
        })()
      })
      return () => {
        current = false
        cacheCtx.releaseFeatureQuery(query)
      }
    })
  }

  /** Drops the camera capability and releases the resource view. @returns Nothing. */
  dispose(): void {
    this.station.dispose()
    this.resetActiveCollection()
    this.mapController = null
    this.view.dispose()
  }

  /** Project policies follow selected layers; any enabled project may expose stations. */
  indoorProjectIds = $derived.by(() => {
    const ids = new Set<string>()
    for (const layer of this.view.scope.selectionLayers) {
      if (this.view.scope.prisms.layer.includes(layer.id)) ids.add(layer.projectId)
    }
    if (!ids.size) for (const id of this.view.scope.prisms.project) ids.add(id)
    return [...ids]
  })
  mtrProjectFlags = $derived(
    this.indoorProjectIds.map(id => this.view.cache.project.get(id)?.flags),
  )
  // Only authorized, selected ELN layers opt into the local venue review.
  showWyndhamReview = $derived(
    import.meta.env.DEV &&
      this.indoorProjectIds.some(id => {
        const project = this.view.cache.project.get(id)
        return (
          project?.code === 'eln' &&
          project.flags?.showBuildingInteriorMaps !== false &&
          this.view.scope.selectionLayers.some(
            layer =>
              layer.projectId === id && this.view.scope.prisms.layer.includes(layer.id),
          )
        )
      }),
  )
  showMtrStations = $derived(
    !this.mtrProjectFlags.length ||
      this.mtrProjectFlags.some(flags => flags?.showMtrStations !== false),
  )
  showComplexInteriorMaps = $derived(
    !this.mtrProjectFlags.length ||
      this.mtrProjectFlags.some(flags => flags?.showComplexInteriorMaps !== false),
  )
  showBuildingInteriorMaps = $derived(
    !this.mtrProjectFlags.length ||
      this.mtrProjectFlags.some(flags => flags?.showBuildingInteriorMaps !== false),
  )
  onlyFeaturedMtrShops = $derived(
    this.mtrProjectFlags.length > 0 &&
      this.mtrProjectFlags.every(flags => flags?.onlyFeaturedMtrShops === true),
  )

  // Public map visibility is a surface projection of resource query results.
  featuresVisible: Id[] = $derived.by(() =>
    this.getVisibleFeatures().map(row => row.id),
  )

  /** @returns IDs visible in the current public map viewport. */
  getVisibleFeatureIds = (): Id[] => this.featuresVisible

  // Features Collection -- Subsets

  /** Reads the collection context used for public feature stepping. @returns The active collection, if any. */
  getActiveCollection = (): ActiveCollection => this.selection.collection

  /**
   * Selects a collection and coordinates its first or requested feature.
   * @param collection Ordered feature context.
   * @param options Card, camera and URL intent for this action.
   * @returns Nothing.
   */
  setActiveCollection = (
    collection: ActiveCollection,
    options: {
      activeFeatureId?: string
      focus?: boolean
      focusFeature?: boolean
      highlight?: boolean
      openCard?: boolean
      openCardDelay?: number
      isCardOpen?: boolean
      updateUrl?: boolean
      navOptions?: CollectionNavOptions['navOptions']
    },
  ): void => {
    const optionsWithDefaults = {
      highlight: true,
      focus: true,
      focusFeature: true,
      openCard: true,
      openCardDelay: 0,
      ...options,
    }
    this.selection.collection = collection
    if (!collection?.items.length) {
      this.resetActiveFeature()
      return
    }

    // Handle feature activation
    this.postActiveCollectionMutation(optionsWithDefaults)
  }

  private postActiveCollectionMutation = (options: {
    activeFeatureId?: string
    highlight?: boolean
    focus?: boolean
    focusFeature?: boolean
    openCard?: boolean
    openCardDelay?: number
    isCardOpen?: boolean
    updateUrl?: boolean
    navOptions?: CollectionNavOptions['navOptions']
  }): void => {
    const optionsWithDefaults = {
      highlight: true,
      focus: true,
      focusFeature: true,
      openCard: true,
      openCardDelay: 0,
      ...options,
    }
    const collection = this.selection.collection
    if (!collection?.items.length) return

    if (options.highlight) {
      this.highlightActiveCollection({ focus: optionsWithDefaults.focus })
    }

    // Determine which feature to activate, default to first
    let featureIdToActivate: string | null = collection.items[0].id

    if (options.activeFeatureId) {
      // Check if the specific feature exists in the collection
      const featureExists = collection.items.some(
        item => item.id === optionsWithDefaults.activeFeatureId,
      )
      if (featureExists) {
        featureIdToActivate = optionsWithDefaults.activeFeatureId || null
      } else {
        console.error(
          'Feature not found in collection',
          optionsWithDefaults.activeFeatureId,
        )
      }
    }

    if (featureIdToActivate) {
      this.setActiveFeature(featureIdToActivate, {
        focus: optionsWithDefaults.focusFeature,
        openCard: optionsWithDefaults.openCard,
        openCardDelay: optionsWithDefaults.openCardDelay,
        isCardOpen: optionsWithDefaults.isCardOpen,
        // Omitted collection intent must preserve feature navigation on the first click.
        updateUrl: optionsWithDefaults.updateUrl ?? true,
        navOptions: optionsWithDefaults.navOptions,
      })
    }
  }

  /** Clears feature and collection selection, along with pending presentation work. @returns Nothing. */
  resetActiveCollection = (): void => {
    // Clearing collection membership removes renderer highlighting.
    this.cancelPendingOpenCard()
    this.clearTransition()
    // Reset active collection
    this.selection.collection = null
    // Reset active feature
    this.selection.clearFeature()
  }

  /** Resolves the selected identity to its current resource data. @returns The selected feature, if any. */
  getActiveFeature = (): FeatureFromCollection | Feature | null =>
    this.selection.feature

  pendingOpenCardTimeout: ReturnType<typeof setTimeout> | null = null

  /**
   * Cancels any deferred feature-card open scheduled from active-feature mutations.
   */
  cancelPendingOpenCard = (): void => {
    if (this.pendingOpenCardTimeout !== null) {
      clearTimeout(this.pendingOpenCardTimeout)
      this.pendingOpenCardTimeout = null
    }
  }

  /**
   * Clears the active feature while preserving the active collection context.
   */
  resetActiveFeature = (): void => {
    this.cancelPendingOpenCard()
    this.clearTransition()
    this.selection.clearFeature()
  }

  /**
   * Selects a retained feature and coordinates public presentation intent.
   * @param featureId Feature identity to select.
   * @param options Card, camera and URL intent; route hydration disables URL updates.
   * @returns Nothing when the feature cannot be resolved.
   */
  setActiveFeature = (
    featureId: Id,
    options: {
      focus?: boolean
      openCard?: boolean | null
      openCardDelay?: number
      isCardOpen?: boolean
      updateUrl?: boolean
      navOptions?: CollectionNavOptions['navOptions']
    },
  ): void => {
    const optionsWithDefaults = {
      focus: true,
      openCard: true,
      openCardDelay: 0,
      updateUrl: true,
      ...options,
    }

    this.cancelPendingOpenCard()
    this.clearTransition()

    // Pre-mutation: cleanup from previous feature
    this.preActiveFeatureMutation()

    // Set active state to new feature
    const nextFeature =
      this.view.cache.feature.get(featureId) ??
      this.selection.collection?.items.find(row => row.id === featureId) ??
      this.view.features.get(featureId)
    if (!nextFeature) {
      this.isTransitioning = false
      return
    }

    this.selection.select(nextFeature)

    // Post-mutation: setup new feature
    this.postActiveFeatureMutation(featureId, optionsWithDefaults)
  }

  private preActiveFeatureMutation = (): void => {
    // Remove active state from previous feature
    this.isTransitioning = true
    // Marker presentation is derived by the map renderer from active state.
  }

  private postActiveFeatureMutation = (
    featureId: Id,
    options: {
      focus?: boolean
      openCard?: boolean | null
      openCardDelay?: number
      isCardOpen?: boolean
      updateUrl?: boolean
      navOptions?: CollectionNavOptions['navOptions']
    },
  ): void => {
    const optionsWithDefaults = {
      focus: true,
      openCard: true,
      openCardDelay: 0,
      ...options,
    }
    if (optionsWithDefaults.focus || optionsWithDefaults.openCard) {
      if (!optionsWithDefaults.isCardOpen && optionsWithDefaults.openCard) {
        this.cancelPendingOpenCard()
        this.pendingOpenCardTimeout = setTimeout(() => {
          window.dispatchEvent(new CustomEvent('OmniCtx.openCard'))
          this.pendingOpenCardTimeout = null
        }, optionsWithDefaults.openCardDelay)
      } else {
        this.cancelPendingOpenCard()
      }
    }
    if (optionsWithDefaults.updateUrl) {
      navigate(FirstClassResource.feature, featureId, optionsWithDefaults.navOptions)
    }
    // Reset transition state; a later selection cancels this timer.
    this.transitionTimeout = setTimeout(() => {
      this.isTransitioning = false
      this.transitionTimeout = null
    }, 2000)
  }

  highlightActiveCollection = (
    options: { focus: boolean } = { focus: false },
  ): void => {
    // Marker presentation is derived by the map renderer from this collection.
    if (options.focus) {
      this.zoomToActiveCollection()
    }
  }

  // MAP OPERATIONS -- REBOUNDING

  zoomToActiveCollection = (): void => {
    const features = this.getActiveCollection()?.items || []
    this.zoomToFeatures(features)
  }

  zoomToActiveFeature = (): void => {
    const feature = this.getActiveFeature()
    if (!feature) return
    this.zoomToFeatures([feature])
  }

  /*
   * Handles user features mutation and refreshes the active walk collection
   * If a user has their stars selected as an ActiveCollection (Walk), then we
   * ensure that the collection count is updated and the card navigates to
   * the next item on the list, or returns home if the list is empty.
   */
  postUserFeaturesMutation = (): void => {
    const activeCollection = this.getActiveCollection()
    if (activeCollection?.type !== 'walk') {
      return
    }

    // Paged user lists keep their query predicates, ordering and server totals after an edit.
    if (activeCollection.totalCount !== undefined) {
      const query = this.view.resources.featureQueries.collection
      this.selection.collection = {
        ...activeCollection,
        items: query.rows,
        totalCount: query.totalCount,
      }
      return
    }

    const currentActiveFeature = this.getActiveFeature()
    let updatedItems: (FeatureFromCollection | Feature)[] = []

    // Get updated items based on walk type
    if (activeCollection.id === 'stars') {
      updatedItems = this.view.getWishlistedFeatures()
    } else if (activeCollection.id === 'visited') {
      updatedItems = this.view.getVisitedFeatures()
    }
    // TODO: Add other walk types when implemented

    // If the collection is now empty, reset and navigate to home
    if (updatedItems.length === 0) {
      this.resetActiveCollection()
      navigate('/')
      return
    }

    // Update the collection with new items
    this.setActiveCollection(
      {
        ...activeCollection,
        items: updatedItems,
      },
      {
        activeFeatureId: currentActiveFeature?.id,
        highlight: false,
        focus: false,
      },
    )

    // Handle navigation if current feature is no longer in the collection
    if (currentActiveFeature) {
      const isCurrentFeatureStillInCollection = updatedItems.some(
        f => f.id === currentActiveFeature.id,
      )

      if (!isCurrentFeatureStillInCollection) {
        // Find the next feature to navigate to
        const currentIndex = activeCollection.items.findIndex(
          f => f.id === currentActiveFeature.id,
        )

        let nextFeature: FeatureFromCollection | Feature | null = null

        // Try to get the next feature in the original list
        if (currentIndex >= 0 && currentIndex < updatedItems.length) {
          nextFeature = updatedItems[currentIndex]
        } else if (updatedItems.length > 0) {
          // If current index is out of bounds, get the last item
          nextFeature = updatedItems[updatedItems.length - 1]
        }

        if (nextFeature) {
          this.setActiveFeature(nextFeature.id, { focus: true, openCard: true })
        }
      }
    }
  }

  private filterFitRevision = 0

  /** Prevent a pending filter response from moving the camera after a newer user gesture. */
  cancelFilterFit = (): void => {
    this.filterFitRevision++
  }

  /**
   * Flies to every matching feature across the selected divisions and layers.
   * @returns Completion of the fit; empty or superseded collections leave the camera alone.
   * @remarks Traversal is independent of viewport marker loading and stops after selection changes.
   */
  zoomToFilteredFeatures = async (): Promise<void> => {
    const revision = ++this.filterFitRevision
    const controller = this.mapController
    const input = this.view.filters.featureQueryInput({ includeCounts: false })
    if (!this.mapController || !input.prisms?.layer?.length) return
    const signature = JSON.stringify(input)
    /** @returns Whether this fit still matches the active filters and mounted camera. */
    const isCurrent = (): boolean =>
      revision === this.filterFitRevision &&
      this.mapController === controller &&
      signature ===
        JSON.stringify(this.view.filters.featureQueryInput({ includeCounts: false }))
    const query = this.view.cacheCtx.createFeatureQuery()
    try {
      // Traverse the complete filtered collection, including points outside the current viewport.
      await query.load(input)
      while (isCurrent() && query.hasMore && !query.error) await query.next()
      if (isCurrent() && !query.error) this.zoomToFeatures(query.rows)
    } catch (error) {
      if (isCurrent()) console.error('Error fitting filtered features:', error)
    } finally {
      this.view.cacheCtx.releaseFeatureQuery(query)
    }
  }

  // Refocus map on currently visible features
  zoomToAllVisibleFeatures = (): void => {
    const visibleFeatures = this.getVisibleFeatures()
    if (visibleFeatures.length > 0) {
      this.zoomToFeatures(visibleFeatures)
    }
  }

  getVisibleFeatures = (): (FeatureFromCollection | Feature)[] => {
    if (!this.view.isAdmin()) {
      // Remove offscreen points, disabled layers and excluded divisions before the debounced page has settled.
      const { include, exclude } =
        this.view.divisionCtx.state.filters.feature.neighbourhood
      // Scope changes invalidate parked markers immediately. Do not re-admit old rows
      // during the debounce before the new query delivers its first page.
      const ids = this.view.filters.featureQueryFilters.eventFeatureIds
      const events = ids ? new Set(ids) : null
      const properties = this.view.filters.values.feature.properties
      return this.view.resources.featureQueries.map.rows
        .filter(row => this.view.scope.prisms.layer.includes(row.layerId))
        .filter(
          row =>
            (!events || events.has(row.id)) &&
            matchesFeatureProperties(row, properties),
        )
        .filter(row => {
          const selected =
            row.divisionMemberships?.filter(member => member.selected) ?? []
          return (
            (!include.size ||
              selected.some(member => include.has(member.divisionId))) &&
            !selected.some(member => exclude?.has(member.divisionId))
          )
        })
        .filter(
          row =>
            !this.view.featureViewport?.bounds ||
            isFeaturePointWithinBounds(row.geometry, this.view.featureViewport.bounds),
        )
    }
    return this.view.getFeaturesByIds(this.view.featuresVisible)
  }

  /** Fits the public camera to feature bounds. @param features Optional feature subset. @returns Nothing. */
  zoomToFeatures = (features?: (FeatureFromCollection | Feature)[]): void => {
    if (!this.mapController) return

    // Use provided features or current state features
    const featuresToZoom = features || this.getVisibleFeatures()
    if (!featuresToZoom.length) return

    // Create a FeatureCollection
    const featureCollection: FeatureCollection = {
      type: 'FeatureCollection',
      features: featuresToZoom.map(f => ({
        type: 'Feature',
        geometry: f.geometry,
        properties: f.properties,
      })) as GeoJSONFeature[],
    }
    try {
      // Convert to WGS84 and get bounds
      this.fitContent(bbox(featureCollection))
    } catch (error) {
      console.error('Error zooming to features:', error)
    }
  }

  /** Fits the public camera to coordinates. @param coordinates Geographic points. @returns Nothing. */
  zoomToCoordinates = (coordinates: [number, number][]): void => {
    if (!this.mapController) return

    // Create a FeatureCollection equivalent without allocating a feature per point.
    if (!coordinates.length) return
    this.fitContent(bbox({ type: 'MultiPoint', coordinates }))
  }

  /** Keep MapLibre's calculated center so asymmetric panel padding applies exactly once. */
  private fitContent([west, south, east, north]: number[]): void {
    if (![west, south, east, north].every(Number.isFinite)) return
    this.mapController?.fitBounds(
      [
        [west, south],
        [east, north],
      ],
      {
        padding: this.view.layout.mapPadding,
        maxZoom: 16,
        pitch: 0,
        bearing: 0,
        duration: 750,
      },
    )
  }

  featuresQueryFn = async (): Promise<FeatureFromCollection[]> => {
    const query = this.view.resources.featureQueries.map
    if (!this.view.scope.prisms.layer.length) {
      query.clear()
      this.view.queries.featureLoadState = 'complete'
      return []
    }
    // The map effect starts its first page once the camera provides a viewport.
    if (!this.view.featureViewport) return []
    await this.view.queries.loadFeatureQuery(
      'map',
      this.view.filters.featureQueryInput({
        spatial: this.view.featureViewport,
        includeCounts: false,
      }),
    )
    // Native pages allow visible progress without automatically requesting the entire dataset.
    return query.rows
  }

  /** Restarts public initialization after authentication. @returns Completion of authenticated bootstrap. */
  reinitializeWithAuth = async (): Promise<void> => {
    if (this.view.user?.id) {
      this.view.isInitialised = false
      await this.init(this.view.user.id)
    }
  }

  init = async (userId: Id | null, loadFeatures: boolean = true): Promise<void> => {
    // Unauthenticated routes initialise without account data.
    if (!userId) {
      // Initialize empty data structures for unauthenticated users.
      this.view.queries.rows.organisation = []
      this.view.queries.rows.project = []
      this.view.queries.rows.layer = []
      this.view.queries.rows.feature = []
      this.view.queries.rows.task = []
      this.view.queries.rows.hub = []
      this.view.isInitialised = true
      return
    }
    // Initialize stats cache
    this.view.initStatsCache()
    // Use parallel fetching for initial load
    this.view.queries.isLoadingResources = true
    try {
      await this.initialFetch(true, loadFeatures)
    } finally {
      this.view.queries.isLoadingResources = false
    }
    // Prevent init from running again, unless the user (re)authenticates
    // see reinitializeWithAuth()
    this.view.isInitialised = true
  }

  /**
   * Hydrates map resources that are safe to show before a user authenticates.
   *
   * @param loadFeatures - Whether to request the public feature collection.
   * @returns Nothing after the public hierarchy and optional feature collection settle.
   * @remarks Errors are logged here because the login dialog and base map must remain
   * usable even when a non-essential public resource request fails.
   */
  bootstrapPublicMapResources = async (loadFeatures: boolean = true): Promise<void> => {
    const publicRoleScope = this.view.getRoleScopeQueryKey()

    try {
      this.view.initStatsCache()
      this.view.queries.isLoadingResources = true
      try {
        await this.initialFetch(false, loadFeatures, publicRoleScope)
      } finally {
        this.view.queries.isLoadingResources = false
      }
    } catch (error) {
      console.error('[AppCtx] Public map bootstrap failed:', error)
    }
  }

  /**
   * Loads application resources in dependency order.
   *
   * @param includeUserData - Whether to request identity-bound profile and preference data.
   * @param loadFeatures - Whether to request the initial feature collection.
   * @param expectedRoleScope - Optional identity scope that must still be current before
   * public-bootstrap data is committed.
   * @returns Nothing after the requested resource stages settle.
   */
  initialFetch = async (
    includeUserData: boolean = true,
    loadFeatures: boolean = true,
    expectedRoleScope?: string,
  ): Promise<void> => {
    expectedRoleScope ??= this.view.getRoleScopeQueryKey()
    if (!this.view.isExpectedRoleScopeCurrent(expectedRoleScope)) return

    // Bootstrap only map-relevant user state first. Self-profile hydration includes a
    // contribution relation graph and is deferred until its panel needs it.
    const lightSteps = includeUserData
      ? ([
          ['userFeatures', () => this.view.queries.refreshUserFeatures(false)],
          ['userLayers', () => this.view.hydrateCurrentUserLayers()],
        ] as const)
      : []

    // Independent compact lists and default identities start together; none waits for ancestors.
    const defaults = this.view.loadDefaultLayerResources(expectedRoleScope)
    const hierarchy = Promise.allSettled([
      this.view.queries.refreshOrganisations(false, expectedRoleScope),
      this.view.queries.refreshProjects(false, expectedRoleScope),
      this.view.queries.refreshLayers(false, false, expectedRoleScope, {
        deferReconciliation: true,
      }),
    ])
    const results = await Promise.allSettled([
      defaults,
      hierarchy,
      ...lightSteps.map(([, load]) => load()),
    ])
    for (const result of results)
      if (result.status === 'rejected')
        console.error('[AppCtx] Initial resource loading failed', result.reason)
    if (!this.view.isExpectedRoleScopeCurrent(expectedRoleScope)) return

    if (this.view.publicationPreview) {
      // A preview starts with every layer in the simulated publication, independent of saved defaults.
      this.view.scope.prisms.layer = this.view.scope.selectionLayers.map(
        layer => layer.id,
      )
    } else this.view.scope.applyInitialLayerPrisms(expectedRoleScope)
    // Reconciliation owns pin hydration; repeating it adds a second serial traversal.
    await this.view.postLayerMutation(false, false, expectedRoleScope)

    if (!this.view.isExpectedRoleScopeCurrent(expectedRoleScope)) return

    const featureSteps = [
      ...(loadFeatures
        ? ([
            [
              'features',
              () => this.view.queries.refreshFeatures(false, expectedRoleScope),
            ],
          ] as const)
        : []),
      ...(includeUserData
        ? ([
            [
              'tasks',
              () =>
                this.view.isAdmin()
                  ? this.view.queries.refreshTasks(false)
                  : Promise.resolve(),
            ],
          ] as const)
        : []),
    ] as const

    for (const [label, load] of featureSteps) {
      try {
        void load().catch(error =>
          console.error(`[AppCtx] ${label} loading failed`, error),
        )
      } catch (error) {
        console.error(
          `[AppCtx][initialFetch] Resource bootstrap failed (${label}):`,
          error,
        )
      }
    }
  }
}

// Keep providers and consumers on the same key across development module reloads.
export const APPCTX_KEY = Symbol.for('hype.context.public-app')

/**
 * Provides a public app instance under its layout.
 * @param divisionCtx Public place/filter state.
 * @param account Root-owned session and profile state.
 * @param responsiveCtx Shared viewport state.
 * @param cacheCtx Root-owned resource retention.
 * @returns The public application context.
 */
export function setAppCtx(
  divisionCtx: DivisionCtx,
  account: AccountState,
  responsiveCtx: ResponsiveCtx,
  cacheCtx = new CacheCtx(mapResourceProviders),
): AppCtx {
  const context = new AppCtx(divisionCtx, account, responsiveCtx, cacheCtx)
  setSurfaceNavigation(context.navigation)
  setSurfaceCtx(context.view)
  return setContext(APPCTX_KEY, context)
}

/** Returns the public application context. @returns The public layout's instance. */
export function getAppCtx(): AppCtx {
  const context = getContext<AppCtx | undefined>(APPCTX_KEY)
  if (!context)
    throw new Error('AppCtx is only available inside the public application layout')
  return context
}
