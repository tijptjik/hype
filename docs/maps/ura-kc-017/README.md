# URA/KC-017 interior maps

On 25 November 2026, Hype published ten historical building interiors covering 96 levels
and 1,955 areas. The production catalogue serves the map data for mobile integration.
The accompanying viewer changes are pending a frontend deployment.
[Production catalogue](https://hype.hk/api/premises-maps) ·
[Release manifest](publication.json)

| Building               | Levels | Areas | Links                                                                                                                                                                                                                                                                                                           |
| ---------------------- | -----: | ----: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 17 Kai Tak Road        |      8 |    50 | [Viewer](https://hype.hk/buildings/building-building-4e231fde35f89c933f80a1b2d633816983af72027b0b512a6cf419ad8c998-2de61e50) · [API](https://hype.hk/api/premises-maps/building-building-4e231fde35f89c933f80a1b2d633816983af72027b0b512a6cf419ad8c998-2de61e50) · [Extraction](extractions/ktr-17.json)        |
| Wing Shing House       |     11 |   200 | [Viewer](https://hype.hk/buildings/building-building-33416288e9a3ec8d6459b9d3c85f64e80cb847a37c4f9fb75fe25264a5954-6f62bbf0) · [API](https://hype.hk/api/premises-maps/building-building-33416288e9a3ec8d6459b9d3c85f64e80cb847a37c4f9fb75fe25264a5954-6f62bbf0) · [Extraction](extractions/ktr-19-21.json)     |
| 25–31A Kai Tak Road    |     10 |   322 | [Viewer](https://hype.hk/buildings/building-ea6qom6lemvr-9d5dd3d8) · [API](https://hype.hk/api/premises-maps/building-ea6qom6lemvr-9d5dd3d8) · [Extraction](extractions/ktr-23-29.json)                                                                                                                         |
| 31-41 Kai Tak Road     |     13 |   524 | [Viewer](https://hype.hk/buildings/building-0wzvoltsnvg8-fe6294fc) · [API](https://hype.hk/api/premises-maps/building-0wzvoltsnvg8-fe6294fc) · [Extraction](extractions/ktr-31-41.json)                                                                                                                         |
| Nga Tsin Wai Building  |     10 |   343 | [Viewer](https://hype.hk/buildings/building-building-5ae946e9fd041cbe0d7bccb43b668180039afa8fbd8f0e62f03d2832fc611-bf64f2d0) · [API](https://hype.hk/api/premises-maps/building-building-5ae946e9fd041cbe0d7bccb43b668180039afa8fbd8f0e62f03d2832fc611-bf64f2d0) · [Extraction](extractions/ntwr-32-38.json)    |
| Luen Fat Building      |      9 |   133 | [Viewer](https://hype.hk/buildings/building-building-47caf70cb2f33863436d5d5c0082c1988457fa63385bc17d29a561b797da3-f29ec656) · [API](https://hype.hk/api/premises-maps/building-building-47caf70cb2f33863436d5d5c0082c1988457fa63385bc17d29a561b797da3-f29ec656) · [Extraction](extractions/tklr-26-28.json)    |
| 30 Tak Ku Ling Road    |      9 |    53 | [Viewer](https://hype.hk/buildings/building-building-aae68b97ccfcac0a2ecf3c0cbbbcaa58f6ef5169659b13adb2987811d2108-646eaba1) · [API](https://hype.hk/api/premises-maps/building-building-aae68b97ccfcac0a2ecf3c0cbbbcaa58f6ef5169659b13adb2987811d2108-646eaba1) · [Extraction](extractions/tklr-30.json)       |
| Tat Tak Building       |      9 |   102 | [Viewer](https://hype.hk/buildings/building-building-64b6bf79777a8eca00646a058d7286120ce2714e1e21805306468a59f97a1-2d051a82) · [API](https://hype.hk/api/premises-maps/building-building-64b6bf79777a8eca00646a058d7286120ce2714e1e21805306468a59f97a1-2d051a82) · [Extraction](extractions/tklr-32-34a.json)   |
| 36–38 Tak Ku Ling Road |      9 |   135 | [Viewer](https://hype.hk/buildings/building-t6qibrppuk0w-420336b8) · [API](https://hype.hk/api/premises-maps/building-t6qibrppuk0w-420336b8) · [Extraction](extractions/tklr-36-38.json)                                                                                                                        |
| South Mansion          |      8 |    93 | [Viewer](https://hype.hk/buildings/building-building-b9d25941b52020c0e9a8ecd4771ff342d1e1cd0dfa5d66c6a68596bfae23b-5b0dfe9b) · [API](https://hype.hk/api/premises-maps/building-building-b9d25941b52020c0e9a8ecd4771ff342d1e1cd0dfa5d66c6a68596bfae23b-5b0dfe9b) · [Extraction](extractions/south-mansion.json) |

## Use a published map

Fetch the building's API link to resolve its current release. Fetch the returned bundle
URL from the same origin. The manifest records the SHA-256 hash of each bundle published
on 25 November. The bundle carries the canonical building-part Location IDs, floor
associations and map geometry.

## Review and reproduce a floor

Each extraction contains the published review geometry for the listed release, with
outlines, holes, room categories, evidence and confidence in source-crop pixels. A
floor's `page` identifies its registered crop. Repeated typical floors have distinct
floor IDs and share their crop. Unit references, stair flights and alignment are
retained where the source supported them. Database record IDs are available through the
released bundle.

The authorised building review job retains the original plan crop and cleaned image. Its
editable polygons form the third comparison stage. The local research package also keeps
a raster overlay for visual comparison. Staff can retrieve the protected images from the
building's interior editor. For a local reconstruction, load the corresponding
extraction through the floor-plan schema, run the geometry audit and convert it to a map
with `floorplanBundle`. Producing a linked release also requires the canonical building
and floor/area Location associations.
[Extraction and conversion](../../../src/lib/indoor/floorplans/extraction.ts) ·
[Geometry audit](../../../src/lib/indoor/floorplans/review.ts)

## Source qualifications

- Kai King Mansion, 57–59 Lung Kong Road, now has a **local** reviewed record-plan
  release with G/F, 1/F–7/F and Roof: 138 mapped spaces and two unclassified residuals.
  It replaces the seven-level footprint-only release in the local catalogue. The old
  immutable release remains available for existing recordings; its mezzanine and XY
  coordinates are not remapped onto the new drawing.
  [Kai King Mansion extraction](extractions/kai-king-mansion.json) ·
  [Source and local release record](kai-king-record-plan.json) The source is
  `URA261115914 Kai King Mansion Record Plan_9318.pdf`, drawing DM/020, dated 31 July
  2026, explicitly marked **FOR REFERENCE ONLY / N.T.S.** Six composite crops preserve
  the original raster plans, vector demolition markings and captions. The original sheet
  explicitly captions every assigned floor; repeated image objects support the 2/F–4/F
  and 5/F–6/F copies. Upper boundaries follow the actual T-shaped floor plates,
  excluding the blue demolition perimeter and exterior recesses. Kitchens, bathrooms,
  lift halls, stairs and service compartments remain separate. The first-floor flat
  roofs retain the source's UBW qualification. No current-condition, legal-status or
  navigation-connectivity claim is inferred. Relative diagram alignment uses the common
  boundary span and lift/core position. Geographic registration and measured storey
  heights are unresolved for this new release; the older footprint registration must not
  be transferred automatically. Source-overlay review and Python polygon checks passed
  with no overlaps or outside areas above one square pixel; authenticated save/reopen,
  exact-hash publication and old/new release retrieval passed. Li was unreachable over
  SSH, so managed Bun and Chrome checks could not run. This record does not establish
  production publication or successful device refresh.
- The plans record historical approved configurations. The combined drawings for 23–29
  Kai Tak Road meet at the party wall between Nos. 25 and 27. Their research-session
  building is labelled 25–31A Kai Tak Road. A 1971 restaurant alteration spans Nos.
  25–33 on the lower levels and crosses into the neighbouring 31–41 Kai Tak Road
  building.
- Wing Shing House has ten unclassified polygons. The combined Kai Tak plan has
  eighteen. These include interstitial spaces and unresolved linework. Luen Fat Building
  has ten unclassified service-recess polygons. Its permit describes two flats and one
  tenement on each residential floor, while its typical drawing labels three domestic
  spaces A, B and C.
- The upper-floor labels for 36–38 Tak Ku Ling Road follow the sides of the two numbered
  ground-floor shopfronts. The residential drawings have no flat letters.

## Geographic registration audit — 26 November 2026

The local catalogue contains 98 geographic station releases (678 floors) and these 11
image-space building releases. The station geometry already uses geographic coordinates.
Building outlines were compared with official Lands Department footprints. Ground-floor
shape fits and documented entrance frontage support three release-pinned registrations.
The remaining candidates are retained for control-point review; they are not treated as
verified north directions. No published release or live database was changed.

| Building               | Footprint candidate   | Registration         |
| ---------------------- | --------------------- | -------------------- |
| South Mansion          | `3782321099P20050712` | Registered           |
| 30 Tak Ku Ling Road    | `3779221131T20050430` | Needs control points |
| 17 Kai Tak Road        | `3781921103T20050430` | Registered           |
| Luen Fat Building      | `3779421127T20050430` | Needs control points |
| Nga Tsin Wai Building  | `3779021108T20050430` | Needs control points |
| Wing Shing House       | `3781921108T20050430` | Needs control points |
| Tat Tak Building       | `3779621139T20050430` | Needs control points |
| 36–38 Tak Ku Ling Road | `3779421150T20050430` | Needs control points |
| 31-41 Kai Tak Road     | `3782221158T20050430` | Needs control points |
| 25–31A Kai Tak Road    | `3782121129T20050430` | Needs control points |
| Kai King Mansion       | `3764621208T20050430` | Registered           |

[Numeric fits and entrance evidence](geography/outline-fit-audit.json) ·
[Matched official footprint geometry](geography/matched-footprints.geojson) ·
[Overlay review](geography/outline-fit-review.png) (green: current footprint; magenta:
fitted historical ground floor). Symmetric outlines can fit equally well 180 degrees
apart. Some historical boundaries also differ materially from the current footprint;
forcing a match would produce misleading street context.

Street lines are obtained from the live vector basemap and projected at runtime, not
encoded in plan artwork. The Recorder shows entrance streets beside individual 2D floors
and at ground level in the 3D stack, preserving the street-map heading on entry.

### Entrance orientation review — 27 November 2026

Recorder now retains five additional release-specific orientations from documented
street entrances. Comparing the same entrance with the named road centreline resolves
the competing 180-degree candidates as follows. Distances are in metres.

| Building               | Selected rotation | Entrance distance | Opposite candidate distance |
| ---------------------- | ----------------: | ----------------: | --------------------------: |
| 30 Tak Ku Ling Road    |            272.1° |              10.7 |                        20.8 |
| Luen Fat Building      |            275.0° |              13.6 |                        25.9 |
| Tat Tak Building       |            272.5° |              12.2 |                        22.4 |
| 36–38 Tak Ku Ling Road |            274.2° |              13.9 |                        22.6 |
| 25–31A Kai Tak Road    |             88.0° |              12.6 |                        27.2 |

These are inferred orientations using the published entrance geometry and the captured
road geometry. Their scale and translation remain unregistered because the outline fits
differ from the current footprints. Nga Tsin Wai Building, Wing Shing House and 31–41
Kai Tak Road still require additional frontage/control-point evidence.

The 17 Kai Tak Road registration continues to use its existing ground-floor fit. The
road source supplies centrelines without measured carriageway edges or widths; the 10.7
m entrance-to-centreline distance does not establish a kerb offset. The fitted
ground-floor boundary is 8.18 m from the Kai Tak Road centreline. Recorder now includes
nearby named surface streets by spatial clipping, including streets without a matching
entrance label. Road positions retain their source coordinates.
