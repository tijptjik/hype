import { readIdentityCatalogue } from './identityCatalogue'
import {
  catalogueNames,
  type IdentityCatalogueRecord,
} from '#lib/locations/identityCatalogue.js'
// DRIZZLE
import { sql, type SQL } from 'drizzle-orm'
import { locationSharedRevision } from '../schema/locationShared'
// DOMAIN
import { LocationFactsSchema } from '#lib/locations/validation.js'
import {
  amendSharedCorrections,
  authorizeSharedCorrection,
  omittedSourceContacts,
  resolveSharedCorrections,
  SharedCorrectionPatchSchema,
  SharedCorrectionFieldSchema,
} from '#lib/locations/sharedCorrection.js'
import { readLocationFacts } from '#lib/locations/factsSnapshot.js'
// CURATION LOCKS
import { assertCurationFieldsOpen } from '#lib/locations/curationLocks.js'
import {
  readLocationCurationLocks,
  locationCurationLockFence,
} from './locationCurationLocks'
// TRANSACTIONS
import { executeRevisionBatch, prepareRevisionCheck } from './revisionBatch'
// TYPES
import type { Database } from '#lib/types.js'
import type {
  SharedCorrections,
  SharedCorrectionPatch,
} from '#lib/locations/sharedCorrection.js'
import type { LocationFacts } from '#lib/locations/model.js'

/** Trusted shared evidence whose insert is queued in the caller's atomic batch. */
export type PreparedSharedCorrection = {
  id: string
  locationId: string
  corrections: SharedCorrections
}

type SharedRow = {
  id: string
  locationId: string
  sourceRevisionId: string
  corrections: string
  actorId: string
  createdAt: string
  provenance: string
}

/** Read an explicit historical correction pin or the current head.
 * @param db Database. @param locationId Scoped identity. @param revision Undefined selects current; null means no correction.
 * @returns Immutable evidence, or null. Old databases read their original source until migrated.
 */
export async function readSharedLocationCorrection(
  db: Database,
  locationId: string,
  revision?: string | null,
): Promise<SharedRow | null> {
  if (revision === null) return null
  const storage = await db.get<{ n: number }>(
    sql`SELECT count(*) n FROM sqlite_master WHERE name='locationSharedRevision' AND type='table'`,
  )
  if (!storage?.n) return null
  return (
    (await db.get<SharedRow>(sql`SELECT r.* FROM locationSharedRevision r WHERE r.locationId=${locationId}
    AND ${revision ? sql`r.id=${revision}` : sql`NOT EXISTS(SELECT 1 FROM locationSharedRevision n WHERE n.previousRevisionId=r.id)`}`)) ??
    null
  )
}

/** Resolve a pinned correction below Organisation overrides without modifying source snapshots.
 * @param db Database. @param locationId Scoped identity. @param facts Pinned source facts.
 * @param revision Exact accepted shared pin; undefined explicitly requests the latest shared record.
 * @param retained Accepted values skipped by the source policy when the revision advanced.
 * @param fieldPins Optional field-specific accepted corrections from direct staff saves.
 * @param prepared Trusted corrections queued in the same atomic batch; exact identity matches only.
 * @returns Effective Hype facts and correction identity.
 */
export async function sharedLocationFacts(
  db: Database,
  locationId: string,
  facts: LocationFacts,
  revision?: string | null,
  fieldPins?: unknown,
  prepared: readonly PreparedSharedCorrection[] = [],
  retained?: unknown,
): Promise<{ facts: LocationFacts; revision: string | null }> {
  const pending = revision
    ? prepared.find(row => row.id === revision && row.locationId === locationId)
    : undefined
  const row = pending ?? (await readSharedLocationCorrection(db, locationId, revision))
  if (revision && !row) throw new Error('SHARED_LOCATION_REVISION_UNAVAILABLE')
  const resolved = row
    ? resolveSharedCorrections(
        facts,
        pending ? pending.corrections : JSON.parse((row as SharedRow).corrections),
        false,
      ).facts
    : structuredClone(facts)
  // Field pins allow a contact edit without implicitly accepting a pending name or address change.
  if (Array.isArray(fieldPins)) {
    if (fieldPins.length > SharedCorrectionFieldSchema.options.length)
      throw new Error('SHARED_LOCATION_PINS_INVALID')
    for (const pin of fieldPins) {
      if (
        !pin ||
        !SharedCorrectionFieldSchema.safeParse(pin.field).success ||
        (pin.revision !== null && typeof pin.revision !== 'string')
      )
        throw new Error('SHARED_LOCATION_PINS_INVALID')
      const field = pin.field as keyof LocationFacts
      const pinned = await sharedLocationFacts(
        db,
        locationId,
        facts,
        pin.revision,
        undefined,
        prepared,
      )
      Object.assign(resolved, { [field]: pinned.facts[field] })
      if (field === 'groupId') resolved.group = pinned.facts.group
    }
  }
  // Ignored source fields retain their accepted value independently of authored overrides.
  if (retained && typeof retained === 'object') {
    for (const [key, pin] of Object.entries(retained)) {
      if (Object.hasOwn(LocationFactsSchema.shape, key))
        Object.assign(resolved, { [key]: pin.value })
    }
    return { facts: LocationFactsSchema.parse(resolved), revision: row?.id ?? null }
  }
  return { facts: resolved, revision: row?.id ?? null }
}

/** Prepare an attributed shared edit under source/head/scope concurrency fences.
 * @param db Database. @param input Server-authorized scope, explicit patch and displayed source/head pins.
 * @returns Statements to batch with the originating Feature's accepted revision.
 * @remarks Permissioned community editors may curate identity fields; consumer policies govern adoption.
 */
export async function prepareSharedLocationCorrection(
  db: Database,
  input: {
    locationId: string
    sourceRevisionId: string
    expectedRevision: string | null
    actorId: string
    /** Directory draft validation, or catalogue retention within an atomic identity promotion. */
    draftWorkingCopy?: boolean
    /** Catalogue publication must not replace an independently selected group. */
    preserveGroup?: boolean
    patch: SharedCorrectionPatch
    guard: SQL
    rights: { canEdit: boolean; superAdmin: boolean }
    provenance?: Record<string, unknown>
  },
) {
  const patch = SharedCorrectionPatchSchema.parse(input.patch)
  const draft = await db.get(sql`SELECT 1 FROM location WHERE id=${input.locationId}
    AND state='unresolved' AND ssId IS NULL AND ownerOrganisationId IS NULL`)
  if (draft && (!input.draftWorkingCopy || !input.rights.superAdmin))
    throw new Error('Edit upstream drafts in the SuperAdmin Location editor')
  authorizeSharedCorrection(patch, input.rights)
  const cataloguePins: Partial<Record<'brandId' | 'groupId', IdentityCatalogueRecord>> =
    {}
  for (const field of ['brandId', 'groupId'] as const) {
    const choice = patch[field]
    if (choice?.mode !== 'override') continue
    const record = await readIdentityCatalogue(db, String(choice.value))
    if (
      !record ||
      record.isArchived ||
      record.kind !== (field === 'brandId' ? 'brand' : 'group')
    )
      throw new Error('CATALOGUE_IDENTITY_UNAVAILABLE')
    // Selecting a brand also proposes its corporate group through the same policy-governed curation.
    if (field === 'brandId' && record.groupId && !patch.groupId && !input.preserveGroup)
      patch.groupId = { mode: 'override', value: record.groupId }
    cataloguePins[field] = record
    if (field === 'brandId')
      patch.brands = {
        mode: 'override',
        value: [
          {
            identifiers: {
              catalogueId: record.id,
              catalogueVersion: String(record.version),
            },
            names: catalogueNames(record),
            ...(record.logo ? { logo: record.logo } : {}),
          },
        ],
      }
  }
  if (patch.brandId && patch.brandId.mode !== 'override')
    patch.brands = { mode: patch.brandId.mode }

  const source = await db.get<{
    facts: string
    kind: string
    rawSource: string
  }>(sql`SELECT r.facts,r.rawSource,l.matchingType kind FROM locationRevisionContent r JOIN location l ON l.id=r.locationId
    WHERE r.id=${input.sourceRevisionId} AND l.id=${input.locationId} AND l.state!='redirect'
    AND r.id=(SELECT id FROM locationRevisionContent AS locationRevision WHERE locationId=l.id ORDER BY version DESC LIMIT 1) AND (${input.guard})`)
  const previous = await readSharedLocationCorrection(db, input.locationId)
  if (!source || (previous?.id ?? null) !== input.expectedRevision)
    throw new Error('SHARED_LOCATION_CHANGED')
  if (
    (patch.branch ||
      patch.format ||
      patch.branchId ||
      patch.brandId ||
      patch.groupId) &&
    source.kind !== 'establishment'
  )
    throw new Error('BRANCH_REQUIRES_ESTABLISHMENT')
  // A free-form community brand edit detaches its old catalogue link explicitly.
  if (
    patch.brands &&
    !patch.brandId &&
    previous &&
    JSON.parse(previous.corrections).brandId?.choice.mode === 'override'
  )
    patch.brandId = { mode: 'inherit' }
  // Release the old catalogue group on unlink or a move to an independent brand.
  // A separately curated group is not evidence of membership in the old brand.
  if (patch.brandId && !patch.groupId && previous && !input.preserveGroup) {
    const prior: SharedCorrections = JSON.parse(previous.corrections)
    const oldGroup = prior.brandId?.catalogue?.groupId
    if (
      oldGroup &&
      prior.brandId?.choice.mode === 'override' &&
      prior.groupId?.choice.mode === 'override' &&
      prior.groupId.choice.value === oldGroup
    )
      patch.groupId = { mode: 'inherit' }
  }
  const facts = readLocationFacts(source.facts)
  const locks = await readLocationCurationLocks(db, input.locationId)
  const current = resolveSharedCorrections(
    facts,
    previous ? JSON.parse(previous.corrections) : {},
    false,
  ).facts
  // Name changes and an explicit unnamed decision share one lock and revision fence.
  if (patch.confirmedUnnamed && source.kind !== 'building')
    throw new Error('Only buildings can be marked unnamed')
  let nextNames = current.names
  if (patch.names?.mode === 'override')
    nextNames = patch.names.value as Record<string, string>
  if (patch.names?.mode === 'clear') nextNames = {}
  if (patch.names?.mode === 'inherit') nextNames = facts.names
  if (Object.values(nextNames).some(value => value.trim())) {
    const confirming =
      patch.confirmedUnnamed?.mode === 'inherit'
        ? facts.confirmedUnnamed
        : patch.confirmedUnnamed?.mode === 'override' && patch.confirmedUnnamed.value
    if (confirming)
      throw new Error('Clear the recorded building names before marking it unnamed')
    if (patch.names && current.confirmedUnnamed && !patch.confirmedUnnamed)
      patch.confirmedUnnamed = { mode: 'override', value: false }
  }
  assertCurationFieldsOpen(patch, current, locks.openFields)
  const id = crypto.randomUUID(),
    editedAt = new Date().toISOString()
  const corrections = amendSharedCorrections(
    previous ? JSON.parse(previous.corrections) : {},
    patch,
    facts,
    {
      actorId: input.actorId,
      editedAt,
      sourceRevisionId: input.sourceRevisionId,
      omittedFields: omittedSourceContacts(source.rawSource),
    },
  )
  // Mobility facts share the curation store; placement evidence still prevents stale venue aggregation.
  if (patch.accessibility && corrections.accessibility) {
    const occupancy = await db.all<{
      id: string
    }>(sql`SELECT id FROM locationOccupancyHead
      WHERE establishmentLocationId=${input.locationId} AND scopeOrganisationId IS NULL
      AND assertionState='asserted' AND occupancyState='current' ORDER BY id`)
    corrections.accessibility.placementKey = JSON.stringify({
      position: facts.location,
      occupancy: occupancy.map(row => row.id),
    })
  }
  for (const field of ['brandId', 'groupId'] as const) {
    if (cataloguePins[field] && corrections[field])
      corrections[field].catalogue = cataloguePins[field]
  }
  // Recheck shared successors atomically so a redirect or private record cannot leak into public facts.
  const successor =
    patch.successorLocationId?.mode === 'override'
      ? patch.successorLocationId.value
      : null
  const successorGuard =
    typeof successor === 'string'
      ? sql`EXISTS(SELECT 1 FROM location WHERE id=${successor} AND id!=${input.locationId} AND state NOT IN ('redirect','manual'))`
      : sql`1`
  const guard = sql`(${input.guard}) AND (${successorGuard}) AND (${locationCurationLockFence(input.locationId, locks)}) AND (SELECT id FROM locationSharedHead WHERE locationId=${input.locationId}) IS ${input.expectedRevision}
    AND (SELECT id FROM locationRevisionContent AS locationRevision WHERE locationId=${input.locationId} ORDER BY version DESC LIMIT 1)=${input.sourceRevisionId}`
  const queries = [
    prepareRevisionCheck(db, guard),
    db.insert(locationSharedRevision).values({
      id,
      locationId: input.locationId,
      previousRevisionId: input.expectedRevision,
      sourceRevisionId: input.sourceRevisionId,
      corrections,
      actorId: input.actorId,
      provenance: input.provenance ?? { kind: 'staff-correction' },
      createdAt: editedAt,
    }),
  ]
  return {
    id,
    queries,
    fields: Object.keys(patch),
    facts: resolveSharedCorrections(
      facts,
      corrections,
      true,
      omittedSourceContacts(source.rawSource),
    ).facts,
    corrections,
    guard,
  }
}

/** Retire changed-source contact corrections durably so a later reversion cannot resurrect them.
 * @param db Database. @param locationId Mirrored identity. @param sourceRevisionId Newly ingested forward source revision.
 * @returns Completion; unchanged source fields retain corrections and their original attribution.
 */
export async function reconcileSharedLocationSource(
  db: Database,
  locationId: string,
  sourceRevisionId: string,
): Promise<void> {
  const head = await readSharedLocationCorrection(db, locationId)
  if (!head) return
  const source = await db.get<{ facts: string; rawSource: string }>(
    sql`SELECT facts,rawSource FROM locationRevisionContent AS locationRevision WHERE id=${sourceRevisionId} AND locationId=${locationId}`,
  )
  if (!source) throw new Error('SHARED_LOCATION_SOURCE_UNAVAILABLE')
  const corrections: SharedCorrections = JSON.parse(head.corrections)
  const resolved = resolveSharedCorrections(
    readLocationFacts(source.facts),
    corrections,
    true,
    omittedSourceContacts(source.rawSource),
  )
  let changed = false
  for (const [field, status] of Object.entries(resolved.status)) {
    const entry = corrections[field as keyof SharedCorrections]
    if (
      entry &&
      !entry.supersededBy &&
      (status === 'superseded' || status === 'agreed')
    ) {
      entry.supersededBy = sourceRevisionId
      changed = true
    }
  }
  if (!changed) return
  const saved = await executeRevisionBatch(
    db,
    sql`(SELECT id FROM locationSharedHead WHERE locationId=${locationId})=${head.id}
    AND (SELECT id FROM locationRevisionContent AS locationRevision WHERE locationId=${locationId} ORDER BY version DESC LIMIT 1)=${sourceRevisionId}`,
    [
      db.insert(locationSharedRevision).values({
        id: crypto.randomUUID(),
        locationId,
        previousRevisionId: head.id,
        sourceRevisionId,
        corrections,
        actorId: 'system:source-sync',
        provenance: { kind: 'source-superseded', sourceRevisionId },
      }),
    ],
  )
  if (!saved) throw new Error('SHARED_LOCATION_CHANGED')
}

/** Retire Organisation overrides only under their explicit follow policy.
 * @param db Database. @param locationId Shared subject. @param sourceRevisionId Forward publisher revision.
 * @returns Completion; supersession is append-only and cannot resurrect on a later source reversion.
 */
export async function reconcileOrganisationSourcePolicies(
  db: Database,
  locationId: string,
  sourceRevisionId: string,
): Promise<void> {
  const { prepareOrganisationLocationWrite } = await import('./organisationLocation')
  const { equalLocationValue } = await import('#lib/locations/baseline.js')
  const source = await db.get<{ facts: string; rawSource: string }>(
    sql`SELECT facts,rawSource FROM locationRevisionContent AS locationRevision WHERE id=${sourceRevisionId} AND locationId=${locationId}`,
  )
  if (!source) return
  const facts = (
    await sharedLocationFacts(db, locationId, readLocationFacts(source.facts))
  ).facts
  const sharedHead = await readSharedLocationCorrection(db, locationId)
  const activeCorrections: SharedCorrections = sharedHead
    ? JSON.parse(sharedHead.corrections)
    : {}
  const omitted = omittedSourceContacts(source.rawSource).filter(field => {
    const entry = activeCorrections[field as keyof SharedCorrections]
    return !entry || Boolean(entry.supersededBy) || entry.choice.mode === 'inherit'
  })
  const heads = await db.all<{
    organisationId: string
    revision: string
    overrides: string
  }>(
    sql`SELECT organisationId,revision,overrides FROM organisationLocationHead WHERE locationId=${locationId} AND json_type(overrides,'$.freshness')='object'`,
  )
  for (const head of heads) {
    const overrides: import('#lib/locations/model.js').FeatureLocationOverrides =
      JSON.parse(head.overrides)
    let changed = false
    for (const [field, policy] of Object.entries(overrides.freshness ?? {})) {
      if (
        policy.mode !== 'follow' ||
        omitted.includes(field) ||
        !Object.hasOwn(facts, field) ||
        equalLocationValue(facts[field as keyof LocationFacts], policy.original)
      )
        continue
      if (field === 'names')
        overrides.names = Object.fromEntries(
          Object.keys(overrides.names ?? {}).map(locale => [
            locale,
            { mode: 'inherit' as const },
          ]),
        )
      else Object.assign(overrides, { [field]: { mode: 'inherit' } })
      policy.original = facts[field as keyof LocationFacts]
      changed = true
    }
    if (!changed) continue
    const guard = sql`(SELECT revision FROM organisationLocationHead WHERE organisationId=${head.organisationId} AND locationId=${locationId})=${head.revision}
      AND (SELECT id FROM locationRevisionContent AS locationRevision WHERE locationId=${locationId} ORDER BY version DESC LIMIT 1)=${sourceRevisionId}`
    const write = await prepareOrganisationLocationWrite(db, {
      organisationId: head.organisationId,
      locationId,
      actorId: 'system:source-sync',
      overrides,
      guard,
      provenance: { kind: 'organisation-follow-policy', sourceRevisionId },
    })
    if (
      !(await executeRevisionBatch(db, guard, [
        ...write.queries,
        prepareRevisionCheck(db, write.guard),
      ]))
    )
      throw new Error('ORGANISATION_LOCATION_CHANGED')
  }
}
