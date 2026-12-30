# Location curations, policies and display names

Tracked under [#178](https://github.com/tijptjik/hype/issues/178). See
[Places and Features](../../spec/breadline/proposal/01-places-features.md).

## Approved model

[SaanSeoi](https://saanseoi.hk) supplies upstream evidence. Use its icon at
`static/logos/saanseoi.svg`. Community curations correct or enrich evidence without
rewriting it. Organisation customizations apply above accepted evidence. Resolved
`.title` and `.displayAddress` are materialized outputs, never customization stores.
Omission inherits; explicit clear suppresses.

| Location visibility and origin | Available layers                                 |
| ------------------------------ | ------------------------------------------------ |
| Community, upstream-linked     | Upstream → community → Organisation              |
| Community, locally created     | Community → Organisation                         |
| Internal                       | Organisation only, over a sparse identity anchor |

Edit destination is independent of visibility. **Community** contributes to community
curations; **Internal** saves Organisation customizations. Feature Location tab edits
should contribute by default for community Locations. Publishing an internal Location
must atomically transfer its values to community curations and remove the publishing
Organisation's corresponding customizations. Never invent upstream evidence for local
Locations or destroy immutable historical records during migration.

Permissioned Project editors can contribute through Feature-scoped commands. Standalone
community edits require Organisation management authority or SuperAdmin. Translation
rights alone do not qualify. Internal Locations cannot receive community writes.

## Identity fields

| Field    | Meaning and storage                                                       |
| -------- | ------------------------------------------------------------------------- |
| name     | Localized provided name; immutable upstream evidence remains intact       |
| groupId  | Community-curation link to corporate affiliation, independent of branding |
| brandId  | Community-curation link to public brand family, such as AROME             |
| format   | Localized full marketed name, such as AROME Bakery                        |
| branch   | Localized outlet designation, such as Central                             |
| branchId | Group-issued outlet identifier, stored as text including leading zeros    |
| category | Existing taxonomy; no competing classification vocabulary                 |

Brand and group share an extensible catalogue with a kind discriminator, logo and names
in en, zh-Hant and zh-Hans. Autocomplete supports selection and creation; detail pages
edit the logo and all three names. Imported brands create catalogue entries. Preserve
raw upstream brand objects, identifiers and localized names; fill missing catalogue
locales with an available name. Curated brand values take precedence when brandId is
set. Links belong on community curations, not Location anchors or upstream revisions.
Catalogue changes must enter the identity adoption flow rather than bypass review
through an unpinned live lookup. Never infer format or branch by parsing establishment
names.

Migration `0231_global_branch_property.sql` introduces the translatable global free-text
Feature property `branch`. This is distinct from Location branch; inheritance needs an
explicit binding so a property override and a resolved value remain distinguishable.

## Policies

Project settings override Organisation defaults. No new Layer data policies. SaanSeoi
and community rules are separate, with a toggle to use the same rules for both while
retaining the separate configuration. Link choices take precedence over Project,
Organisation and Hype defaults. Resetting a choice restores inheritance. Resetting a
local value restores the shared value independently of future policy decisions.

SaanSeoi defaults to Review for identity, street address, floor and unit, and map
location. Communications use Update. Community edits use Update except for
Communications, which use Replace. Existing explicit policies take priority.

- Update (`follow`) adopts incoming values and preserves local overrides.
- Replace (`replace`) releases only overrides for values changed by that source.
- Ignore (`fixed`) keeps accepted values without queuing the change for review.
- Review (`review`) holds changes for a decision. Decisions are revision-fenced.

Legacy policies retain their stored choices. No existing explicit choice is converted to
Replace. Marker rules can limit automatic updates by distance. Review also holds
additions to empty fields, including a block added to an existing street. A tenancy
change always uses Street address for its source, even within one building.
Hype-authored occupancy assertions are Community edits even when they cite imported
addresses. Changed units, floors and markers use their own rules and distance limits.
Review holds the whole move. Ignore prevents partial application. Occupancy
verification, conflicts, timing, directions, local overrides and dependency checks still
apply. Legacy relocation choices do not override Street address.

A first address match follows the ordinary address, floor, unit and marker rules. Older
policies may contain `acceptUnresolved` or `acceptMissing`. Readers ignore both flags on
Organisation, Project and individual link policies.

The Admin Docs diagram is defined in `src/lib/docs/locationChangePolicies.ts` and
rendered by `LocationChangePolicyDocs.svelte`. It describes this approved target flow.

## Central display templates

Templates have a name, stable code, immutable versions and locale-specific expressions.
Assignments reference templates rather than copying strings. Precedence is system →
accepted community Location → Organisation → Project → Layer → explicit record. Manual
names win. Location templates cannot depend on consumer Feature properties; Feature
templates can reference their properties and accepted Location fields.

The bounded DSL supports property tags, fallback (`??`), pairs, optional fragments and
true/false/missing cases. Example:

```text
{{ pair(format.name ?? brand.name, branch, " - ") ?? source.name }}
```

Pair requires both components; otherwise the expression falls back to the provided name.
A small helper editor inserts tags, pairs and cases and previews each locale. No
arbitrary code execution. Dependency changes regenerate affected outputs, and central
publishing can explicitly regenerate all references. History and concurrency fences
protect both assignment and regeneration; changes held for review must not leak through
regeneration.

## Current implementation boundary

Source-specific policy controls, permissioned community edits, localized branch/format
editing and branchId text storage exist in the draft. Identity and Address cards now
combine the approved fields. Existing persisted unit/address keys remain compatible;
changing Address writes both, and mixed legacy rules display the conservative result.

The accepted Feature history path now applies Accept and Keep-current across all
non-draft consumers of the Location in the Organisation. Decisions require Organisation
management authority. Community auto-acceptance uses the union of accepting Project
fields within an Organisation; another Project's review rule does not create a separate
value after its Organisation has accepted. Acceptance releases only customizations for
changed underlying fields. Keep-current authors explicit customizations, including
clears for newly supplied fields or locales that were previously absent. Source,
community, Organisation, policy and association-set fences protect the atomic
transaction. Legacy storage without accepted Feature history retains its compatibility
application path.

Remaining integration: sparse identity/local layer migration and internal publication;
catalogue/import/editor; skip policies and template policy; community template
assignments and automatic version adoption; global Branch property inheritance; default
community contribution routing for ordinary Feature Location name/address saves (the
dedicated community commands already exist). Current reviews still use Feature facts and
position groups. The diagram is a design contract, not evidence that these pending paths
work.

## Central template implementation

The registry editor is available at `/admin/templates`; an Organisation context uses
`?organisation=<id>`, and the Feature profile links to `?feature=<id>` for explicit
assignment and regeneration. Templates retain immutable locale-specific versions.
Community registry administration requires SuperAdmin; Organisation managers can author
private templates and assign available versions to their Features. Publishing a version
does not silently change existing references.

The DSL implements tags, `??`, `pair(left, right, separator)`,
`optional(value, prefix, suffix)` and `cases(value, trueText, falseText, missingText)`.
The editor inserts tags, pairs and cases, with per-locale sample previews. False and
missing are distinct. Templates cannot execute code or access arbitrary record fields.
Location templates cannot reference Feature properties; Branch ID is not a Location tag.

An explicit Feature reference lives at `nameTemplate.rule.registry`, containing only
`id` and `version`. Authored base names and manual overrides remain separate. Accepted
Feature edits and accepted automation capture regenerate `featureDisplayTemplateOutput`
in the same transaction, using accepted Location pins and captured property definitions.
Community adoption supplies its transaction's prepared accepted facts directly. The
existing naming view projects this output to `featureI18n.title`; manual overrides win.
Legacy rules retain their previous SQL behavior. Migrations 0234/0235 have been verified
and applied locally; remote rollout remains deferred.

Validation covers the parser, registry history/ownership fences, accepted Feature
materialization, manual clears, explicit version adoption and legacy naming regressions.
The helper editor has headless Chromium and Firefox checks at desktop and mobile widths.
Hub, Organisation, Project and Layer naming settings can select and inherit central
references. New staff Features, accepted creation contributions and split identities
materialize these names in their creation transaction. Private template references are
checked against the consumer Organisation before saving defaults or creating Features.
Organisation defaults are managed at `/admin/templates?organisation=<id>` per feature
type. Resetting a default restores Hub inheritance; Project and Layer overrides retain
precedence. Migration 0236 preserves existing policies and revision history while adding
the Organisation scope. Saving a default affects subsequent creation and does not
rewrite accepted Feature names. Community defaults, automatic version adoption,
brand/group catalogue resolution and fine-grained template policies remain pending. The
explicit assignment path does not imply these paths are complete.

## Community curation field locks

Migration `0232_community_curation_locks.sql` adds immutable, actor-attributed lock
revisions. Each field has a boolean openness control; absence means open. Only an
authenticated SuperAdmin can set or unset these controls, using the lock icon in a
community Location's record toolbar. Editors cannot provide their own role claims.

Locks apply to new community edits, including SuperAdmin edits until explicitly
unlocked. They do not modify resolved values, Organisation customizations, source
publications or acceptance of previously published evidence. A mixed patch touching any
locked field is rejected atomically. Map geometry and the address envelope have
independent controls; localized identity maps lock all their languages. The typed entity
envelope cannot bypass locks on the establishment details it contains. Every community
save fences the lock revision, so locking a field during another user's save aborts that
save. System source-reconciliation revisions remain separate from community edits.

Admin Docs present the Feature display-resolution diagram first: accepted upstream
values, accepted community overlay, Organisation customization, resolved inherited
fields, then localized display generation and manual name precedence. A separate second
diagram explains editing, locking, policy acceptance and review. Approved but unfinished
template and sparse-layer behavior remains explicitly labeled as target behavior.

### Lock controls

Switches are on when locked. Identity, Address, Map position, Relocation and
Communications group their fields; a category switch changes every field in that area.
Address includes accessibility; Map position includes footprint. The lock in the compact
dialog header changes all 17 community-editable fields. Identity and Address form the
left desktop column; the remaining policy areas form the right. Section icons and inline
counts distinguish category switches from the smaller field switches. Mobile uses one
column. Partially locked categories and the toolbar show the locked-field count. Branch
ID is internal-only: it is excluded from these switches and counts, and community
commands reject direct or nested branch ID edits, including those submitted by
SuperAdmin. Existing evidence is retained; author branch IDs through the Internal
destination.

### Local registry activation

The initial local template page failed because its database stopped at migration 0233.
Only 0234 and 0235 were applied after a backup and rehearsal on an isolated copy;
integrity and foreign-key checks passed. Authenticated Chromium and Firefox checks
verified loading, saving all three locale expressions, and persistence after reload. The
local catalogue contains the Establishment name template. Remote migrations and deployed
verification remain deferred.

### Explicit Organisation regeneration

After selecting a central template at `/admin/templates?organisation=<id>`, managers can
inspect and regenerate its accepted Feature consumers in pages of at most twenty. The
selected version is explicit; publishing a new version still changes no consumer. Each
Feature save checks the displayed revision and Organisation ownership, preserves manual
names, and renders only accepted Location snapshots. A stale or failed Feature is
reported individually; successful saves remain committed and attributed. Reload before
retrying failures. Keyset pagination excludes retired identities and cannot expose
another Organisation's private templates or consumers. This is an explicit manager
action, not automatic template adoption through Location policies.
