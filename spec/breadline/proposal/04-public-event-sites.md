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

## People and catalogue upgrades

Admin → People is a project directory for managers. It has no account relationship. The
directory search selects an existing profile. An appearance links that profile to one
role on one event listing, including every recurrence of the same stop. Both publication
switches must be enabled. Hiding a role suppresses legacy fallback. A missing override
inherits the profile value, and null hides that item. Links are resolved individually.
Email and additional gallery selections stay private. Choose existing approved project
images. Public portraits also need a published entry in the listing's accepted gallery.
This workflow grants no new image rights.

For the already imported and published ELN dataset, rehearse with
`dev-check python scripts/eln/catalogue.py PATH_TO_SQLITE --actor rehearsal`. The
command opens its source read-only and applies missing 0297, 0299 and 0300 to a RAM
copy. It checks foreign keys, unchanged location links and a second pass with no writes.
The separate data conversion is `scripts.eln.catalogue.upgrade`, called inside a
transaction with an attributable actor after the schema migrations and publication. SQL
schema migrations alone do not transfer existing biographies. The earlier draft import
is a separate bootstrap and cannot be rerun over a published edition.

The conversion updates accepted revisions, keeps original evidence, and stops on
conflicting dates or distinct Host selections. Awards use ordered lines, Edition sources
use labelled links and dates retain the supplied precision. The 2025 group credit and
two uncertain 2026 reader credits remain in their original fields for review. Synopsis
remains on each feature. The language controls let editors remove fields from view while
retaining saved translations.

Use `tests/e2e/events/people.local.spec.mjs` only on a disposable migrated copy. Seed a
private profile named `People check 0` in the ELN project as the fixture marker. This
test changes a performer assignment and sample Awards on that copy.

## Public preferences

The anonymous header uses a settings icon. There is no session lookup or avatar request.
The microsite stores language and theme in browser storage under
`hype.eventSite.language` and `hype.eventSite.theme`. Existing Hype preferences are read
only when available on the same origin or already visible to this host. Absent
preferences default to English and the device colour scheme. No account writes or new
cookies are involved.

Use `?lang=zh-hant` or `?lang=zh-hans` for translated links. Public properties, accepted
venue text and approved credits retain English fallback. The English country or title
remains the stable slug source. The programme and listing share a 1200px maximum width
with 5% gutters and a 66ch prose limit.

## Directory, templates and Reading adoption

The brand opens `/` on the events host and `/event-preview/` locally. Directory and
detail routes share the public edition query. Only routable top-level sites are listed.
A series links to its bare code once, using its latest public edition.

Project managers choose **Microsite template** on a programme's admin detail page.
General is the default. Books enables book artwork and book-specific headings. The
setting is stored in the programme revision as `micrositeTemplate`. Explicit choices
override the matching imported ELN configuration, even when readers or authors change.
Template changes preserve the rest of the accepted snapshot.

Rehearse the scoped data migration using
`dev-check python scripts/eln/reading.py PATH_TO_SQLITE`. This uses a RAM copy only. The
transactional entry point is `scripts.eln.reading.upgrade(db, actor)`. It copies the
existing effective feature catalogue into ELN, appends Reading as an Object with
optional manual location selection, and adopts only the reviewed 37 untyped stops. It
refuses conflicting types or existing links for review. Existing naming templates stay
pinned. It appends Books to eligible published ELN programme revisions when no explicit
setting exists. Rehearsal checks names, location associations, the unrelated Place,
schedules, sessions and idempotence.
