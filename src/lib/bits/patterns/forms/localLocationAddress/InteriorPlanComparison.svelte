<script lang="ts">
// SVELTE
import { untrack } from 'svelte'
// DOMAIN
import { polygonLabels } from '#lib/indoor/labels.js'
import { facilityColourGroup } from '#lib/indoor/facilityColours.js'
import {
  MAX_PLAN_ZOOM,
  MIN_PLAN_ZOOM,
  planWheelZoom,
} from '#lib/indoor/cameraTransition.js'
// TYPES
import type { StationState } from '#lib/indoor/station.svelte.js'
import type { FloorplanExtraction } from '#lib/indoor/floorplans/extraction.js'

let {
  floor,
  station,
  blend,
  original,
  cleaned,
}: {
  floor: FloorplanExtraction['floors'][number]
  station: StationState
  blend: number
  original: string
  cleaned: string
} = $props()
const paperMaskId = $props.id()
let zoom = $state(1)
let panX = $state(0)
let panY = $state(0)
let drag: {
  id: number
  x: number
  y: number
  px: number
  py: number
  bearing: number
  tilt: number
  mode: 'pan' | 'spin' | 'orbit' | 'tilt'
} | null = null
const pointers = new Map<number, { x: number; y: number }>()
let pinch: {
  distance: number
  scale: number
  x: number
  y: number
  zoom: number
  px: number
  py: number
} | null = null
const pivot = $derived(
  polygonLabels(
    {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'Polygon',
        coordinates: [floor.boundary, ...(floor.holes ?? [])],
      },
    },
    ([x, y]) => [x, y],
  )[0]?.point ?? [floor.width / 2, floor.height / 2],
)
const camera = $derived.by(() => {
  const angle = (station.bearing * Math.PI) / 180
  const pitch = Math.cos((station.planTilt * Math.PI) / 180)
  const a = Math.cos(angle)
  const b = Math.sin(angle) * pitch
  const c = -Math.sin(angle)
  const d = Math.cos(angle) * pitch
  const [x, y] = pivot
  return { a, b, c, d, e: x - a * x - c * y, f: y - b * x - d * y }
})
const transform = $derived(
  `matrix(${camera.a} ${camera.b} ${camera.c} ${camera.d} ${camera.e} ${camera.f})`,
)
const viewWidth = $derived(floor.width / zoom)
const viewHeight = $derived(floor.height / zoom)
const viewBox = $derived(
  `${(floor.width - viewWidth) / 2 + panX} ${(floor.height - viewHeight) / 2 + panY} ${viewWidth} ${viewHeight}`,
)
$effect(() => {
  void station.fitRevision
  untrack(fit)
})

/** Fit the transformed sheet without changing its orientation. @returns Nothing. */
function fit(): void {
  const { a, b, c, d, e, f } = camera
  const { width, height } = floor
  const spanX = Math.abs(a) * width + Math.abs(c) * height
  const spanY = Math.abs(b) * width + Math.abs(d) * height
  zoom = Math.min(width / spanX, height / spanY)
  panX = (a * width) / 2 + (c * height) / 2 + e - width / 2
  panY = (b * width) / 2 + (d * height) / 2 + f - height / 2
}

/** Clamp camera tilt to the range used by Indoor Map. @param tilt Requested tilt. @returns Nothing. */
function updateTilt(tilt: number): void {
  station.planTilt = Math.max(0, Math.min(75, tilt))
}

/** Keep Compare Plans zoom within the shared camera limits. @param next Requested zoom. @returns Nothing. */
function changeZoom(next: number): void {
  zoom = Math.max(MIN_PLAN_ZOOM, Math.min(MAX_PLAN_ZOOM, next))
}

/** Handle zoom, rotation and pitch wheel gestures. @param event Wheel input. @returns Nothing. */
function wheel(event: WheelEvent): void {
  event.preventDefault()
  if (event.altKey && event.ctrlKey) updateTilt(station.planTilt - event.deltaY * 0.08)
  else if (event.altKey) station.bearing += event.deltaY * 0.12
  else changeZoom(planWheelZoom(zoom, event.deltaY))
}

/** Start a pointer gesture while preserving clicks on plan links. @param event Pointer input. @returns Nothing. */
function start(event: PointerEvent & { currentTarget: SVGSVGElement }): void {
  if (event.button > 2 || pointers.size === 2) return
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()]
    pinch = {
      distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      scale: Math.max(
        viewWidth / event.currentTarget.clientWidth,
        viewHeight / event.currentTarget.clientHeight,
      ),
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      zoom,
      px: panX,
      py: panY,
    }
    drag = null
    for (const id of pointers.keys()) event.currentTarget.setPointerCapture(id)
    return
  }
  const mode =
    event.pointerType === 'touch' || event.button === 1
      ? 'pan'
      : event.altKey
        ? 'tilt'
        : event.ctrlKey || event.button === 2
          ? 'orbit'
          : event.shiftKey
            ? 'spin'
            : 'pan'
  drag = {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    px: panX,
    py: panY,
    bearing: station.bearing,
    tilt: station.planTilt,
    mode,
  }
}

/** Capture after movement and transform all layers together. @param event Pointer input. @returns Nothing. */
function move(event: PointerEvent & { currentTarget: SVGSVGElement }): void {
  if (!pointers.has(event.pointerId)) return
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  const svg = event.currentTarget
  const scale = Math.max(viewWidth / svg.clientWidth, viewHeight / svg.clientHeight)
  if (pinch && pointers.size === 2) {
    const [a, b] = [...pointers.values()]
    changeZoom((pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.distance)
    panX = pinch.px - ((a.x + b.x) / 2 - pinch.x) * pinch.scale
    panY = pinch.py - ((a.y + b.y) / 2 - pinch.y) * pinch.scale
    return
  }
  if (!drag || drag.id !== event.pointerId) return
  const dx = event.clientX - drag.x
  const dy = event.clientY - drag.y
  if (!svg.hasPointerCapture(event.pointerId)) {
    if (Math.hypot(dx, dy) <= 4) return
    svg.setPointerCapture(event.pointerId)
  }
  if (drag.mode === 'pan') {
    panX = drag.px - dx * scale
    panY = drag.py - dy * scale
  } else {
    if (drag.mode !== 'tilt') station.bearing = drag.bearing + dx * 0.4
    if (drag.mode !== 'spin') updateTilt(drag.tilt - dy * 0.3)
  }
}

/** End the active gesture when its pointer is released or cancelled. @param event Pointer input. @returns Nothing. */
function release(event: PointerEvent): void {
  pointers.delete(event.pointerId)
  if (drag?.id === event.pointerId) drag = null
  if (pointers.size < 2) pinch = null
}

const units = $derived(
  floor.units.map((unit, index) => {
    const rings = [unit.polygon, ...(unit.holes ?? [])]
    const anchor = polygonLabels(
      {
        type: 'Feature',
        properties: {},
        geometry: { type: 'Polygon', coordinates: rings },
      },
      p => [p[0], p[1]],
    )[0]
    return {
      ...unit,
      number: index + 1,
      href: unit.locationId
        ? '/admin/locations/' + encodeURIComponent(unit.locationId)
        : undefined,
      path: rings
        .map(ring => 'M' + ring.map(p => p.join(',')).join('L') + 'Z')
        .join(' '),
      color: facilityColourGroup(
        unit.category === 'lavatory' || unit.category === 'toilet'
          ? 'restroom.unisex'
          : unit.category,
      ).color,
      anchor,
    }
  }),
)
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex a11y_no_noninteractive_element_interactions (The viewport provides keyboard camera controls.) -->
<div
  role="application"
  aria-label="Floor plan comparison viewport"
  /* biome-ignore lint/a11y/noNoninteractiveTabindex: this map application owns keyboard camera controls. */
  tabindex="0"
  class="bg-canvas focus-visible:ring-primary relative min-h-0 flex-1 overflow-hidden outline-none focus-visible:ring-1"
  onkeydown={event => {
    if (event.key === '+' || event.key === '=') changeZoom(zoom * 1.3)
    if (event.key === '-') changeZoom(zoom / 1.3)
    if (event.key === '0') fit()
    if (event.key.startsWith('Arrow')) event.preventDefault()
    if (event.key === 'ArrowLeft') station.bearing -= 10
    if (event.key === 'ArrowRight') station.bearing += 10
    if (event.key === 'ArrowUp') updateTilt(station.planTilt + 5)
    if (event.key === 'ArrowDown') updateTilt(station.planTilt - 5)
  }}
>
  <div class="absolute inset-4">
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions (Pointer gestures belong to the diagram.) -->
    <svg
      role="img"
      aria-label={floor.label + ' floor plan comparison'}
      {viewBox}
      class="block size-full touch-none select-none"
      onwheel={wheel}
      oncontextmenu={event => event.preventDefault()}
      ondragstart={event => event.preventDefault()}
      onpointerdown={start}
      onpointermove={move}
      onpointerup={release}
      onpointercancel={release}
      onlostpointercapture={event => {
        if (event.target === event.currentTarget) release(event)
      }}
      onpointerleave={event => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) release(event)
      }}
    >
      <defs>
        <!-- The cleaned scan's paper luminance selects the canvas colour between ink strokes. -->
        <mask
          id={paperMaskId}
          maskUnits="userSpaceOnUse"
          x="0"
          y="0"
          width={floor.width}
          height={floor.height}
        >
          <rect width={floor.width} height={floor.height} fill="white" />
          <image href={cleaned} width={floor.width} height={floor.height} />
        </mask>
      </defs>
      <g data-plan-camera {transform}>
        <image href={original} width={floor.width} height={floor.height} />
        <g data-layer="cleaned" opacity={Math.min(1, blend)}>
          <rect width={floor.width} height={floor.height} class="fill-foreground" />
          <rect
            width={floor.width}
            height={floor.height}
            class="fill-canvas"
            mask={`url(#${paperMaskId})`}
          />
        </g>
        <g
          data-layer="polygons"
          opacity={Math.max(0, blend - 1)}
          pointer-events={blend > 1 ? 'auto' : 'none'}
        >
          {#each units as part (part.id)}
            <a href={part.href} tabindex="-1" aria-label={part.label}>
              <title>{part.label} · {part.evidence}</title>
              <path
                d={part.path}
                fill={part.color}
                fill-rule="evenodd"
                fill-opacity="0.23"
                stroke={`color-mix(in srgb, ${part.color} 65%, var(--color-foreground))`}
                stroke-width="1.5"
                vector-effect="non-scaling-stroke"
              />
              {#if part.anchor}
                {@const radius = Math.min(
                  floor.width * 0.013,
                  part.anchor.clearance * 0.85,
                )}
                <circle
                  cx={part.anchor.point[0]}
                  cy={part.anchor.point[1]}
                  r={radius}
                  fill={part.color}
                />
                <text
                  x={part.anchor.point[0]}
                  y={part.anchor.point[1]}
                  text-anchor="middle"
                  dominant-baseline="central"
                  fill="white"
                  font-size={radius * 1.35}
                >
                  {part.number}
                </text>
              {/if}
            </a>
          {/each}
        </g>
      </g>
    </svg>
  </div>
</div>
