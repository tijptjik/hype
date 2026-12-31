<script lang="ts">
// SVELTE
import { untrack } from 'svelte'
// I18N
import { getLocale } from '#lib/i18n.js'
// DOMAIN
import { wyndhamReview } from '#lib/indoor/mapEntry.js'
import { premisesLabel, premisesTypography } from '#lib/indoor/premisesLabels.js'
import { divisionHighlightColors } from '#lib/map/divisionHighlights.js'
import type { MapMarkerTheme } from '#lib/map/styles/catalog.js'
import type { Map as MapLibreMap } from 'maplibre-gl'
import {
  loadPremisesCatalogue,
  findPremises,
  premisesPath,
  indoorSnapshots,
} from '#lib/indoor/registry.js'
import { preloadVisibleIndoorMaps } from '#lib/indoor/preload.js'
import { bounds } from '#lib/indoor/model.js'
import { stationLabelFeatures } from '#lib/indoor/stationLabels.js'
import type { Collection } from '#lib/indoor/model.js'
let {
  map,
  theme,
  premisesMapId,
  contextOnly = false,
  showWyndhamReview = false,
  showMtrStations = true,
  showComplexInteriorMaps = true,
  showBuildingInteriorMaps = true,
}: {
  map: MapLibreMap
  premisesMapId?: string
  contextOnly?: boolean
  theme: MapMarkerTheme
  showWyndhamReview?: boolean
  showMtrStations?: boolean
  showComplexInteriorMaps?: boolean
  showBuildingInteriorMaps?: boolean
} = $props()
const locale = $derived(getLocale())
let available = $state<string[]>([])
const links = $derived(
  available.map(code => {
    const local = import.meta.env.DEV && code === wyndhamReview.code
    return {
      code,
      href: local ? wyndhamReview.path : premisesPath(code),
      name: local ? wyndhamReview.name : premisesLabel(findPremises(code), locale),
    }
  }),
)
let published = $state.raw<Collection | null>(null)
let review = $state.raw<Collection | null>(null)
// Load only the bundled local review. Never query drafts or private Location geometry.
$effect(() => {
  if (
    !import.meta.env.DEV ||
    !showWyndhamReview ||
    !showBuildingInteriorMaps ||
    contextOnly ||
    premisesMapId
  )
    return
  let cancelled = false
  void import('#lib/indoor/wyndham.js')
    .then(({ data }) => {
      if (!cancelled)
        review = {
          type: 'FeatureCollection',
          features: data.venue_polygon.features.map(f => ({
            ...f,
            properties: {
              premisesMapId: '33-wyndham-street',
              stationCode: wyndhamReview.code,
              indoorName: wyndhamReview.name,
              indoorNameZh: '',
              isStation: false,
              indoorKind: 'building',
            },
          })),
        }
    })
    .catch(error => {
      if (!cancelled) console.error('Could not load local review', error)
    })
  return () => {
    cancelled = true
    review = null
  }
})
const data = $derived(
  review
    ? { ...review, features: [...(published?.features ?? []), ...review.features] }
    : published,
)
$effect(() => {
  const controller = new AbortController()
  void loadPremisesCatalogue(controller.signal)
    .then(maps => {
      if (controller.signal.aborted) return
      published = {
        type: 'FeatureCollection',
        features: maps.flatMap(entry =>
          (entry.footprint?.features ?? []).map(feature => ({
            ...feature,
            properties: {
              ...feature.properties,
              premisesMapId: entry.id,
              stationCode: entry.code,
              indoorName: entry.name,
              indoorNameZh: entry.nameZh,
              isStation: entry.kind === 'station',
              indoorKind: entry.kind,
            },
          })),
        ),
      }
    })
    .catch(error => {
      if (!controller.signal.aborted) console.error(error)
    })
  return () => controller.abort()
})
$effect(() => {
  const activeLocale = locale
  const source = data
      ? {
          ...data,
          features: data.features
            .filter(
              feature =>
                !premisesMapId || feature.properties.premisesMapId === premisesMapId,
            )
            .filter(feature =>
              feature.properties.indoorKind === 'station'
                ? showMtrStations
                : feature.properties.indoorKind === 'complex'
                  ? showComplexInteriorMaps
                  : showBuildingInteriorMaps,
            )
            .map(feature => ({
              ...feature,
              properties: {
                ...feature.properties,
                stationCode: feature.properties.stationCode,
                indoorLabel: premisesLabel(
                  {
                    name: String(feature.properties.indoorName ?? ''),
                    nameZh: String(feature.properties.indoorNameZh ?? ''),
                  },
                  activeLocale,
                ),
              },
            })),
        }
      : null,
    colour = divisionHighlightColors[theme],
    target = map
  if (!source) return
  const hasReview = source.features.some(
    f => f.properties.stationCode === wyndhamReview.code,
  )
  return untrack(() => {
    let rendering = false
    // Rasterize the supplied official SVG at its original aspect ratio for MapLibre.
    let disposed = false
    let logoReady = false
    const canvas = document.createElement('canvas')
    canvas.width = 50
    canvas.height = 40
    const ctx = canvas.getContext('2d')
    const logo = new Image()
    logo.onload = () => {
      if (disposed || !ctx) return
      ctx.drawImage(logo, 0, 0, canvas.width, canvas.height)
      logoReady = true
      render()
    }
    logo.src = '/brands/mtr.svg'
    /** Restore footprint layers after style changes. @returns Nothing. */
    const render = (): void => {
      if (disposed || rendering) return
      // The public map emits styledata for unrelated layers. Avoid serializing its
      // full style and GeoJSON sources when the overlay is already installed.
      if (
        !contextOnly &&
        target.getLayer('hype-station-footprint-fill') &&
        target.getLayer('hype-station-footprint-line') &&
        target.getLayer('hype-station-footprint-label') &&
        (!hasReview || target.getLayer('hype-indoor-review-label')) &&
        (!logoReady || target.hasImage('hype-indoor-mtr'))
      )
        return
      const style = target.getStyle()
      if (!style) return
      rendering = true
      try {
        if (ctx && logoReady && !target.hasImage('hype-indoor-mtr'))
          target.addImage(
            'hype-indoor-mtr',
            ctx.getImageData(0, 0, canvas.width, canvas.height),
            {
              pixelRatio: 2,
            },
          )
        if (!target.getSource('hype-station-footprint'))
          target.addSource('hype-station-footprint', {
            type: 'geojson',
            data: JSON.parse(JSON.stringify(source)),
          })
        // Keep station label anchors independent of polygon parts and tile clipping.
        if (!target.getSource('hype-station-labels'))
          target.addSource('hype-station-labels', {
            type: 'geojson',
            data: JSON.parse(JSON.stringify(stationLabelFeatures(source))),
          })
        if (!target.getLayer('hype-station-footprint-fill'))
          target.addLayer({
            id: 'hype-station-footprint-fill',
            type: 'fill',
            source: 'hype-station-footprint',
            minzoom: 16,
            paint: {
              'fill-color': colour,
              'fill-opacity': ['interpolate', ['linear'], ['zoom'], 16, 0, 17, 0.12],
            },
          })
        if (!target.getLayer('hype-station-footprint-line'))
          target.addLayer({
            id: 'hype-station-footprint-line',
            type: 'line',
            source: 'hype-station-footprint',
            minzoom: 16,
            paint: {
              'line-color': colour,
              'line-width': 2,
              'line-dasharray': [3, 2],
              'line-opacity': ['interpolate', ['linear'], ['zoom'], 16, 0, 17, 1],
            },
          })
        const road = style.layers.find(layer => layer.id === 'roads_labels_major')
        const typography = premisesTypography(
          road?.type === 'symbol' ? road : undefined,
        )
        // Use a separate symbol layer so the local offset and collision policy leave MTR unchanged.
        for (const local of hasReview ? [false, true] : [false]) {
          const id = local ? 'hype-indoor-review-label' : 'hype-station-footprint-label'
          if (target.getLayer(id)) continue
          target.addLayer({
            id,
            filter: [local ? '==' : '!=', ['get', 'stationCode'], wyndhamReview.code],
            type: 'symbol',
            source: 'hype-station-labels',
            minzoom: 16.5,
            layout: {
              ...typography.layout,
              'text-field': [
                'case',
                ['get', 'isStation'],
                [
                  'format',
                  ['image', 'hype-indoor-mtr'],
                  { 'vertical-align': 'center' },
                  ' ',
                  {},
                  ['get', 'indoorLabel'],
                  { 'vertical-align': 'center' },
                ],
                ['get', 'indoorLabel'],
              ],
              'text-max-width': 20,
              'text-anchor': 'bottom',
              // Leave room for the stacked book covers at the centre of this small venue.
              'text-offset': local ? [0, -9.5] : [0, -1],
              ...(local ? { 'text-size': 14, 'text-ignore-placement': true } : {}),
              'text-allow-overlap': local || contextOnly,
            },
            paint: {
              // Keep road typography, but use solid labels without an outlined dark interior.
              ...typography.paint,
              'text-color':
                theme === 'light' || theme === 'etch-light' ? '#263d49' : '#ffffff',
              'text-halo-width': 0,
              'text-opacity': ['interpolate', ['linear'], ['zoom'], 16.5, 0, 17.25, 1],
            },
          })
        }
      } catch (error) {
        // Style metadata can arrive before it accepts sources; retry on styledata.
        if (
          !(error instanceof Error) ||
          !error.message.includes('Style is not done loading')
        )
          console.error('Station outline rendering failed', error)
      } finally {
        rendering = false
      }
    }
    const enter = () => {
      target.getCanvas().style.cursor = 'pointer'
    }
    const leave = () => {
      target.getCanvas().style.cursor = ''
    }
    // Geometry is fixed for this source. Compute extents once, on first close zoom.
    let footprints: { code: string; extent: ReturnType<typeof bounds> }[] | undefined
    const updateAvailability = () => {
      if (contextOnly) return
      const close = target.getZoom() >= 16
      const viewport = close ? target.getBounds() : null
      if (viewport) {
        footprints ??= source.features.map(feature => ({
          code: String(feature.properties.stationCode),
          extent: bounds(feature),
        }))
        available = [
          ...new Set(
            footprints
              .filter(({ extent: b }) =>
                viewport.intersects([
                  [b[0], b[1]],
                  [b[2], b[3]],
                ]),
              )
              .map(({ code }) => code),
          ),
        ]
      } else available = []
      preloadVisibleIndoorMaps(
        available.map(code => indoorSnapshots[code]).filter(Boolean),
      )
    }
    target.on('style.load', render)
    target.on('styledata', render)
    target.on('idle', render)
    target.on('moveend', updateAvailability)
    target.on('resize', updateAvailability)
    updateAvailability()
    if (!contextOnly) {
      target.on('mouseenter', 'hype-station-footprint-label', enter)
      if (hasReview) target.on('mouseenter', 'hype-indoor-review-label', enter)
      target.on('mouseleave', 'hype-station-footprint-label', leave)
      if (hasReview) target.on('mouseleave', 'hype-indoor-review-label', leave)
      target.on('mouseenter', 'hype-station-footprint-fill', enter)
      target.on('mouseleave', 'hype-station-footprint-fill', leave)
    }
    render()
    return () => {
      if (!contextOnly) {
        available = []
        preloadVisibleIndoorMaps([])
      }
      disposed = true
      logo.onload = null
      target.off('style.load', render)
      target.off('styledata', render)
      target.off('idle', render)
      target.off('moveend', updateAvailability)
      target.off('resize', updateAvailability)
      target.off('mouseenter', 'hype-station-footprint-label', enter)
      if (hasReview) target.off('mouseenter', 'hype-indoor-review-label', enter)
      target.off('mouseleave', 'hype-station-footprint-label', leave)
      if (hasReview) target.off('mouseleave', 'hype-indoor-review-label', leave)
      target.off('mouseenter', 'hype-station-footprint-fill', enter)
      target.off('mouseleave', 'hype-station-footprint-fill', leave)
      for (const id of [
        'hype-station-footprint-label',
        'hype-indoor-review-label',
        'hype-station-footprint-line',
        'hype-station-footprint-fill',
      ])
        if (target.getLayer(id)) target.removeLayer(id)
      if (target.getSource('hype-station-labels'))
        target.removeSource('hype-station-labels')
      if (target.hasImage('hype-indoor-mtr')) target.removeImage('hype-indoor-mtr')
      if (target.getSource('hype-station-footprint'))
        target.removeSource('hype-station-footprint')
    }
  })
})
</script>

{#each links as { code, name, href } (code)}
  <a
    {href}
    class="focus:bg-panel focus:text-primary sr-only focus:not-sr-only focus:absolute focus:right-4 focus:bottom-12 focus:z-50 focus:rounded-lg focus:p-3"
    >Open {name} indoor map</a
  >
{/each}
