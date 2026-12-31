<script lang="ts">
// SVELTE
import { onMount, untrack } from 'svelte'
import { page } from '$app/state'
import { goto } from '$app/navigation'
// CONTEXT
import { getAppCtx } from '#lib/context/app.svelte.js'
import { premisesNameI18n } from '#lib/indoor/premisesLabels.js'
// INDOOR
import {
  data as model,
  areas,
  registration,
  planFrame,
  trace,
  relief,
  gallerySwings,
  streets,
  toWorld,
} from '#lib/indoor/wyndham.js'

// Read the two sheets through Vite's development server only. Never emit production assets.
const sheets = '/src/routes/(public)/(app)/indoor/33-wyndham-street/'
const clip = 'polygon(2% 19%,98% 19%,98% 87%,17% 87%,17% 84%,2% 84%)'
const plans = {
  G: { src: `${sheets}ground.png`, frame: planFrame('G'), clip },
  '27': { src: `${sheets}studio.png`, frame: planFrame('27'), clip },
}
const roomShapes = areas.map(a => {
  const shape = model.unit_polygon.features.find(u => u.properties.unit_id === a.id)
  if (!shape) throw Error(`Missing area ${a.id}`)
  return { ...a, shape }
})
const app = getAppCtx()
const station = app.station
let ready = $state(false)
let site = $state(false)
let opacity = $state(0.65)
const view = $derived(
  station.exploded ? 'stack' : site ? 'site' : station.planTilt ? '3d' : 'plan',
)
/** Apply a camera preset without changing the active room on the same level. */
function change(mode: string) {
  const floor = station.floor
  const selected = station.selected
  station.selectLevel(mode === 'stack' ? 'all' : floor)
  site = mode === 'site'
  station.bearing = site ? 0 : registration.bearing
  station.planTilt = mode === 'plan' || site ? 0 : 39
  station.fitView()
  if (mode !== 'stack' && !site) station.selected = selected
}
onMount(() => {
  const query = page.url.searchParams
  const name = { name: 'Wyndham Social', nameZh: '' }
  const camera = station.reviewOrigin ?? {
    center: registration.origin,
    bearing: 0,
    pitch: 0,
    zoom: 18,
  }
  station.reviewOrigin = null
  const cleanup = station.openReview(
    model,
    {
      ...name,
      id: '33-wyndham-street',
      slug: '33-wyndham-street',
      kind: 'building',
      i18n: premisesNameI18n(name),
    },
    {
      plans,
      details,
      controls,
      bearing: registration.bearing,
      exit: () => {
        const params = new URLSearchParams({
          mapTracking: 'true',
          lng: String(camera.center[0]),
          lat: String(camera.center[1]),
          zoom: String(camera.zoom),
          pitch: String(camera.pitch),
          bearing: String(camera.bearing),
        })
        app.mapController?.jumpTo(camera)
        void goto(`/?${params}`, { replace: true })
      },
    },
  )
  const place = station.entries.find(p => p.id === query.get('area'))
  station.floor = place?.levelId ?? (query.get('floor') === '27' ? '27' : 'G')
  change(query.get('view') ?? '3d')
  if (place && !station.exploded && !site) station.selected = place
  if (query.get('overlay') === '1') station.artworkOpacity = opacity
  ready = true
  return cleanup
})
$effect(() => {
  if (!ready || !station.review) return
  const area = station.selected?.id,
    floor = station.floor,
    mode = view,
    visible = station.artworkOpacity > 0
  untrack(() => {
    const current = page.shallow?.url ?? page.url
    const url = new URL(current.href)
    if (area) url.searchParams.set('area', area)
    else url.searchParams.delete('area')
    if (!area && floor === '27') url.searchParams.set('floor', '27')
    else url.searchParams.delete('floor')
    url.searchParams.set('view', mode)
    if (visible) url.searchParams.set('overlay', '1')
    else url.searchParams.delete('overlay')
    if (current.href !== url.href)
      void goto(url, { shallow: true, replace: true, state: page.state })
  })
})
</script>
<svelte:head><title>Wyndham Social · HYPE.HK</title></svelte:head>
{#snippet controls()}
  <div class="mb-2 flex flex-wrap gap-2 text-sm">
    {#each [
      ['plan', 'Plan'],
      ['3d', '3D'],
      ['site', 'Site'],
    ] as [key, label]}
      <button
        type="button"
        class="text-primary aria-pressed:font-semibold"
        aria-pressed={view === key}
        onclick={() => change(key)}
      >
        {label}
      </button>
    {/each}
  </div>
  <button
    type="button"
    aria-pressed={station.artworkOpacity > 0}
    class="mb-2 rounded-lg border p-2 text-sm aria-pressed:bg-[var(--station-paid)] aria-pressed:text-[var(--station-ink)]"
    onclick={() => {
      if (station.artworkOpacity) {
        opacity = station.artworkOpacity
        station.artworkOpacity = 0
      } else station.artworkOpacity = opacity
    }}
  >
    Brochure overlay
  </button>
{/snippet}
{#snippet details(
  id: string,
  camera: import('#lib/indoor/scene.js').StationProjection,
  scale: number,
)}
  {#if id === 'G' || id === '27'}
    <g pointer-events="none" stroke="var(--station-edge)" stroke-width="0.035">
      {#each relief(id, camera) as face}
        <polygon points={face.points} fill="var(--station-room)" fill-opacity=".48" />
        <polyline points={face.cap} fill="none" />
      {/each}
      {#if id === 'G'}
        {#each gallerySwings as leaf}
          <polyline
            points={leaf.map(p => camera.project(toWorld(p), id)).join(' ')}
            fill="none"
          />
        {/each}
        {#if scale < 0.065 || site}
          {#each [
            [100, 300, 'Wyndham Street'],
            [636, 190, 'To D’Aguilar Street'],
            [373, 130, 'Reception'],
            [560, 286, 'Lobby'],
          ] as label}
            {@const point = camera.project(
              toWorld(trace('G', Number(label[0]), Number(label[1]))),
              id,
            )}
            <text
              x={point[0]}
              y={point[1]}
              fill="var(--station-ink)"
              stroke="var(--station-paper)"
              paint-order="stroke"
              stroke-width={3 * scale}
              text-anchor="middle"
              font-size={12 * scale}
            >
              {label[2]}
            </text>
          {/each}
        {/if}
        {#if site}
          {#each streets as line}
            <polyline
              points={line.map(p => camera.project(p, id)).join(' ')}
              fill="none"
              stroke-width=".4"
            />
          {/each}
        {/if}
      {/if}
      {#each roomShapes.filter(a => a.floor === id) as a}
        {@const [x, y] = camera.project(toWorld(a.point), id)}
        <path
          d={camera.path(a.shape)}
          fill={a.colour}
          fill-opacity={station.artworkOpacity ? 0 : 0.22}
          fill-rule="evenodd"
          stroke="none"
        />
        <circle
          cx={x}
          cy={y}
          r={5 * scale}
          fill={a.colour}
          stroke="var(--station-ink)"
          data-location={a.location}
        />
        <text
          {x}
          y={y - 17 * scale}
          font-size={14 * scale}
          font-weight="600"
          text-anchor="middle"
          fill="var(--station-ink)"
          stroke="var(--station-paper)"
          stroke-width={3 * scale}
          paint-order="stroke"
        >
          {scale > 0.065 ? a.name.replace('Social ', '') : a.name}
        </text>
      {/each}
    </g>
  {/if}
{/snippet}
