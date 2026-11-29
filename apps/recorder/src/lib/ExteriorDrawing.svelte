<script lang="ts">
// SVELTE
import { onMount } from 'svelte'
// I18N
import { t } from './i18n'
import { mapContext } from './mapContext.svelte'
import {
  installRecorderBasemap,
  updateSimplifiedRoads,
  recorderBasemap,
  recorderStreetAttribution,
} from './recorderBasemap'
import { contains } from '../../../../src/lib/indoor/navigation/geometry'
import type { Polygon, MultiPolygon, Feature, FeatureCollection } from 'geojson'
import { preferences } from './preferences.svelte'
// MAP
import {
  Map as StreetMap,
  Marker,
  LngLatBounds,
  type VectorTileSource,
  type GeoJSONSource,
} from 'maplibre-gl'
import { loadMapLibre } from '../../../../src/lib/map/maplibreAssets'
// TYPES
import type {
  MapPoint,
  RecorderPlace,
} from '../../../../src/lib/fieldResearch/recorder'
let {
  places,
  locationId,
  point,
  onpick,
  onready,
  active = true,
  onstartfailure,
  fullScreen = false,
  highlightBuilding = null,
  footprint = null,
  buildingOutlines = null,
}: {
  buildingOutlines?: FeatureCollection<Polygon | MultiPolygon> | null
  highlightBuilding?: MapPoint | null
  footprint?: Polygon | MultiPolygon | null
  active?: boolean
  onstartfailure?: () => void
  fullScreen?: boolean
  places: RecorderPlace[]
  locationId: string
  point: MapPoint | null
  onready?: (map: StreetMap) => void
  onpick?: (point: MapPoint, id: string) => void
} = $props()
let container: HTMLElement
let map = $state.raw<StreetMap>()
let problem = $state('')
let tilesReady = $state(false)
let lastSourceLoad = 0
let tileError = false
let activeLanguage: typeof preferences.language
let activeTheme: typeof preferences.theme
onMount(() => {
  installRecorderBasemap()
  let instance: StreetMap | undefined
  let disposed = false
  let resize: ResizeObserver | undefined
  void loadMapLibre()
    .then(() => {
      if (disposed) return
      try {
        const visible = places.flatMap(p => (p.point ? [p.point] : []))
        const centre: MapPoint = point ??
          highlightBuilding ??
          places.find(p => p.id === locationId)?.point ??
          visible[0] ?? [114.17, 22.31]
        lastSourceLoad = Date.now()
        activeLanguage = preferences.language
        activeTheme = preferences.theme
        instance = new StreetMap({
          container,
          locale: {
            'Map.Title': t('map'),
            'Map.Description': t('map_description'),
            'Marker.Title': t('marker'),
            'NavigationControl.ZoomIn': t('zoom_in'),
            'NavigationControl.ZoomOut': t('zoom_out'),
            'NavigationControl.ResetBearing': t('reset_bearing_to_north'),
            'AttributionControl.ToggleAttribution': t('toggle_attribution'),
          },
          trackResize: !fullScreen,
          center: centre,
          bearing: mapContext.bearing,
          zoom: visible.length || point ? 18 : 10,
          style: recorderBasemap(activeTheme === 'hype-dark', activeLanguage),
          attributionControl: {
            compact: true,
            customAttribution: recorderStreetAttribution,
          },
        })
        if (fullScreen) {
          // Leave the GPU canvas at its rendered size while the retained view is hidden.
          let width = container.clientWidth
          let height = container.clientHeight
          resize = new ResizeObserver(() => {
            const nextWidth = container.clientWidth
            const nextHeight = container.clientHeight
            if (
              !nextWidth ||
              !nextHeight ||
              (width === nextWidth && height === nextHeight)
            )
              return
            width = nextWidth
            height = nextHeight
            instance?.resize()
          })
          resize.observe(container)
        }
        if (!point && !locationId && visible.length > 1) {
          const bounds = new LngLatBounds()
          for (const coordinate of visible) bounds.extend(coordinate)
          instance.fitBounds(bounds, {
            padding: 40,
            maxZoom: 18,
            duration: 0,
            bearing: mapContext.bearing,
          })
        }
        // MapLibre opens its compact details on creation. Close it before the first paint, independent of tile loading.
        const credits = container.querySelector<HTMLDetailsElement>(
          'details.maplibregl-ctrl-attrib',
        )
        if (credits) {
          credits.open = false
          credits.classList.remove('maplibregl-compact-show')
        }
        instance.on('idle', () => {
          if (instance) {
            tilesReady = instance.isSourceLoaded('hongkong-latest')
            if (tilesReady && activeLanguage === 'zh-Hans')
              updateSimplifiedRoads(instance)
          }
        })
        instance.on('rotate', () => {
          if (instance) mapContext.bearing = instance.getBearing()
        })
        instance.on('error', () => {
          tileError = true
          problem = t('some_street_tiles_could_not_load')
        })
        instance.on('sourcedata', event => {
          if (
            event.sourceId === 'hongkong-latest' &&
            event.sourceDataType === 'content'
          ) {
            tileError = false
            problem = ''
          }
        })
        instance.on('click', event => {
          if (locationId)
            onpick?.([event.lngLat.wrap().lng, event.lngLat.lat], locationId)
        })
        map = instance
        onready?.(instance)
      } catch {
        onstartfailure?.()
        problem = t('the_street_map_could_not_start_on_this_device')
      }
    })
    .catch(() => {
      if (!disposed) {
        onstartfailure?.()
        problem = t('the_street_map_could_not_start_on_this_device')
      }
    })
  return () => {
    disposed = true
    resize?.disconnect()
    instance?.remove()
  }
})
// Refresh an expired or failed preload on reveal while keeping the rendered canvas and camera.
$effect(() => {
  if (!active || !map || (!tileError && Date.now() - lastSourceLoad < 300_000)) return
  const source = map.getSource<VectorTileSource>('hongkong-latest')
  if (source?.url) {
    lastSourceLoad = Date.now()
    tileError = false
    tilesReady = false
    source.setUrl(source.url)
  }
})
$effect(() => {
  if (
    !map ||
    (activeTheme === preferences.theme && activeLanguage === preferences.language)
  )
    return
  activeLanguage = preferences.language
  activeTheme = preferences.theme
  tilesReady = false
  map.setStyle(recorderBasemap(activeTheme === 'hype-dark', activeLanguage))
})
$effect(() => {
  if (!map) return
  const markers = places.flatMap(place => {
    if (!place.point || !onpick) return []
    const element = document.createElement('button')
    element.type = 'button'
    element.textContent = '●'
    element.className =
      'grid size-10 place-items-center rounded-full text-xl text-on-accent'
    element.style.background =
      place.id === locationId ? 'var(--theme-primary)' : 'var(--theme-surface)'
    element.style.color =
      place.id === locationId ? 'var(--theme-on-primary)' : 'var(--theme-text)'
    element.setAttribute('aria-label', place.name)
    element.onclick = event => {
      event.stopPropagation()
      onpick?.(place.point!, place.id)
    }
    return [new Marker({ element }).setLngLat(place.point).addTo(map!)]
  })
  if (point) markers.push(new Marker({ color: '#e84666' }).setLngLat(point).addTo(map))
  return () => {
    for (const marker of markers) marker.remove()
  }
})
// Session stacks use the same registered footprints as the record locator, independently of basemap geometry.
$effect(() => {
  const target = map
  const data = buildingOutlines
  if (!target || !data) return
  const id = 'recorder-building-outlines'
  function draw(): void {
    if (!target!.isStyleLoaded() || target!.getSource(id)) return
    target!.addSource(id, { type: 'geojson', data: data! })
    target!.addLayer({
      id: id + '-fill',
      type: 'fill',
      source: id,
      paint: { 'fill-color': '#bba6ef', 'fill-opacity': 0.12 },
    })
    target!.addLayer({
      id,
      type: 'line',
      source: id,
      paint: { 'line-color': '#bba6ef', 'line-width': 2.5 },
    })
    target!.getContainer().dataset.recorderBuildingOutlines = String(
      data!.features.length,
    )
  }
  target.on('idle', draw)
  target.on('style.load', draw)
  draw()
  return () => {
    target.off('idle', draw)
    target.off('style.load', draw)
    for (const layer of [id, id + '-fill'])
      if (target.getLayer(layer)) target.removeLayer(layer)
    if (target.getSource(id)) target.removeSource(id)
    delete target.getContainer().dataset.recorderBuildingOutlines
  }
})
// Reapply the selected building after tile arrivals and theme changes.
$effect(() => {
  const target = map
  const anchor = highlightBuilding
  const geometry = footprint
  if (!target || (!anchor && !geometry)) return
  const fallback =
    anchor && !geometry && !point
      ? new Marker({ color: '#e84666' }).setLngLat(anchor).addTo(target)
      : null
  const sourceId = 'record-building'
  let previous = ''
  /** Refresh the outline and show the location marker when no outline is available. */
  function highlight(): void {
    if (!target!.isStyleLoaded()) return
    let features: Feature[] = geometry
      ? [{ type: 'Feature', properties: {}, geometry }]
      : []
    if (!geometry && anchor && target!.getSource('hongkong-latest')) {
      const candidates = target!.querySourceFeatures('hongkong-latest', {
        sourceLayer: 'buildings',
      })
      const selected = candidates.find(feature => contains(anchor!, feature))
      if (selected)
        features = candidates.filter(
          feature =>
            feature === selected ||
            (selected.id !== undefined && feature.id === selected.id),
        )
    }
    if (fallback) fallback.getElement().hidden = features.length > 0
    const data: FeatureCollection = { type: 'FeatureCollection', features }
    if (!target!.getSource(sourceId)) {
      target!.addSource(sourceId, { type: 'geojson', data })
      target!.addLayer({
        id: sourceId + '-fill',
        type: 'fill',
        source: sourceId,
        paint: { 'fill-color': '#e84666', 'fill-opacity': 0.3 },
      })
      target!.addLayer({
        id: sourceId + '-outline',
        type: 'line',
        source: sourceId,
        paint: { 'line-color': '#e84666', 'line-width': 3 },
      })
      previous = JSON.stringify(data)
    } else {
      const next = JSON.stringify(data)
      if (next !== previous) {
        previous = next
        target!.getSource<GeoJSONSource>(sourceId)!.setData(data)
      }
    }
    target!.getContainer().dataset.highlightedBuildings = String(features.length)
  }
  target.on('idle', highlight)
  target.on('style.load', highlight)
  highlight()
  return () => {
    fallback?.remove()
    target.off('idle', highlight)
    target.off('style.load', highlight)
    for (const id of [sourceId + '-outline', sourceId + '-fill'])
      if (target.getLayer(id)) target.removeLayer(id)
    if (target.getSource(sourceId)) target.removeSource(sourceId)
    delete target.getContainer().dataset.highlightedBuildings
  }
})
$effect(() => {
  const target =
    point ?? highlightBuilding ?? places.find(row => row.id === locationId)?.point
  if (map && target) map.easeTo({ center: target, duration: 250 })
})
</script>
<section
  bind:this={container}
  aria-label={t('exterior_map')}
  aria-busy={!tilesReady}
  class={fullScreen
    ? 'bg-surface -mx-4 -mt-3 min-h-0 flex-1'
    : 'bg-surface h-[46dvh] min-h-64 rounded-xl'}
></section>
{#if problem}
  <small role="status">{problem}</small>
{/if}

<style>
/* The map credit stays dark in either Recorder palette. MapLibre supplies the info glyph. */
section :global(.maplibregl-ctrl-attrib.maplibregl-compact) {
  color-scheme: dark;
  color: #f4f0fa;
  background-color: #10121b;
}
section :global(.maplibregl-ctrl-attrib a) {
  color: inherit;
  text-decoration: underline;
}
section :global(.maplibregl-ctrl-attrib .maplibregl-ctrl-attrib-button) {
  background-color: transparent;
  filter: invert(1);
}
</style>
