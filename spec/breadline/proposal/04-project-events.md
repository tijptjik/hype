# Project Events and venue bookings

Refs [#195](https://github.com/tijptjik/hype/issues/195),
[#196](https://github.com/tijptjik/hype/issues/196),
[#197](https://github.com/tijptjik/hype/issues/197) and
[#199](https://github.com/tijptjik/hype/issues/199). This implementation supersedes the
single-Feature assumption in the [original proposal](04-schedules-events.md). The
historical draft stays unchanged.

## Identity and permissions

Migration `0285_project_events.sql` adds a Project-owned Event with zero or more
same-project `eventFeature` links. A Feature still has at most one current Location.
Calendar reads resolve the current association and geometry even for historical Events.
Unlinked Events remain in the calendar. Only point geometry produces a pin.

Migration `0298_event_purpose.sql` exposes two structural types, `event` and
`programme`. An event can have a `parentId` and an independent nullable `purpose`
(`pickupWindow` or `dropoffWindow`). The projection retains the original checked
discriminator as `legacyType` so upgrades preserve IDs, links and immutable revisions.
Operational claims stay separate from programme passes, waitlists and withdrawals.

A programme slot is an event with a parent. It fits within its programme’s time range,
and can have several venues of its own. Only slots reserve those venues. Unpublishing a
programme hides its slots and releases the reservations. Republishing checks for
conflicts again. A standalone Event may also reserve several venues. Intervals are
half-open, so a 19:00 finish permits a 19:00 start.

Project managers create Events and assign roles. Editors can edit drafts. Publishers can
edit and publish the assigned Event and check attendance. Stewards can check attendance.
Project access is still required. Venue assignments, custom property values, exclusivity
and grants remain manager-controlled. Published projects, layers and Features are
required for the public calendar when linked. Localised titles, descriptions, HTTPS
image URLs and alt text live in the snapshot. Typed values use the existing project
property catalogue and its audience. The `eventProperty` projection is separate from
Feature values.

Open **Event calendar** on the Project profile or use
`/events/<projectId>?date=2027-02-20&feature=<featureId>`. Both filters are optional.
The calendar displays Hong Kong wall time. The manager can edit recurring windows under
**Schedules & policies**.

## Admin index

Open **Events** beside **Features** in the admin menu. The badge and `/admin/events`
list count saved Events once each, including programmes and their individual slots.
Potential schedule windows stay in the calendar. The index uses the calendar's project
and event permissions. Each row opens `/admin/events/<id>` with the saved details,
linked Features and a link to the calendar on the start date.

Project managers can select **New** and choose a map using the Feature setup catalogue.
Select one or more Features on that layer, or choose **New feature** to open the
standard Feature editor with the map preselected. Saving the Feature returns to the
picker with that Feature and any previous selections on the same map. A Feature is saved
independently and remains available if Event creation is cancelled. **Continue** opens
the existing calendar form with those venues fixed. Only saving that form creates the
Event. The calendar still supports unlinked Events.

Prisms follow the Features hierarchy. A selected layer narrows its project to Events
with at least one linked Feature in a selected layer. A selected project or layer
narrows its organisation, leaving unrelated branches active. Unlinked Events remain
visible under their owning project when no layer narrows it.

Search matches an exact Event ID or text in any translated title or description. Filters
appear together and cover type, publication status, overlapping Hong Kong dates,
schedule origin and capacity limits. Reset clears the local filters, search and sorting
while keeping the selected prisms.

## Scheduling and claims

- Project, Layer, Feature and explicit Event overrides are evaluated from least to most
  specific. The fallback permits parallel bookings. Either participant can require
  exclusivity. Two different Features sharing a Location remain independent.
- A schedule describes potential Events. Saving it writes only the rule and its
  revision. Opening the calendar evaluates the requested Hong Kong date and overnight
  windows from the previous day. Expired windows without a saved Event disappear. The
  schedule preview shows the selected day's rules before booking checks.
- Potential windows do not reserve venues. An overlapping published booking removes a
  choice when either side requires exclusivity. The first successful claim writes the
  Event and attendance in one transaction. An explicit edit or cancellation also creates
  an Event. The server checks the schedule revision again at write time.
- The schedule ID, local service day and stable window key identify one occurrence. A
  saved Event supersedes that key even when moved, cancelled, archived or released.
  Editing or disabling the rule changes only remaining possibilities. Existing claims,
  times and history stay with the saved Event. Changing a window key offers a separate
  choice, so keep the key when revising times.
- The weekly form covers the common Breadline case. Advanced rules support multiple
  windows, explicit next-day ends, nth or last weekdays, validity ranges, translated
  labels and supplied public holiday dates. A dated exception replaces the day's rules.
  Empty windows mean closed. Higher priority wins and holidays win ties. Conflicting
  equal-priority rules of the same precedence require correction. Location opening hours
  generate no attendance records or Events.
- Pickup capacity is one. Drop-off capacity is unlimited. A volunteer selects at most
  one destination per project per local start date. Expected totals sum the associated
  pickups. Collected totals require confirmed delivery. A released claim is inactive and
  retains its revision history. Attendance distinguishes unknown, confirmed and
  abandoned. Rank belongs to the volunteer.
- Each change appends an immutable snapshot linked to `revisionChangeSet`. An expected
  predecessor prevents lost edits. D1 applies each change set and its projections
  atomically. Bookings and capacity are checked in SQLite. The calendar uses Hype's
  field-level revision comparison.

## Verification and release

Apply the migration through the normal Hype migration preflight before deploying the
application to the matching environment. Existing Breadline history, venue associations
and holiday calendars are not seeded by the migration. Review them separately.

For a private browser rehearsal with the local ELN mirror, run the following from the
Git root. The fixture creates a private database copy. Use a separate fresh copy for the
timetable and donor tests. The seed enables one donor and adds a weekly overnight window
on the copy only. Use the admin persona for the smoke check.

```sh
state=$(dev-check python3 scripts/events/fixture.py | tail -1)
dev-check python3 scripts/events/rehearse.py "$state"
dev-check python3 scripts/events/timetables.py "$state"
HYPE_DEV_STATE="$state" HYPE_REMOTE_BINDINGS=0 bun run dev:agent admin --port 4173
```

In another terminal, run the checks against that persona.

```sh
dev-remote test bun test scripts/events scripts/cloud/standalone.test.ts
dev-remote --port 4173 chrome
bun run e2e events/discovery events/timetables.local
```

## Donor availability and reservations

Refs [#196](https://github.com/tijptjik/hype/issues/196),
[#197](https://github.com/tijptjik/hype/issues/197) and
[#199](https://github.com/tijptjik/hype/issues/199). Migration 0290 changes only the
Donors layer presentation and records its revision. It leaves publication unchanged. The
donor card and project calendar share the next 31 Hong Kong service days and include
overnight windows from the preceding day. Coordinators with project settings rights can
replace or skip a date, close a holiday, or restore the weekly rule. Saved pickups
retain their service key and take precedence over later rule edits. The claim path uses
the existing atomic first claim and saved attendance commands. Only the caller's
reservations and open windows are returned. The concurrency fixture in
`scripts/events/race.py` covers the storage boundary. Managed Chrome at 1440px and 390px
verified marker selection, claiming and retention on reload in a disposable admin
persona. Two separate volunteer browser accounts still need verification.

## Stable occurrences and free admission

Migrations 0291–0295 keep Index ownership on the creation revision. Signed-in organisers
can publish directly. The project clock defaults to Asia/Hong_Kong. New snapshots carry
UTC instants and the corresponding project wall minutes. Moving a saved occurrence
preserves the schedule ID, original service day and slot key. Attendance follows the
event ID, even across dates. Opening hours never create pickup windows. A schedule may
reference a programme independently of its layers.

Walk-ins require no registration. A programme pass covers all or selected sessions. Day
selection resolves to stable session IDs at registration time. Included admission
requires a covering pass. A separate reservation requires both a pass and a seat. Only
the pass counts against the programme cap. Room and setup limits count simultaneous
non-programme reservations in half-open intervals. Project managers set setup limits.
Only system administrators can set shared physical ceilings.

A voluntary withdrawal releases the seat and attempts FIFO promotion for the same event.
Withdrawing programme access also releases dependent seats and queue entries. Organisers
can advance an eligible queue after capacity changes. Cancelling an occurrence clears
its seats and queue without promotion. Cancelling the programme clears its own and all
dependent reservations and queues. Reopening does not resurrect them. Each transition
retains an attendance revision. No notifications are sent. See
`scripts/events/registration.py` and `scripts/events/race.py`.

### Admin event discovery (#195)

From and To sit immediately before search in the shared header. The remaining filters
open together by default. Hiding them or switching between rows and cards preserves the
query and expanded groups.

Apply visibility, scope and filters before grouping. Page by 50 entries, keeping all
matching timings for a single visible Feature together. The badge counts events.
Programmes, unlinked events and events with multiple Features each appear once as
individual entries. Grouping changes neither event identity nor programme membership.

The Feature Events tab appears only for readable linked events, including links to
multiple Features. Current and upcoming times precede history. Each links to its event.

Start time follows the first matching session in the selected direction. End time uses
the last finish. Title uses the displayed Feature or event title. Age uses the earliest
creation and Updated uses the most recent revision of matching events. Group IDs break
ties before pagination. Mixed publication states show Mixed.

Managers may pin a published project gallery revision as artwork on an event or
programme. Changing or clearing the pin appends a revision. Group covers continue to use
the Feature. Standalone records use their own pin, then translated artwork, then a
calendar icon. No layer artwork is inherited.
