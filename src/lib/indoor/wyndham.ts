// DOMAIN
import { collection, places, type IndoorData, type IndoorFeature } from './model'
import type { stationProjection, Point } from './scene'

// TOC • registration • traced geometry • indoor layers • relief
export type Floor = 'G' | '27'
export const venueId = 'fH_D5BSkcrYj'
export const registration = {
  origin: [114.15512617, 22.280439] as Point,
  bearing: -54,
  east: 0,
  north: 0,
  scale: 1,
  // Registration is shared. A change to the lift datum moves both floors.
  lift: [1.12, 2.94] as Point,
  liftPitch: 2.72,
}
export const floorHeight = { G: 0, '27': 94.5 }
type Fit = typeof registration
/** Transform local metres (right, down on the plan) to WGS84.
 * @param xy Plan coordinates.
 * @param fit Survey adjustment around the venue.
 * @returns Longitude and latitude.
 */
export function toWorld([x, y]: Point, fit: Fit = registration): Point {
  const angle = (fit.bearing * Math.PI) / 180
  const c = Math.cos(angle),
    s = Math.sin(angle)
  return [
    fit.origin[0] +
      (fit.east + fit.scale * (x * c + y * s)) /
        (111320 * Math.cos((fit.origin[1] * Math.PI) / 180)),
    fit.origin[1] + (fit.north + fit.scale * (x * s - y * c)) / 111320,
  ]
}
// Lands Department outlines, kept independent of adjustments to the brochure.
export const footprints: Record<Floor, Point[]> = {
  '27': [
    [114.155103485, 22.280570577],
    [114.155000372, 22.280499338],
    [114.155010396, 22.280478118],
    [114.155029299, 22.280438799],
    [114.155044613, 22.280408473],
    [114.155045188, 22.280407402],
    [114.155148952, 22.280276954],
    [114.155269005, 22.280360166],
    [114.155196715, 22.280451064],
    [114.155111784, 22.280560214],
    [114.155103485, 22.280570577],
  ],
  G: [
    [114.15510349, 22.280570579],
    [114.155079683, 22.280601633],
    [114.155065562, 22.280620044],
    [114.155059178, 22.280615691],
    [114.154973138, 22.280556989],
    [114.155000374, 22.280499341],
    [114.1550293, 22.280438794],
    [114.155045189, 22.280407406],
    [114.155059554, 22.280380641],
    [114.155077646, 22.280348937],
    [114.155097921, 22.280315617],
    [114.155115206, 22.280288988],
    [114.155146555, 22.28024262],
    [114.155271996, 22.280327308],
    [114.155270666, 22.280329014],
    [114.155285831, 22.280339013],
    [114.155275883, 22.280351519],
    [114.155269002, 22.28036017],
    [114.15510349, 22.280570579],
  ],
}

/** Convert diagram coordinates relative to the centre office lift.
 * @param floor Brochure sheet.
 * @param x Horizontal coordinate in the 720px reference.
 * @param y Vertical coordinate in the 720px reference.
 * @returns Local metres.
 */
export function trace(floor: Floor, x: number, y: number): Point {
  const ground = floor === 'G'
  return [
    registration.lift[0] + ((x - (ground ? 482 : 378)) * registration.liftPitch) / 61.5,
    registration.lift[1] + (y - (ground ? 325 : 327)) * 0.044,
  ]
}
const ground = (points: Point[]): Point[] => points.map(([x, y]) => trace('G', x, y))
const upper = (points: Point[]): Point[] => points.map(([x, y]) => trace('27', x, y))
const rect = (x: number, y: number, w: number, h: number): Point[] => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
]
// Preserve the tapered return and pull the recessed Gallery doorway to the street edge.
const gallery: Point[] = [
  ...ground([
    [60, 279],
    [45, 261],
    [35, 242],
    [31, 219],
    [32, 193],
    [39, 169],
    [52, 149],
    [69, 134],
    [91, 124],
    [119, 120],
    [119, 139],
    [163, 139],
    [163, 109],
    [271, 109],
    [271, 139],
    [273, 139],
    [273, 275],
    [272, 275],
    [272, 410],
    [282, 410],
  ]),
  [-7.72, 7.56],
  [-13.99, 6.18],
  ...ground([
    [140, 352],
    [157, 352],
    [157, 311],
    [141, 311],
    [141, 279],
  ]),
]
const hall = ground([
  [273, 139],
  [338, 139],
  [338, 163],
  [418, 163],
  [418, 139],
  [548, 139],
  [548, 217],
  [545, 232],
  [537, 248],
  [524, 261],
  [508, 270],
  [488, 275],
  [273, 275],
])
const reception = ground([
  [313, 108],
  [439, 108],
  [439, 139],
  [418, 139],
  [418, 163],
  [338, 163],
  [338, 139],
  [313, 139],
])
const lobby = ground([
  [548, 139],
  [628, 139],
  [640, 141],
  [650, 148],
  [657, 158],
  [660, 169],
  [627, 169],
  [627, 282],
  [623, 299],
  [615, 307],
  [603, 312],
  [588, 312],
  [588, 315],
  [370, 315],
  [370, 350],
  [312, 350],
  [312, 311],
  [272, 311],
  [272, 275],
  [488, 275],
  [508, 270],
  [524, 261],
  [537, 248],
  [545, 232],
  [548, 217],
])
const studio = upper([
  [58, 113],
  [670, 113],
  [670, 440],
  [611, 440],
  [611, 317],
  [173, 317],
  [173, 421],
  [104, 401],
  [104, 335],
  [58, 335],
])
const pantry = upper(rect(352, 216, 129, 78))
const core = upper(rect(156, 216, 196, 78))
const doors: Record<Floor, Point[][]> = {
  G: [
    ground([
      [80, 279],
      [121, 279],
    ]),
    ground([
      [628, 139],
      [660, 169],
    ]),
    ground([
      [273, 178],
      [273, 251],
    ]),
  ],
  '27': [
    upper([
      [176, 216],
      [222, 216],
    ]),
    upper([
      [409, 216],
      [457, 216],
    ]),
  ],
}
// Hinges and leaves on page 3. The Hall divider and upstairs gaps have no confirmed swing.
export const gallerySwings = [80, 121].map((hinge, index) => {
  const sign = index ? -1 : 1
  return ground([
    [hinge, 279],
    ...Array.from({ length: 13 }, (_, step): Point => {
      const angle = (step * Math.PI) / 24
      return [hinge + sign * 20.5 * Math.sin(angle), 279 - 20.5 * Math.cos(angle)]
    }),
  ])
})
const entry: Point[] = [
  ...ground([
    [80, 279],
    [121, 279],
  ]),
  [-14.85, 6.1],
  [-16.65, 5.72],
]
// Street centre lines from the local Hong Kong basemap, tile 15/26774/14302.
export const streets: Point[][] = [
  [
    [114.15483445, 22.28074491],
    [114.15496588, 22.2804024],
    [114.15500611, 22.2803205],
    [114.15507853, 22.28021129],
    [114.15514022, 22.28015917],
    [114.15517509, 22.28013932],
    [114.1552636, 22.28010953],
    [114.15532798, 22.28009712],
  ],
  [
    [114.15547282, 22.28016166],
    [114.15546209, 22.28020385],
    [114.15544599, 22.28023115],
    [114.15536284, 22.28033787],
    [114.1553092, 22.28038751],
    [114.15507853, 22.28069279],
    [114.1550678, 22.28071761],
    [114.15507048, 22.28076725],
    [114.15510267, 22.28080696],
  ],
]
export const areas = [
  {
    id: 'social-gallery',
    name: 'Social Gallery',
    location: 'YSM4aASqPdc4',
    floor: 'G',
    point: trace('G', 177, 208),
    outline: gallery,
    colour: '#e8ab6f',
  },
  {
    id: 'social-hall',
    name: 'Social Hall',
    location: 'mdzxC4X2iyEJ',
    floor: 'G',
    point: trace('G', 401, 214),
    outline: hall,
    colour: '#83c5bf',
  },
  {
    id: 'social-studio',
    name: 'Social Studio',
    location: 'dqc3kXTI1Fxg',
    floor: '27',
    point: trace('27', 356, 166),
    outline: studio,
    colour: '#a7b7ec',
  },
] as const
/** Build Hype's six indoor collections from the two traced plans.
 * @param fit Optional registration correction.
 * @returns A local preview snapshot with canonical Area markers.
 */
export function wyndhamData(fit: Fit = registration): IndoorData {
  const world = (p: Point) => toWorld(p, fit)
  const polygon = (
    points: Point[],
    properties: IndoorFeature['properties'],
  ): IndoorFeature => ({
    type: 'Feature',
    properties,
    geometry: { type: 'Polygon', coordinates: [[...points, points[0]].map(world)] },
  })
  const units: IndoorFeature[] = [],
    openings: IndoorFeature[] = [],
    markers: IndoorFeature[] = []
  const levels: IndoorFeature[] = []
  for (const floor of ['G', '27'] as const) {
    const common = { level_id: floor }
    levels.push({
      type: 'Feature',
      properties: {
        ...common,
        level_ordinal: floor === 'G' ? 0 : 27,
        level_name_en: `${floor}/F`,
        elevation: floorHeight[floor],
      },
      geometry: { type: 'Polygon', coordinates: [footprints[floor]] },
    })
    for (const area of areas.filter(a => a.floor === floor)) {
      const properties = {
        ...common,
        unit_id: area.id,
        canonical_location_id: area.location,
        unit_name_en: area.name,
        unit_category: 'room',
        colour: area.colour,
      }
      const unit = polygon(area.outline, properties)
      if (floor === '27' && unit.geometry.type === 'Polygon')
        unit.geometry.coordinates.push(
          [core[0], pantry[1], pantry[2], core[3], core[0]].reverse().map(world),
        )
      units.push(unit)
      markers.push({
        type: 'Feature',
        properties: {
          ...common,
          unit_id: area.id,
          amenity_id: `${area.id}-pin`,
          marker_role: 'unit_symbol',
          canonical_location_id: area.location,
        },
        geometry: { type: 'Point', coordinates: world(area.point) },
      })
    }
    for (const [name, shape] of floor === 'G'
      ? ([
          ['Reception', reception],
          ['Lobby', lobby],
          ['Entrance', entry],
        ] as const)
      : ([
          ['Pantry', pantry],
          ['Core', core],
        ] as const)) {
      units.push(
        polygon(shape, {
          ...common,
          unit_id: `${floor}-${name.toLowerCase()}`,
          unit_name_en:
            name === 'Entrance'
              ? 'Wyndham Street entry'
              : name === 'Lobby'
                ? 'Lift lobby'
                : name,
          unit_category: 'walkway',
        }),
      )
    }
    for (let i = -1; i <= 1; i++) {
      const [x, y] = registration.lift
      const left = x + i * registration.liftPitch - 0.74
      units.push(
        polygon(rect(left, y - 0.42, 1.48, 0.84), {
          ...common,
          unit_id: `${floor}-lift-${i + 2}`,
          unit_name_en: `Lift ${i + 2}`,
          unit_category: 'elevator',
        }),
      )
    }
    doors[floor].forEach(
      (line, i) =>
        void openings.push({
          type: 'Feature',
          properties: {
            ...common,
            opening_id: `${floor}-door-${i}`,
            opening_category:
              floor === 'G' && i < 2 ? 'pedestrian.principal' : 'pedestrian',
          },
          geometry: { type: 'LineString', coordinates: line.map(world) },
        }),
    )
  }
  return {
    source: '33 Wyndham Street · venue brochure pp. 3, 9 · estimated',
    retrievedAt: '2026-12-31',
    venue_polygon: collection([levels[0]]),
    level_polygon: collection(levels),
    unit_polygon: collection(units),
    opening_line: collection(openings),
    amenity_point: collection(markers),
    occupant_point: collection([]),
  }
}

// Open edges stay open. Project only the walls and partitions visible in the brochure.
const walls: Record<Floor, Point[][]> = {
  G: [
    gallery.slice(0, 16),
    gallery.slice(18),
    ground([
      [60, 279],
      [80, 279],
    ]),
    ground([
      [121, 279],
      [141, 279],
    ]),
    ground([
      [271, 139],
      [313, 139],
      [313, 108],
      [439, 108],
      [439, 139],
      [480, 139],
      [480, 108],
      [595, 108],
      [595, 139],
      [628, 139],
    ]),
    lobby.slice(5, 13),
    lobby.slice(13, 18),
    ground([
      [548, 200],
      [548, 217],
      [545, 232],
      [537, 248],
      [524, 261],
      [508, 270],
      [488, 275],
      [477, 275],
    ]),
    ground([
      [370, 275],
      [429, 275],
    ]),
  ],
  '27': [
    [...studio, studio[0]],
    upper([
      [176, 216],
      [156, 216],
      [156, 294],
      [481, 294],
      [481, 216],
      [457, 216],
    ]),
    upper([
      [270, 216],
      [409, 216],
    ]),
    upper([
      [222, 216],
      [222, 294],
    ]),
    upper([
      [352, 216],
      [352, 294],
    ]),
    upper([
      [481, 263],
      [582, 263],
    ]),
    upper([
      [507, 263],
      [507, 294],
    ]),
    upper([
      [536, 263],
      [536, 294],
    ]),
    ...[190, 348, 506].map(x =>
      upper([
        [x, 113],
        [x, 125],
        [x + 22, 125],
        [x + 22, 113],
      ]),
    ),
  ],
}
/** Project cutaway walls from the same registered coordinates as the floor.
 * @param floor Visible floor.
 * @param projection Current indoor camera.
 * @param fit Shared plan registration.
 * @returns Depth-sorted wall quads and cap edges in projected metres.
 */
export function relief(
  floor: Floor,
  projection: ReturnType<typeof stationProjection>,
  fit: Fit = registration,
) {
  return walls[floor]
    .flatMap(line =>
      line.slice(1).map((b, i) => {
        const a = toWorld(line[i], fit),
          end = toWorld(b, fit)
        const bottom = projection.project(a, floor),
          right = projection.project(end, floor)
        const top = projection.project(a, floor, 1.25),
          last = projection.project(end, floor, 1.25)
        return {
          points: [bottom, right, last, top].join(' '),
          cap: [top, last].join(' '),
          depth: bottom[1] + right[1],
        }
      }),
    )
    .sort((a, b) => a.depth - b.depth)
}
export const data = wyndhamData()
export const directory = places(data).filter(p => p.markerFeature)

/** Register the page's top left, top right and bottom left in geographic space.
 * @param floor Brochure level.
 * @returns Affine frame for a unit image.
 */
export function planFrame(floor: Floor): [Point, Point, Point] {
  return [
    toWorld(trace(floor, 0, 0)),
    toWorld(trace(floor, 720, 0)),
    toWorld(trace(floor, 0, 510)),
  ]
}
