# Hype Recorder

Recorder is the Android field-recording client in HYPE’s Bun workspace. After sign-in,
it lists the contributor’s shared field sessions in most-recently-updated order.
Development is focused on this Android client; the separate web capture demo at
`/recorder/:session` is paused and documented on the `feature/field-work` branch. The
browser-based device sign-in flow remains part of Android Recorder.

## Sessions and records

The welcome screen uses each session’s internal name. The server checks project
contribution scope for every session read and record creation. Project owners and
maintainers share their project’s sessions, organisation owners inherit access across
their projects, and hub admins inherit access across their hub. Archived sessions are
hidden. Completed sessions retain their record list.

Tap a selector to open its choices, or swipe up or down to step through them. The
location search includes the premises, buildings and building parts assigned in Field
Sessions administration. Selecting a part also displays its known building or premises.
Record creates an unpublished Feature using the selected layer's session defaults, then
opens its editor. Status and Details start collapsed. Details shows the title and the
description word count. Expand it to edit either field. Fields starts expanded. The
editor supports selections, text, numbers, dates, booleans, multiple phone numbers,
labelled links, and date/time ranges. Save changes persists a versioned revision. Draft
marks unfinished work and does not control publication. Queue for review is an
independent flag. Published or linked Features use HYPE's editorial workflow. See
Records lists the resulting Feature titles and reopens their editors. Each capture
retains its session link and retry identity. Sessions with an older schema can be
browsed while a manager reviews the upgrade in Field Sessions.

On an editable record, tap **Take photo** to open the camera or **Upload photo** to
select existing photos. Tap a thumbnail to view it full screen, pinch to zoom and drag
to pan. Use the × on a preview to remove it from the draft. **Save** stores all
remaining new photos in an account-specific queue on the device and returns to the
records list. The bottom progress bar follows uploads across screens. Retry interrupted
uploads there. Reopening Recorder with the same account resumes the queue. Long-press a
card to duplicate, archive, restore or delete it after queued photos finish. Deleting
removes the Recorder entry permanently and archives the linked unpublished Feature. Hype
retains its immutable revision history. The copy retains the saved fields, gallery,
placement and layer with a fresh capture identifier and time. Apply
`0277_field_research_capture_title.sql` on the backend before duplicating a record.
Reopening a record loads thumbnails of its saved photos. If a thumbnail fails, Recorder
displays the original from the same saved revision.

Apply `0265_field_research_record.sql` and `0266_field_research_features.sql` to the
target development database before testing Feature creation. Apply
`0267_field_research_record_placement.sql` for realm, Location and map pins.

Android Back returns through the location picker, records and launch screen to the
sessions overview. The launch screen has an Interior/Exterior selector and a map button
beside search. Flick the map’s Location selector vertically to move between places, or
tap it to open the list. Interior shows the linked published floors in 3D with their
reference artwork. Choose a floor for a top-down pin or use 3D to return to the stack.
Exterior opens the linked building model facing its reviewed front when available. The
compass follows the camera in the model’s coordinate frame. Buildings with comparison
imagery start on AI. The same LandsD–Site Photos–AI slider works in 3D and on a facade,
and Recorder remembers its position for the next visit. Street maps use Etch in dark
mode and Day Runner in light mode. Recorder stores recently viewed public street tiles
on the device and shares them across street maps and floor drawings. New areas still
need a first download. After the session index and its visible thumbnails finish
loading, Recorder prepares the session map and photo stacks in the background. Opening
the map reveals the same canvas, including its pan and zoom on return visits. The index
keeps the map ready while browsing. Other screens release an unused map after two
minutes, and leaving the session releases it immediately. Opening a map after five
minutes refreshes the basemap source. Each release has its own tile URLs.

Recorder caches each floor-plan release and its embedded artwork on first use. It also
keeps each opened exterior model's geometry and textures on the device. Updated releases
and model versions download under their own URLs. Switching between Interior and
Exterior in the building picker keeps both opened views, their camera positions and
their draft pins. Accept saves the active view’s placement. Leaving the picker releases
the views. Opening the model on a new visit checks access and loads the current facade
alignment. Account and session loading also require a connection. Signing out keeps the
contributor's device cache for the next visit; another account's cache is removed when
that account signs in.

A capture stores its selected realm and Location. Interior pins retain the map ID,
immutable release hash, floor ID and source coordinates. Exterior pins retain longitude
and latitude. See Records can reopen a saved pin on its original drawing. The picker
remembers the last mode selected on the device. Tapping + with no selected address opens
the building picker before creating a record. The plan compass follows the drawing
camera when north is known. Street labels point to mapped entrances. The address appears
below the diagram when its entrance side is unknown.

The bottom menu stays visible across Recorder screens. The account avatar opens account
details and Sign out. Google avatar image hosts are explicitly permitted by the native
CSP; unavailable images use the user icon.

The sign-in screens share an illustrated view of Kowloon City drawn from the SaanSeoi
OpenStreetMap basemap. The landing page loops a slow fly-by over the bundled artwork and
keeps the camera still when reduced motion is enabled.

The record list offers ascending and descending sorting by update time, street name,
street address or building and filters for images, status, configured fields, title and
description. Tap a selected filter again to clear it. Archived captures are excluded
until the Archived filter is selected. The folded-map icon opens the street map and the
locator icon opens the capture's interior or exterior placement. Closing a record
returns to the list and retains its in-memory draft. Tap a list thumbnail to browse the
photos of the visible records in their current sort and group order. A feature's name
briefly appears when its first photo comes into view.

## Android development

From the repository root, install dependencies with `bun install --frozen-lockfile`.
Android development requires JDK 21, the Android 37 SDK, an NDK, and the Rust target for
your device. Set `JAVA_HOME`, `ANDROID_HOME` and `NDK_HOME` for the native toolchain.
The Android Studio project is checked in.

From `apps/recorder`, use `bun run tauri android dev` with an attached device, or
`bun run tauri android build --debug --apk --target aarch64` to build an arm64 debug
APK. The Svelte frontend and Rust mobile entry point are shared with a future iOS
target.

### Update both phones on a phone hotspot

Turn on the first phone’s hotspot, then connect Li and the second phone to it. From the
Hype checkout on Li, run:

```sh
python3 apps/recorder/scripts/update-phones.py share
```

Scan the terminal QR code or open its URL on **both phones**, including the hotspot
host. Open the downloaded `Recorder.apk` and tap **Update** (or **Install** on a new
phone). If Android prompts, allow the browser to install this app. Keep the command
running until both downloads finish, then press Ctrl-C. Start it again after changing
hotspots or preparing another build. Li serves a fixed copy of the APK on its current
Wi-Fi address. If only the second phone cannot reach Li, check whether the hotspot
isolates connected devices.

For subsequent builds produced on Fi, run the following from the Hype root on Fi, then
restart the sharing command on Li. Build with the same signing key to update existing
installations and retain recordings.

```sh
(cd apps/recorder && bun run android:fi)
rsync -aR -e 'tjikup ssh' ./apps/recorder/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk li:/home/io/code/hype/
```

Both sharing and ADB accept `--apk /path/to/Recorder.apk` for a build already on Li.
Installing an update preserves the server address selected when the APK was built.

**Direct Wi-Fi push.** On phones that offer **Developer options → Wireless debugging**,
select **Pair device with pairing code** and run `adb pair IP:PAIR_PORT` on Li. Enter
the displayed code at the prompt. Repeat for the other phone. Use the **IP address &
port** from each phone’s main Wireless debugging screen for updates. The connection
ports can change after reconnecting. Once both phones are paired:

```sh
python3 apps/recorder/scripts/update-phones.py push PHONE1_IP:PORT PHONE2_IP:PORT
```

Add `--check` to test both connections before installing. The command verifies that the
two addresses identify different phones, uses Android’s in-place update, and compares
the installed APK checksum on each phone with the selected build. Rerunning skips phones
already on that build. The hotspot download works on a phone whose Wireless debugging
option is unavailable while it hosts the network.

## Authentication and remote functions

Build **Hypercorder Dev** with `bun run android:fi` from `apps/recorder`. Its Android
package remains `hk.hype.recorder`. Connect the phone to the tailnet. This build uses
`https://fi.tailb49776.ts.net:9443` for both native requests and browser approval. On
Fi, run `bun run dev:offline` from the repository root with the Recorder migration
applied locally. Tailscale Serve proxies tailnet HTTPS port 9443 to
`http://localhost:5175`.

Build **Hypercorder** from `apps/recorder` with
`bun run tauri android build --apk --target aarch64`. Its Android package is
`hk.hype.hypercorder` and it targets `https://hype.hk`. It can be installed alongside
Hypercorder Dev once signed with the release key. Release the web changes and apply
`migrations/0260_recorder_device_code.sql` to the same HYPE database before pairing a
device using the legacy pairing flow. For current Android builds, **Sign in with HYPE**
opens the existing HYPE account in a Custom Tab. Tap **Continue as** to return to
Recorder. Android delivers a short-lived authorization code to the app, which redeems it
with its private PKCE verifier. No comparison code is displayed. Closing the tab early
leaves **Continue sign-in** available. The account gets an independent native session,
and signing out revokes only that session. The same-phone flow uses Better Auth’s
existing verification table and requires the matching web backend.

The remote transport follows
[Robin Braemer’s static-to-remote example](https://github.com/robinbraemer/sveltekit-static-to-remote).
Keep the client declaration and web implementation at the same project-relative path,
with matching export names, and use the same locked SvelteKit version. Recorder forwards
generated requests under `/_app/remote/` through the scoped Tauri HTTP plugin. The web
server hooks import the Recorder account and session modules so SvelteKit includes their
handlers in the server manifest.

## Retained session views and geographic context

Sessions and their records remain visible during background refresh, including empty
loaded lists. Visited sessions retain their records, filters, grouping, display mode,
and selected capture location for the lifetime of the signed-in workspace. Returning
from an editor refreshes the data without replacing the list with skeletons. Search
matches title, address, and description with one-character typo tolerance. List, card,
and image-grid presentations share the same ordering and filters.

The session map reuses the expandable photo-stack layout from `feature/field-work`.
Records with the same mapped position share a stack; interior and facade captures use
their building position. Records without geographic placement are counted separately.

Interior street geometry is read from the existing SaanSeoi vector basemap and projected
at runtime. Only named entrance streets are included; geographic exterior portals may
resolve to the nearest surface road within 25 metres. Roads are clipped to the plan's
context extent and shown beside each 2D floor and at ground level in the 3D stack. No
street lines are stored in the immutable drawing. The street map heading is retained
when entering a geographically registered drawing; saved capture coordinates remain in
their original coordinate space.

The 26 November audit covered 98 geographic station releases and 11 image-space building
releases. Three building outlines have unambiguous fitted registrations: South Mansion's
ground-floor podium, 17 Kai Tak Road, and the footprint-derived Kai King Mansion. The
remaining eight require control points or source frontage review; a symmetric footprint
alone cannot resolve a 180-degree ambiguity. Registry entries are pinned to exact
release hashes. Changed releases stay unregistered until reviewed. See the numeric
candidates in `docs/maps/ura-kc-017/geography/outline-fit-audit.json` and their overlay
image. Green is the official footprint and magenta is the fitted historical ground-floor
outline.

The geographic browser fixture retains exact public release bytes in
`tests/fixtures/geography/17-kai-tak.bundle`; formatting those bytes changes its
immutable hash. Its `.mvt` files are captured SaanSeoi/OpenStreetMap basemap tiles used
to verify street extraction without relying on changing live tiles. The 17 Kai Tak Road
rotation is disambiguated by its documented front entrance stair: the selected candidate
puts that stair 10.7 metres from Kai Tak Road, versus 24.1 metres for the opposite
rotation.
