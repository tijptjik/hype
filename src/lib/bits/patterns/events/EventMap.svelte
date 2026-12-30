<script lang="ts">
// MAP
import { LngLatBounds, Marker, type Map as LibreMap } from 'maplibre-gl'
import { NavigationControl } from 'svelte-maplibre-gl'
// COMPONENTS
import MapSurface from '#lib/bits/custom/map/MapSurface.svelte'
// I18N
import { getLocaleKey } from '#lib/i18n.js'
// MAP STYLE
import {
  applyRuntimeBasemapSource,
  buildCatalogMapStyle,
  getConfiguredBasemapAccessToken,
  getDefaultMapStyleKey,
} from '#lib/map/styles/index.js'
import { resolveMapStyleSpriteUrls } from '#lib/map/styles/runtime.js'

let {
  points,
  select,
}: {
  points: {
    id: string
    name: string
    center: [number, number]
    claimed: boolean
    full: boolean
    drop: boolean
  }[]
  select: (id: string) => void
} = $props()
let map = $state.raw<LibreMap>()
const style = applyRuntimeBasemapSource(
  resolveMapStyleSpriteUrls(
    buildCatalogMapStyle(getDefaultMapStyleKey(), { locale: getLocaleKey() }),
  ),
  getConfiguredBasemapAccessToken(),
)
$effect(() => {
  const instance = map
  if (!instance || !points.length) return
  const bounds = new LngLatBounds()
  const markers = points.map(p => {
    bounds.extend(p.center)
    const element = document.createElement('button')
    element.type = 'button'
    element.className =
      'grid size-9 place-items-center border-2 border-white font-bold text-white shadow-md ' +
      (p.drop ? 'rounded-md ' : 'rounded-full ') +
      (p.claimed ? 'bg-teal-700' : p.full ? 'bg-slate-600' : 'bg-rose-700')
    element.textContent = p.claimed ? '✓' : p.drop ? 'D' : p.full ? '–' : '+'
    element.setAttribute('aria-label', p.name)
    element.title = p.name
    element.onclick = () => select(p.id)
    return new Marker({ element }).setLngLat(p.center).addTo(instance)
  })
  instance.fitBounds(bounds, { padding: 52, maxZoom: 16, duration: 0 })
  return () => {
    for (const marker of markers) marker.remove()
  }
})
</script>
<div class="border-border relative h-72 overflow-hidden rounded-xl border">
  <MapSurface bind:map {style} center={points[0].center} zoom={14} class="h-full w-full"
    ><NavigationControl /></MapSurface
  >
</div>
