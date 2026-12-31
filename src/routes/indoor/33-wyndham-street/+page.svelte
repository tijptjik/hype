<script lang="ts">
// SVELTE
import { onMount, untrack } from 'svelte'
import { page } from '$app/state'
import { goto } from '$app/navigation'
// COMPONENTS
import StationScene from '#lib/bits/patterns/station/StationScene.svelte'
import StationCameraControls from '#lib/bits/patterns/station/StationCameraControls.svelte'
// INDOOR
import { StationState } from '#lib/indoor/station.svelte.js'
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
import type { Place } from '#lib/indoor/model.js'

// Read the two sheets through Vite's development server only. Never emit production assets.
const sheets = '/src/routes/indoor/33-wyndham-street/'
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
const station = new StationState(() => null, false)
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
/** Focus a directory entry in the same scene as direct polygon selection. */
function select(place: Place) {
  site = false
  station.select(place)
}
onMount(() => {
  const query = page.url.searchParams
  station.loadDraft(model)
  const place = station.entries.find(p => p.id === query.get('area'))
  station.floor = place?.levelId ?? (query.get('floor') === '27' ? '27' : 'G')
  change(query.get('view') ?? '3d')
  if (place && !station.exploded && !site) station.selected = place
  if (query.get('overlay') === '1') station.artworkOpacity = opacity
  ready = true
  return () => station.dispose()
})
$effect(() => {
  if (!ready) return
  const area = station.selected?.id,
    mode = view,
    visible = station.artworkOpacity > 0
  untrack(() => {
    const current = page.shallow?.url ?? page.url
    const url = new URL(current.href)
    if (area) url.searchParams.set('area', area)
    else url.searchParams.delete('area')
    if (!area && station.floor === '27') url.searchParams.set('floor', '27')
    else url.searchParams.delete('floor')
    url.searchParams.set('view', mode)
    if (visible) url.searchParams.set('overlay', '1')
    else url.searchParams.delete('overlay')
    if (current.href !== url.href)
      void goto(url, { shallow: true, replace: true, state: page.state })
  })
})
</script>
<main
  inert={!ready}
  class="fixed inset-0 grid grid-rows-[auto_minmax(0,1fr)_auto] bg-[var(--station-paper)] text-[var(--station-ink)] md:grid-cols-[minmax(0,1fr)_18rem] md:grid-rows-[auto_minmax(0,1fr)]"
>
  <header
    class="flex flex-wrap items-center justify-between gap-2 px-4 py-3 md:col-span-2"
  >
    <div>
      <h1 class="text-lg font-semibold">Wyndham Social</h1>
      <p class="text-xs">33 Wyndham Street · Estimated indoor model</p>
    </div>
    <nav class="flex flex-wrap gap-1 text-sm">
      {#each ['G', '27'] as floor}
        <button
          type="button"
          class="rounded-lg px-3 py-2 aria-pressed:bg-[var(--station-paid)]"
          aria-pressed={!station.exploded && station.floor === floor}
          onclick={() => {
            station.openFloor(floor)
            station.fitView()
          }}
        >
          {floor}/F
        </button>
      {/each}
      {#each [
        ['plan', 'Plan'],
        ['3d', '3D'],
        ['stack', 'Both floors'],
        ['site', 'Site'],
      ] as [mode, label]}
        <button
          type="button"
          class="rounded-lg px-3 py-2 aria-pressed:bg-[var(--station-paid)]"
          aria-pressed={view === mode}
          onclick={() => change(mode)}
        >
          {label}
        </button>
      {/each}
    </nav>
  </header>
  <section class="relative min-h-0 overflow-hidden bg-[var(--station-canvas)]">
    {#if ready}
      <StationScene
        {station}
        data={model}
        {plans}
        onSelect={() => {
          site = false
        }}
      >
        {#snippet details(id, camera)}
          {#if id === 'G' || id === '27'}
            <g pointer-events="none" stroke="var(--station-edge)" stroke-width="0.035">
              {#each relief(id, camera) as face}
                <polygon
                  points={face.points}
                  fill="var(--station-room)"
                  fill-opacity=".48"
                />
                <polyline points={face.cap} fill="none" />
              {/each}
              {#if id === 'G'}
                {#each gallerySwings as leaf}
                  <polyline
                    points={leaf.map(p => camera.project(toWorld(p), id)).join(' ')}
                    fill="none"
                  />
                {/each}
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
                    stroke-width=".12"
                    text-anchor="middle"
                    font-size=".54"
                  >
                    {label[2]}
                  </text>
                {/each}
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
                  r=".32"
                  fill={a.colour}
                  stroke="var(--station-ink)"
                  data-location={a.location}
                />
                <text
                  {x}
                  y={y - 0.7}
                  font-size=".74"
                  font-weight="600"
                  text-anchor="middle"
                  fill="var(--station-ink)"
                  stroke="var(--station-paper)"
                  stroke-width=".15"
                  paint-order="stroke"
                >
                  {a.name}
                </text>
              {/each}
            </g>
          {/if}
        {/snippet}
      </StationScene>
    {/if}
  </section>
  <aside
    class="grid max-h-[35dvh] content-start gap-4 overflow-y-auto p-4 md:max-h-none"
  >
    <button
      type="button"
      aria-pressed={station.artworkOpacity > 0}
      class="rounded-lg border p-2 text-sm aria-pressed:bg-[var(--station-paid)]"
      onclick={() => {
        if (station.artworkOpacity) {
          opacity = station.artworkOpacity
          station.artworkOpacity = 0
        } else station.artworkOpacity = opacity
      }}
    >
      Brochure overlay
    </button>
    <StationCameraControls {station} planBearing={registration.bearing} />
    <p class="text-xs">
      Drag to pan, right-drag to orbit, scroll to zoom. Pinch and twist with two
      fingers.
    </p>
    {#each ['G', '27'] as floor}
      <div>
        <h2 class="mb-2 font-semibold">{floor}/F</h2>
        <div class="grid grid-cols-2 gap-1">
          {#each station.entries.filter(p => p.levelId === floor) as place}
            <button
              type="button"
              class="rounded-md bg-[var(--station-canvas)] p-2 text-left text-sm aria-pressed:bg-[var(--station-paid)]"
              aria-pressed={station.selected?.id === place.id}
              onclick={() => select(place)}
            >
              {place.name.en}
            </button>
          {/each}
        </div>
      </div>
    {/each}
    <p class="text-xs">
      Brochure pages 3 and 9 · Approximate fit to the office lifts. Floor spacing is
      schematic. Access and step-free routes are unverified.
    </p>
  </aside>
</main>
