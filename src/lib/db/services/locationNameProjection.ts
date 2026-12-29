import { acceptedLocationOverrideFieldSql } from './locationFactsSql'
// DRIZZLE
import { sql } from 'drizzle-orm'
// SNAPSHOT CONTRACT
import {
  acceptedLocationFactsFieldSql,
  locationFactsFieldSql,
} from './locationFactsSql'
// TYPES
import type { SQL } from 'drizzle-orm'

/** Project the accepted venue names independently of a Feature's own title.
 * @param includeShared False only for pre-migration retained fixtures.
 * @returns Localized names as JSON text, or null when no readable association exists.
 * @remarks Use only on authorized root Feature reads. Accepted Organisation corrections
 * apply per locale; clears remove that locale. Latest revisions and independent Feature
 * titles never replace the accepted venue. Draft and private-owner guards match brands.
 */
export function featureLocationNamesSQL(includeShared = true): SQL<string | null> {
  // Merge only explicit corrections; JSON merge-patch removes cleared locale keys.
  const names = includeShared
    ? acceptedLocationFactsFieldSql('names')
    : locationFactsFieldSql(sql.raw('pr.facts'), 'names')
  return sql<
    string | null
  >`(SELECT ${effectiveLocationNamesSQL(names, acceptedLocationOverrideFieldSql('names', includeShared))}
    FROM featureLocation fp JOIN location p ON p.id=fp.locationId
    JOIN locationRevisionContent pr ON pr.id=fp.factsRevisionId AND pr.locationId=fp.locationId
    WHERE fp.featureId="feature"."id" AND "feature"."isDraft"=0
      AND (json_type(pr.facts,'$.schemaVersion') IS NULL OR json_extract(pr.facts,'$.schemaVersion')=1)
      AND (p.state!='manual' OR p.ownerOrganisationId=(SELECT organisationId FROM project WHERE id="feature"."projectId")))`
}

/** Identify establishment names using the same accepted facts as the name projection.
 * @returns Accepted kind on authorized Feature reads.
 */
export function acceptedLocationKindSQL(): SQL<string | null> {
  return sql<
    string | null
  >`(SELECT json_extract(pr.facts,'$.kind') FROM featureLocation fp JOIN locationRevisionContent pr ON pr.id=fp.factsRevisionId AND pr.locationId=fp.locationId JOIN location p ON p.id=fp.locationId WHERE fp.featureId="feature"."id" AND "feature"."isDraft"=0 AND (p.state!='manual' OR p.ownerOrganisationId=(SELECT organisationId FROM project WHERE id="feature"."projectId")))`
}

/** Merge accepted names with per-language choices on storage keys before search or display.
 * @param names Source translations, including legacy spellings.
 * @param choices Scoped per-locale corrections.
 * @returns JSON map without suppressed or duplicate Chinese aliases.
 * @remarks The explicit storage adapter uses lowercase Chinese tags. Canonical keys win ties.
 */
export function effectiveLocationNamesSQL(names: SQL, choices: SQL): SQL {
  // Normalize both layers before applying explicit overrides and clears.
  const tag = sql`CASE lower(key) WHEN 'zh-hant' THEN 'zh-hant' WHEN 'zhhant' THEN 'zh-hant' WHEN 'zh-hans' THEN 'zh-hans' WHEN 'zhhans' THEN 'zh-hans' ELSE key END`
  const preferred = sql`max(key IN ('zh-Hant','zh-Hans'))`
  return sql`json_patch(
 (SELECT json_group_object(locale,value) FROM
 (SELECT ${tag} locale,value,${preferred} FROM json_each(${names}) GROUP BY 1)),
 (SELECT json_group_object(locale,CASE json_extract(value,'$.mode') WHEN 'override' THEN json_extract(value,'$.value') ELSE NULL END)
 FROM (SELECT ${tag} locale,value,${preferred} FROM json_each(${choices}) GROUP BY 1)
 WHERE json_extract(value,'$.mode') IN ('override','clear')))`
}
