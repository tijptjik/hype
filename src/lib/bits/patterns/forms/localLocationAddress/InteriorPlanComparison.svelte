<script lang="ts">
// DOMAIN
import { polygonLabels } from '#lib/indoor/labels.js'
import { facilityColourGroup } from '#lib/indoor/facilityColours.js'
import {
  MAX_PLAN_ZOOM,
  MIN_PLAN_ZOOM,
  planWheelZoom,
} from '#lib/indoor/cameraTransition.js'
// TYPES
import type { FloorplanExtraction } from '#lib/indoor/floorplans/extraction.js'

let {
  floor,
  blend,
  original,
  cleaned,
}: {
  floor: FloorplanExtraction['floors'][number]
  blend: number
  original: string
  cleaned: string
} = $props()
const paperMaskId = $props.id()
let zoom = $state(1)
let panX = $state(0)
let panY = $state(0)
let drag: { id: number; x: number; y: number; px: number; py: number } | null = null
const viewWidth = $derived(floor.width / zoom)
const viewHeight = $derived(floor.height / zoom)
const viewBox = $derived(
  `${(floor.width - viewWidth) / 2 + panX} ${(floor.height - viewHeight) / 2 + panY} ${viewWidth} ${viewHeight}`,
)

/** Zoom around the centre of the plan.
 * @param event Vertical wheel gesture.
 * @returns Nothing.
 */
function wheel(event: WheelEvent): void {
  event.preventDefault()
  zoom = Math.max(
    MIN_PLAN_ZOOM,
    Math.min(MAX_PLAN_ZOOM, planWheelZoom(zoom, event.deltaY)),
  )
}

/** Capture after movement so polygon links still open on click.
 * @param event Active pointer movement.
 * @returns Nothing.
 */
function move(event: PointerEvent & { currentTarget: SVGSVGElement }): void {
  if (!drag || drag.id !== event.pointerId) return
  const dx = event.clientX - drag.x
  const dy = event.clientY - drag.y
  const svg = event.currentTarget
  if (!svg.hasPointerCapture(event.pointerId)) {
    if (Math.hypot(dx, dy) <= 4) return
    svg.setPointerCapture(event.pointerId)
  }
  const scale = Math.max(viewWidth / svg.clientWidth, viewHeight / svg.clientHeight)
  panX = drag.px - dx * scale
  panY = drag.py - dy * scale
}

/** End the active pan.
 * @param event Pointer release or cancellation.
 * @returns Nothing.
 */
function release(event: PointerEvent): void {
  if (drag?.id === event.pointerId) drag = null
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

<!-- svelte-ignore a11y_no_noninteractive_tabindex a11y_no_noninteractive_element_interactions (The viewport provides keyboard zoom.) -->
<div
  role="application"
  aria-label="Floor plan comparison viewport"
  /* biome-ignore lint/a11y/noNoninteractiveTabindex: this map application owns keyboard camera controls. */
  tabindex="0"
  class="bg-canvas focus-visible:ring-primary relative min-h-0 flex-1 overflow-hidden outline-none focus-visible:ring-1"
  onkeydown={event => {
    if (event.key === '+' || event.key === '=')
      zoom = Math.min(MAX_PLAN_ZOOM, zoom * 1.3)
    if (event.key === '-') zoom = Math.max(MIN_PLAN_ZOOM, zoom / 1.3)
    if (event.key === '0') {
      zoom = 1
      panX = 0
      panY = 0
    }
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
      onpointerdown={event => {
        if (!event.isPrimary || (event.button !== 0 && event.button !== 1)) return
        drag = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          px: panX,
          py: panY,
        }
      }}
      onpointermove={move}
      onpointerup={release}
      onpointercancel={release}
      onlostpointercapture={release}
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
    </svg>
  </div>
</div>
