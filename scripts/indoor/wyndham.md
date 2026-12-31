# 33 Wyndham Street · indoor map

Open [Wyndham Social](https://hype.hk/indoor/33-wyndham-street) on Hype. Choose All
under Levels for both floors or open Controls for Plan, 3D and Site. Selecting a
coloured room updates the shareable query, for example
[27/F Studio](https://hype.hk/indoor/33-wyndham-street?area=social-studio&view=3d). The
route mounts the shared public app, StationSurface, StationIndexes, StationPanel,
StationIdentity and StationScene used by MTR and building maps. Surroundings restores
the previous live map camera on in-app entry from the general map. A direct visit
returns to Wyndham at zoom 18. No external return URL is accepted. Settings controls the
same theme and typography as other maps. Source sheet lettering stays rasterized and
cannot follow the interface font. Smaller screens show abbreviated room names until
zoomed in. Drag to pan a single floor, right-drag to orbit and scroll to zoom. On
touchscreens pinch and twist. In All, drag to orbit or Shift-drag to pan. The Brochure
overlay switch and opacity slider operate on the sheet for each visible level. Three
geographic corners register each image to the moving floor. Only the two approved sheets
in `static/indoor/33-wyndham-street` ship with the viewer. The viewer does not write to
Locations or assign event Features to Areas.

## General map discovery

Activate an authorized European Literature Night edition and enable building interiors
on ELN. When the viewport includes 33 Wyndham Street,
[the outdoor map](https://hype.hk/?mapTracking=true&lng=114.15513&lat=22.28044&zoom=18&pitch=0&bearing=0)
shows the dashed building outline and its geographic name at close zoom. Select the
outline or name to open the viewer. Book markers keep their normal action even when
covering the entrance. Removing the last selected ELN layer removes the outline and
label. No organisation publication or Location permission changes are necessary. This
map is independent of the published catalogue. Schematic plans without a geographic
footprint cannot supply a map outline.

## Registration

The venue brochure pages 3 and 9 give the room outlines and door evidence. The reference
sheets are 720 pixels wide. Fit the drawing in `src/lib/indoor/wyndham.ts` around the
office lift bank. The centre lift is at (482, 325) on G/F and (378, 327) on 27/F. Treat
the three shafts as common, 2.72 m apart. Their horizontal residual is zero by
construction. Scale is approximately 44 mm per source pixel. Adjust the common origin,
east and north shifts in metres, scale or bearing in `registration`. The rightward axis
runs southeast, 54 degrees clockwise from east. The local projection uses the same metre
conversion as Hype's indoor camera. The source control points are estimates.

The
[Lands Department footprint service](https://portal.csdi.gov.hk/server/rest/services/common/landsd_rcd_1637211194312_35158/FeatureServer/0)
returns two overlapping outlines at the venue point (114.15512617, 22.280439). Both
retain the name LKF Tower. Use podium 3402615728P20060312 for G/F and tower
3402715727T20050430 for 27/F. The source lists 6 podium and 23 tower storeys. The 27/F
label comes from the venue. Neither storey count establishes its elevation. Only those
two plates are drawn. The nominal 94.5 m offset assumes 27 × 3.5 m, with no correction
for skipped floor numbers. The exploded view compresses this to 25 projection units by
default. Wall relief is a 1.25 m cutaway. Untraced space remains blank.

The street lines are from the Hype Hong Kong local basemap tile 15/26774/14302 (©
OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright)). The
Gallery double doors open to the Wyndham side. The approach from those doors to the
podium edge is inferred. Its outer midpoint is 0.03 m inside the model outline, 6.79 m
from the Wyndham centre line and 18.36 m from D’Aguilar. The opposite lobby opening is
7.43 m from D’Aguilar and 22.66 m from Wyndham. These are checks on orientation, not
measured walking distances. The diagram does not establish a street door directly from
the F&B lobby. The Hall divider and clear openings are schematic. No emergency or
accessible routing is inferred.

## Area anchors

| Area           | Floor | Longitude  | Latitude  | Existing Area ID |
| -------------- | ----- | ---------- | --------- | ---------------- |
| Social Gallery | G/F   | 114.155073 | 22.280541 | YSM4aASqPdc4     |
| Social Hall    | G/F   | 114.155127 | 22.280467 | mdzxC4X2iyEJ     |
| Social Studio  | 27/F  | 114.155160 | 22.280460 | dqc3kXTI1Fxg     |

All three belong to the operational venue `fH_D5BSkcrYj`. The independent building
record is outside this preview. The coloured faces measure roughly 105, 67 and 222 m²
respectively. The brochure advertises about 98, 95 and 325 m². The drawings are
schematic and these fits exclude adjoining circulation, core or service spaces. Treat
room boundaries, point locations and elevations as provisional until a dimensioned
drawing or surveyed control points are available.

Run the geometry assertions in `src/tests/wyndham-indoor.test.ts` and Chrome interaction
in `tests/e2e/indoor/wyndham.local.spec.mjs` after registration changes.

## Routing review

Run `bun scripts/indoor/export-wyndham-review.ts` to print the offline review graph. Its
28 nodes have WGS84 coordinates, relative elevations and stable floor and unit
identities. The 29 links include the double door, inferred Gallery return to the lift
lobby, individual lift thresholds, three vertical shaft links, the route east around the
pantry to Social Studio, the Hall divider and a branch towards the F&B lobby. The latter
ends inside the building. Neither street has a verified outdoor portal. Reception and
the unclassified core remain selectable without a declared routing edge.

Every edge is disabled. Access and wheelchair status are unknown. The graph
intentionally fails the public station schema until access and timing assumptions have
been reviewed. The tests exercise the native floor router and a disposable station graph
under simulated unpaid access, using the SaanSeoi walking and lift time estimates. They
do not establish public rights of way, lift service, step-free access or emergency
egress.

Before any regional build, verify doors, restrictions, hours, landing sides, lift
service, floor heights and the exact Wyndham pavement connection. Preserve separate node
IDs at each elevation. Review provenance and unknown accessibility explicitly before
using the Lands Department adapter, which otherwise assumes government sourcing and
binary wheelchair status. Follow
[the native routing boundary](../../docs/maps/indoor-valhalla.md).

## ELN release verification

Check that ELN uses the Book Readings card and has building interiors enabled. Verify
the public map with an ELN edition selected, then open the geographic building label,
switch to 27/F and return via Surroundings. Check both brochure images with the overlay
enabled. Confirm all three Wyndham Social Areas retain their identities when linked to
the mapped parts. Historical reading times come from the programme archive where event
rows are absent. Showing the times requires no change to historical venue placements.
