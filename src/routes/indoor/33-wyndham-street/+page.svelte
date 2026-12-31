<script lang="ts">
// SVELTE
import { onMount } from 'svelte'
import { page } from '$app/state'
import { goto } from '$app/navigation'
// INDOOR
import {
  areas,
  streets,
  gallerySwings,
  data as model,
  directory,
  relief,
  registration,
  toWorld,
  type Floor,
} from '#lib/indoor/wyndham.js'
import { stationProjection, type Point } from '#lib/indoor/scene.js'
import { stationLevelOptions } from '#lib/indoor/levels.js'
import { value } from '#lib/indoor/model.js'

// Keep server-rendered controls inert until the selection handlers are attached.
let ready = $state(false)
onMount(() => {
  ready = true
})
const levels = stationLevelOptions(model.level_polygon.features).slice(1).reverse()
const current = $derived(page.shallow?.url ?? page.url)
const selected = $derived(
  areas.find(a => a.id === current.searchParams.get('area')) ?? areas[0],
)
const floor = $derived(selected.floor)
const view = $derived(current.searchParams.get('view') ?? '3d')
const stacked = $derived(view === 'stack')
const site = $derived(view === 'site')
const tilt = $derived(site || view === 'plan' ? 0 : stacked ? 48 : 39)
const camera = $derived(
  stationProjection(model, stacked, {
    bearing: site ? 0 : registration.bearing,
    tilt,
    spacing: 16,
  }),
)
const floors = $derived<Floor[]>(stacked ? ['G', '27'] : [floor])
const levelTitle = $derived(floor === 'G' ? 'Ground floor' : '27th floor')
const pin = $derived(toWorld(selected.point))
const project = (p: Point, level: Floor) => camera.project(toWorld(p), level)
/** Keep view and selected Area shareable without reloading the scene.
 * @param key Query parameter.
 * @param v New selection.
 * @returns Nothing.
 */
function change(key: string, v: string): void {
  const url = new URL(current.href)
  url.searchParams.set(key, v)
  void goto(url, { shallow: true, replace: true, state: page.state })
}
/** Select the first Area when switching to a different floor.
 * @param level Hype level ID.
 * @returns Nothing.
 */
function choose(level: string): void {
  if (level === floor) return
  const target = areas.find(a => a.floor === level)
  if (target) change('area', target.id)
}
/** Resolve a room finish or a neutral circulation surface.
 * @param id Plan unit identifier.
 * @returns SVG fill.
 */
function colour(id: string): string {
  return (
    areas.find(a => a.id === id)?.colour ??
    (id.includes('lift')
      ? '#647681'
      : id.endsWith('pantry') || id.endsWith('reception')
        ? '#e7926b'
        : '#d0d9d6')
  )
}
const labels: Record<Floor, [string, Point][]> = {
  G: [
    ['RECEPTION', [-3.5, -5.38]],
    ['F&B LOBBY', [6, -2.9]],
    ['LIFTS', [1.12, 4.25]],
    ['WYNDHAM ST  ↓', [-15.9, 7.95]],
    ['D’AGUILAR ST  ↑', [9, -8.4]],
  ],
  '27': [
    ['PANTRY', [2.85, -0.28]],
    ['LIFTS', [1.12, 4.18]],
  ],
}
</script>

<svelte:head><title>33 Wyndham Street · Hype Indoor</title></svelte:head>
<main
  inert={!ready}
  style:background={'#101b24'}
  class="fixed inset-0 z-[500] flex flex-col overflow-auto bg-[#101b24] text-[#edf4f5]"
>
  <header
    class="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-5 py-5 md:px-10"
  >
    <div>
      <div class="mb-1 text-xs font-semibold tracking-[.19em] text-[#87c9c3] uppercase">
        Hype / Indoor preview
      </div>
      <h1 class="text-2xl font-semibold tracking-tight md:text-3xl">
        33 Wyndham Street
      </h1>
    </div>
    <nav
      style:background={'#21333f'}
      aria-label="Map view"
      class="flex rounded-xl bg-[#21333f] p-1"
    >
      {#each [
        ['plan', 'Plan'],
        ['3d', '3D'],
        ['stack', 'Both floors'],
        ['site', 'Site'],
      ] as option}
        <button
          type="button"
          style:background={view === option[0] ? '#36505e' : undefined}
          class="rounded-lg px-4 py-2 text-sm font-medium hover:bg-white/10"
          aria-pressed={view === option[0]}
          onclick={() => change('view', option[0])}
        >
          {option[1]}
        </button>
      {/each}
    </nav>
  </header>
  <div class="flex flex-1 flex-col md:min-h-0 md:flex-row">
    <section
      class="relative flex min-h-[340px] flex-1 flex-col"
      aria-label="Indoor map"
    >
      <div class="flex items-center justify-between px-5 pt-5 md:px-10">
        <div class="flex gap-2">
          {#each levels as level}
            <button
              type="button"
              style:background={floor === level.value ? '#36505e' : undefined}
              aria-pressed={floor === level.value}
              onclick={() => choose(level.value)}
              class="rounded-lg border border-white/15 px-4 py-2 text-sm font-semibold hover:bg-white/10 aria-pressed:border-[#a3dfd5]"
            >
              {level.value}/F
            </button>
          {/each}
        </div>
        <div class="text-sm text-[#b3c5ce]">
          {site ? 'North up' : stacked ? 'Compressed separation' : levelTitle}
        </div>
      </div>
      <svg
        aria-label="Wyndham Social floor model"
        class="h-0 min-h-[260px] w-full flex-1"
        style:height={'0px'}
        viewBox={site
          ? '-33 -24 66 48'
          : stacked
            ? '-23 -25 46 35'
            : tilt
              ? '-23 -11 46 22'
              : '-23 -13 46 26'}
      >
        <defs>
          <pattern id="grid" width="1" height="1" patternUnits="userSpaceOnUse">
            <path
              d="M0 1V0H1"
              stroke="#7993a3"
              opacity=".14"
              stroke-width=".026"
              fill="none"
            />
          </pattern>
        </defs>
        {#if site}
          {#each streets as street, i}
            {@const line = street.map(pt => camera.project(pt, 'G')).join(' ')}
            <polyline points={line} stroke="#253b49" stroke-width="3.4" fill="none" />
            <polyline
              points={line}
              stroke="#708b97"
              stroke-width=".06"
              stroke-dasharray=".5 .35"
              fill="none"
            />
            <text
              transform={i
                ? 'translate(11 -6) rotate(35)'
                : 'translate(-20 -5) rotate(69)'}
              fill="#fff"
              font-size=".85"
              text-anchor="middle"
              letter-spacing=".08"
            >
              {i ? 'D’AGUILAR STREET' : 'WYNDHAM STREET'}
            </text>
          {/each}
          <path d="M-29 -16l1 -4l1 4l-1 -.8Z" fill="#a3dfd5" />
          <text x="-28" y="-21" font-size="1" fill="#fff" text-anchor="middle">N</text>
          <path d="M-29 19v1h5v-1" stroke="#fff" stroke-width=".12" fill="none" />
          <text x="-26.5" y="18" font-size="1" fill="#fff" text-anchor="middle">
            5 m
          </text>
        {/if}
        {#each floors as level}
          {@const shell =
            model.level_polygon.features.find(f => f.properties.level_id === level) ??
            model.level_polygon.features[0]}
          {@const path = camera.path(shell)}
          {#if stacked && level === 'G'}
            {#each [-1, 0, 1] as index}
              {@const lift = [
                registration.lift[0] + index * registration.liftPitch,
                registration.lift[1],
              ] as Point}
              <polyline
                points={[project(lift, 'G'), project(lift, '27')].join(' ')}
                stroke="#aac0cc"
                stroke-dasharray=".2 .2"
                stroke-width=".055"
              />
            {/each}
          {/if}
          <g data-floor={level}>
            {#if tilt}
              <path
                d={path}
                transform="translate(0 .44)"
                fill="#253744"
                stroke="#516a76"
                stroke-width=".09"
              />
            {/if}
            <path d={path} fill="#324854" stroke="#8399a3" stroke-width=".07" />
            <path d={path} fill="url(#grid)" />
            {#each model.unit_polygon.features.filter(
              f => f.properties.level_id === level,
            ) as unit}
              {@const id = value(unit.properties, 'unit_id')}
              {@const area = areas.find(a => a.id === id)}
              {#if area}
                <!-- biome-ignore lint/a11y/useSemanticElements: A selectable SVG polygon requires its own geometric hit area. -->
                <path
                  d={camera.path(unit)}
                  role="button"
                  tabindex="0"
                  aria-label={`Select ${area.name}`}
                  aria-pressed={id === selected.id}
                  fill-rule="evenodd"
                  fill={area.colour}
                  class="cursor-pointer hover:brightness-110"
                  stroke={id === selected.id ? '#fff' : '#17252e'}
                  stroke-width={id === selected.id ? 0.12 : 0.04}
                  onclick={() => change('area', id)}
                  onkeydown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      change('area', id)
                    }
                  }}
                />
              {:else}
                <path
                  d={camera.path(unit)}
                  fill={colour(id)}
                  stroke="#253742"
                  stroke-width=".055"
                />
              {/if}
            {/each}
            <g pointer-events="none">
              {#each relief(level, camera) as face}
                <polygon points={face.points} fill="#889ca3" opacity=".86" />
                <polyline
                  points={face.cap}
                  stroke="#f1f4ea"
                  stroke-width=".11"
                  stroke-linecap="round"
                />
              {/each}
              {#each model.opening_line.features.filter(
                f => f.properties.level_id === level,
              ) as door}
                <path
                  d={camera.path(door)}
                  stroke="#157269"
                  stroke-width=".12"
                  stroke-dasharray=".2 .1"
                  fill="none"
                />
              {/each}
              {#if level === 'G'}
                {#each gallerySwings as arc}
                  <polyline
                    points={arc.map(p => project(p, level)).join(' ')}
                    stroke="#59402c"
                    stroke-width=".06"
                    fill="none"
                  />
                {/each}
                {@const threshold = project([-15.75, 5.9], level)}
                <g transform={`translate(${threshold}) rotate(${site ? 54 : 0})`}>
                  <path
                    d="M-.48 .55L0 -.35L.48 .55Z"
                    fill="#ffda90"
                    stroke="#2c3d46"
                    stroke-width=".08"
                  />
                </g>
              {/if}
              {#if !site}
                {#each labels[level] as [label, xy]}
                  <text
                    transform={`translate(${project(xy, level)})`}
                    fill={label === 'PANTRY' ||
                    label === 'RECEPTION' ||
                    label === 'F&B LOBBY'
                      ? '#20303c'
                      : '#dfedf3'}
                    text-anchor="middle"
                    font-size=".49"
                    font-weight="650"
                    letter-spacing=".04"
                  >
                    {label}
                  </text>
                {/each}
              {/if}
              {#each directory.filter(p => p.levelId === level) as place}
                {@const anchor = camera.anchor(place.markerFeature ?? place.feature)}
                <g transform={`translate(${anchor})`} data-area={place.id}>
                  <circle r=".35" stroke="#fff" stroke-width=".11" fill="#16313f" />
                  {#if selected.id === place.id}
                    <circle r=".55" fill="none" stroke="#16313f" stroke-width=".065" />
                  {/if}
                  <text
                    y={site ? 1.32 : -0.82}
                    text-anchor="middle"
                    font-weight="700"
                    font-size=".78"
                    fill="#152530"
                  >
                    {place.name.en}
                  </text>
                </g>
              {/each}
              <text
                transform={`translate(${project([level === 'G' ? 15 : 7, level === 'G' ? 6.8 : 6.5], level)})`}
                font-size="1.1"
                text-anchor="middle"
                font-weight="700"
                fill="#dae8ec"
              >
                {level}/F
              </text>
            </g>
          </g>
        {/each}
      </svg>
      <footer
        class="flex items-center justify-between px-5 pb-5 text-xs text-[#adc0cb] md:px-10"
      >
        <span>▧ &nbsp; Unmapped space</span
        ><span>Estimated alignment · Not for navigation</span>
      </footer>
    </section>
    <aside
      style:background={'#162630'}
      class="flex flex-col gap-5 border-t border-white/10 bg-[#162630] p-6 md:w-80 md:border-t-0 md:border-l"
    >
      <div>
        <h2 class="text-xl font-semibold">Wyndham Social</h2>
        <p class="mt-1 text-sm text-[#adc0cb]">Central · Hong Kong</p>
      </div>
      <div class="grid gap-2">
        {#each areas as area}
          <button
            type="button"
            class="flex items-center gap-3 rounded-xl border border-white/10 p-4 text-left text-sm hover:bg-white/5 aria-pressed:border-white/60 aria-pressed:bg-white/10"
            aria-pressed={selected.id === area.id}
            onclick={() => change('area', area.id)}
          >
            <span
              style:background={area.colour}
              class="size-3 rounded-full"
            ></span>{area.name}<span class="ml-auto text-[#bdd0da]"
              >{area.floor}/F</span
            >
          </button>
        {/each}
      </div>
      <div class="border-t border-white/10 pt-5" aria-live="polite">
        <p class="text-xs tracking-widest text-[#96b2bd] uppercase">Selected area</p>
        <h3 class="my-2 text-lg font-semibold">{selected.name}</h3>
        <p class="text-sm text-[#b5cbd4]">
          {floor === 'G'
            ? selected.id === 'social-gallery'
              ? 'Beside the Wyndham Street entrance.'
              : 'Between the gallery and the F&B lobby.'
            : 'Above the office lifts on 27/F.'}
        </p>
        <p
          class="mt-4 font-mono text-xs text-[#b5cbd4]"
          data-location={selected.location}
        >
          {pin[1].toFixed(6)}° N · {pin[0].toFixed(6)}° E
        </p>
      </div>
      <p class="mt-auto text-xs leading-relaxed text-[#96b2bd]">
        Venue plans · pp. 3 & 9<br>Building outlines · Lands Department<br>Only G/F and
        27/F are modelled.
      </p>
    </aside>
  </div>
</main>
