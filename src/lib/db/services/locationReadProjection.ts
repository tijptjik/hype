// DRIZZLE
import { sql, type SQL, type SQLWrapper } from 'drizzle-orm'
// DOMAIN
import { resolveFeatureLocation } from '#lib/locations/resolve.js'
import type { LocationFacts, FeatureLocationOverrides } from '#lib/locations/model.js'
// SERVICES
import { effectiveLocationNamesSQL } from './locationNameProjection'
import { locationFactsFieldSql, projectionConstant } from './locationFactsSql'
import { sharedLocationFacts } from './locationShared'
import type { Database } from '#lib/types.js'

type ProjectedLocationField =
  'names' | 'location' | 'operatingStatus' | 'buildingStatus' | 'confirmedUnnamed'

/** Build effective search expressions before pagination, using the same layer order as display.
 * @param db Database. @param id Trusted Location identity expression. @param facts Source facts column.
 * @param organisationId Authorized Organisation scope, or null for shared-only reads.
 * @param revisionId Current source revision used by the translation projection.
 * @returns Fixed-field SQL expressions; legacy fixtures without shared storage retain source reads.
 */
export async function locationReadFields(
  db: Database,
  id: SQLWrapper,
  facts: SQLWrapper,
  organisationId: SQLWrapper,
  revisionId: SQLWrapper,
): Promise<Record<ProjectedLocationField, SQL> & { sharedPosition: SQL }> {
  const storage = await db.get<{ n: number }>(
    sql`SELECT 1 n FROM sqlite_master WHERE name='locationSharedRevision' AND type='table' LIMIT 1`,
  )
  const translations = await db.get<{ n: number }>(
    sql`SELECT 1 n FROM sqlite_master WHERE name='locationRevisionI18n' AND type='table' LIMIT 1`,
  )
  const overrides = sql`(SELECT overrides FROM organisationLocationHead WHERE locationId=${id} AND organisationId=${organisationId})`
  /** Resolve a fixed field below Organisation overrides. @param field Known field. @returns Hype effective value. */
  // Both coordinate filters repeat this projection. Reserve D1 bindings for runtime values.
  const shared = (field: ProjectedLocationField): SQL => {
    const source =
      field === 'names' && translations?.n
        ? sql`(SELECT json_group_object(locale,name) FROM locationRevisionI18n WHERE revisionId=${revisionId} AND name IS NOT NULL)`
        : locationFactsFieldSql(facts, field)
    if (!storage?.n) return source
    const entry = sql`(SELECT json_extract(corrections,${projectionConstant(`$.${field}`)}) FROM locationSharedHead WHERE locationId=${id})`
    return sql`CASE WHEN json_extract(${entry},'$.supersededBy') IS NULL THEN CASE json_extract(${entry},'$.choice.mode') WHEN 'override' THEN json_extract(${entry},'$.choice.value') WHEN 'clear' THEN ${projectionConstant(field === 'names' ? '{}' : null)} ELSE ${source} END ELSE ${source} END`
  }
  /** Ignore follow-policy overrides when their underlying evidence changed. @param field Known field. @param value Hype value. @returns Applicable override object. */
  const applicable = (field: ProjectedLocationField, value: SQL): SQL =>
    sql`CASE WHEN json_extract(${overrides},${projectionConstant(`$.freshness.${field}.mode`)})='follow' AND json_extract(${overrides},${projectionConstant(`$.freshness.${field}.original`)}) IS NOT ${value} THEN NULL ELSE json_extract(${overrides},${projectionConstant(`$.${field}`)}) END`
  const names = shared('names'),
    choices = applicable('names', names)
  const result = {} as Record<ProjectedLocationField, SQL>
  // Normalize locale keys first so removed source names cannot remain searchable behind an override.
  result.names = effectiveLocationNamesSQL(names, choices)
  for (const field of [
    'location',
    'operatingStatus',
    'buildingStatus',
    'confirmedUnnamed',
  ] as const) {
    const value = shared(field),
      choice = applicable(field, value)
    result[field] =
      field === 'location'
        ? sql`CASE json_extract(${choice},'$.scope') WHEN 'geometry' THEN json_set(${value},'$.geometry',json_extract(${choice},'$.value.geometry')) WHEN 'address' THEN json_set(${value},'$.address',json_extract(${choice},'$.value.address')) ELSE CASE json_extract(${choice},'$.mode') WHEN 'override' THEN json_extract(${choice},'$.value') WHEN 'clear' THEN NULL ELSE ${value} END END`
        : sql`CASE json_extract(${choice},'$.mode') WHEN 'override' THEN json_extract(${choice},'$.value') WHEN 'clear' THEN NULL ELSE ${value} END`
  }
  return { ...result, sharedPosition: shared('location') }
}

/** Read current Hype and scoped Organisation facts for discovery, never for historical acceptance.
 * @param db Database. @param locationId Accessible identity. @param facts Current source facts.
 * @param organisationId Authorized Organisation or null. @returns Effective current facts.
 */
export async function currentLocationFacts(
  db: Database,
  locationId: string,
  facts: LocationFacts,
  organisationId: string | null,
): Promise<LocationFacts> {
  const shared = (await sharedLocationFacts(db, locationId, facts)).facts
  const row = organisationId
    ? await db.get<{ overrides: string }>(
        sql`SELECT overrides FROM organisationLocationHead WHERE locationId=${locationId} AND organisationId=${organisationId}`,
      )
    : null
  const effective = resolveFeatureLocation(
    shared,
    shared.location,
    row ? (JSON.parse(row.overrides) as FeatureLocationOverrides) : {},
  )
  return {
    ...shared,
    ...effective,
    names: Object.fromEntries(
      Object.entries(effective.names).filter(
        (pair): pair is [string, string] => pair[1] !== null,
      ),
    ),
    branch: effective.branch ?? undefined,
    format: effective.format ?? undefined,
    branchId: effective.branchId ?? undefined,
    phoneNumber: effective.phoneNumber ?? [],
    brands: effective.brands ?? [],
    location: effective.location ?? shared.location,
  }
}

/** Match the current source name and structured site names without exposing prior revisions.
 * @param facts Latest visible source revision.
 * @param position Effective address after shared and organisation corrections.
 * @param query Literal establishment search term.
 * @param shared Shared address before organisation-specific corrections.
 * @returns Additional predicates for the establishment picker only.
 */
export function establishmentAliasMatch(
  facts: SQLWrapper,
  position: SQL,
  query: string,
  shared: SQL,
): SQL {
  // Search address components only, excluding arbitrary provider metadata and contacts.
  const site = (position: SQL): SQL => sql`EXISTS (
    SELECT 1 FROM json_tree(${position},'$.address') part
    WHERE part.type='object' AND (
      part.path='$.address.authored.i18n' OR part.path='$.address.canonical.content.i18n'
      OR part.path='$.address.rawSource.data.attributes.i18n')
    AND (instr(lower(json_extract(part.value,'$.buildingName')),lower(${query}))>0
      OR instr(lower(json_extract(part.value,'$.premisesName')),lower(${query}))>0
      OR instr(lower(json_extract(part.value,'$.complexName')),lower(${query}))>0
      OR instr(lower(trim(coalesce(json_extract(part.value,'$.buildingNumberExpression'),json_extract(part.value,'$.buildingNumberFrom'),'') || ' ' || coalesce(json_extract(part.value,'$.streetName'),''))),lower(${query}))>0))`
  return sql`(EXISTS (SELECT 1 FROM json_each(${locationFactsFieldSql(facts, 'names')}) original
    WHERE original.type='text' AND instr(lower(original.value),lower(${query}))>0)
    OR ${site(position)} OR ${site(shared)})`
}
