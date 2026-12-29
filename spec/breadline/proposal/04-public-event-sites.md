# Read-only public event sites

Refs #195. Companion to [Project Events](04-project-events.md). The server hook in
`src/lib/server/eventSite` renders HTML directly before hub, account and map
initialisation. There is no account-specific response or client data payload. Use the
Hype Worker with the normal D1 binding. Configure a Workers custom domain for
`events.hype.hk`, TLS and a cache bypass for all paths. Check that upstream host
redirects and Access policies allow anonymous requests. No DNS or Worker changes are
part of local setup.

In development use `/event-preview/eln`, `/event-preview/eln/2025` and
`/event-preview/eln/2025/spain`. On the custom domain omit `/event-preview`. A
standalone URL uses the Event ID. Annual programmes use a project code and Event IDs of
the form `code-YYYY` matching the start year. Reserve the bare code for the latest
published edition. The edition picker always links to years. Listing paths use the
public country or title in English with a numerical suffix for duplicates. Keep that
label stable once links have been distributed.

The site requires the event schema through 0293. It uses eventPublic, programmeStop,
public schedule starts and public replacements. A private claim suppresses its original
start. Only enabled, layer-visible public catalogue fields in the explicit display list
are eligible. Contact fields, booking and account data are excluded. English
descriptions, admission and historical venue addresses come from published records.
Confirmed terms in editionDetails.json fill missing admission only for the matching
project and edition. Other missing terms are labelled as unspecified. Map links use the
Hype Feature and its project and layer selections. Country icons are bundled locally.

Production covers require a published canonical image pinned in the current published
Feature gallery, with a published organisation. No public reader portrait classification
is available. The loopback development preview can also render organiser-supplied covers
and portraits from the local ELN inventories. It checks identity, title, performer and
file hashes and inlines the bytes without a public asset endpoint. Do not proxy the
development server to public hosts. No publication rights are implied.

The legacy file is a projection of the dated entries in `scripts/eln/editions.py` and
its nine approved half-hour starts. It contains no listing copy. Retire those rows after
annual import. A matching programme or programme-layer association supersedes the
fallback even when unpublished.

Apply 0296 as one transaction after the source import. It skips incomplete or changed
imports and appends revisions for the layer, nine Features, programme, nine schedules
and 81 slots. Verify nine programmeStop rows, 81 public child Events and nine published
layer Features. Back up before applying. Restore only before further writes, otherwise
use compensating revisions. The interaction fixture
`bun run e2e events/public-programme.local` expects the published import.

## Location-backed ELN listings

Migration 0297 disables Grade, Room, Reading venue and Venue address for ELN only and
detaches the four layer assignments. Explicit disabled defaults prevent inherited Grade
from returning. It preserves catalogue definitions, existing Feature values, source
material and revisions. Apply as a single transaction after reviewing missing bindings.
It does not infer or create Location links.

For current ELN listings the site uses the accepted name and address revisions of the
linked public event venue. An absent or ineligible link leaves the venue unconfirmed.
Legacy editions keep their published historical address snapshots. Before rollout,
inspect every public stop with a left join from programmeStop to featureLocation on
featureId and eventVenue on locationId. Check shared venues and rooms individually
against the organiser inventory. Never reuse another Feature's binding based on a
similar name.
