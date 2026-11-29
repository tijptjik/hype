<script module lang="ts">
const streetCache = new Map<string, import('./planGeography').MapStreet[]>()
</script>
<script lang="ts">
// SVELTE
import { onMount } from 'svelte'
// MAP
import { Map as StreetMap } from 'maplibre-gl'
import { installRecorderBasemap } from './recorderBasemap'
import { loadMapLibre } from '../../../../src/lib/map/maplibreAssets'
import { mapStreets, type MapStreet } from './planGeography'
import type { MapPoint } from '../../../../src/lib/fieldResearch/recorder'
let {
  point,
  onstreets,
}: { point: MapPoint; onstreets: (streets: MapStreet[]) => void } = $props()
let container: HTMLDivElement
onMount(() => {
  const key = point.map(n => n.toFixed(5)).join(',')
  const cached = streetCache.get(key)
  if (cached) {
    onstreets(cached)
    return
  }
  let map: StreetMap | undefined
  let disposed = false
  installRecorderBasemap()
  void loadMapLibre()
    .then(() => {
      if (disposed) return
      map = new StreetMap({
        container,
        center: point,
        zoom: 17,
        interactive: false,
        attributionControl: false,
        style: {
          version: 8,
          sources: {
            roads: {
              type: 'vector',
              url: 'recorder-vector://tiles.saanseoi.hk/hongkong-latest.json',
            },
          },
          layers: [
            {
              id: 'roads',
              type: 'line',
              source: 'roads',
              'source-layer': 'roads',
              // The container is invisible; keep the layer active so MapLibre loads its tiles.
              paint: { 'line-opacity': 1 },
            },
          ],
        },
      })
      map.on('error', () => {
        /* Keep the drawing available when the basemap is offline. */
      })
      map.on('idle', () => {
        if (!map || disposed) return
        const streets = mapStreets(
          map.querySourceFeatures('roads', { sourceLayer: 'roads' }),
        )
        // An empty early idle must not dispose the map before road tiles arrive.
        if (!streets.length) return
        streetCache.set(key, streets)
        onstreets(streets)
        map.remove()
        map = undefined
      })
    })
    .catch(() => {
      /* Geographic context can be retried on the next drawing visit. */
    })
  const timeout = setTimeout(() => {
    map?.remove()
    map = undefined
  }, 20000)
  return () => {
    clearTimeout(timeout)
    disposed = true
    map?.remove()
  }
})
</script>
<div
  aria-hidden="true"
  class="pointer-events-none fixed top-0 -left-[1024px] h-[512px] w-[512px] opacity-0"
>
  <div class="size-full" bind:this={container}></div>
</div>
