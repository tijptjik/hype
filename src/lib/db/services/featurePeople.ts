// DRIZZLE
import { sql } from 'drizzle-orm'
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'
// SERVICES
import { prepareRevisionCheck } from './revisionBatch'
// TYPES
import type { BatchItem } from 'drizzle-orm/batch'
import type { Database } from '#lib/types.js'
import type { PeopleEdit } from '#lib/people/model.js'

// The migration owns the immutable history table and its currentLineup view.
const lineup = sqliteTable('peopleLineup', {
  projectId: text().notNull(),
  featureId: text().notNull(),
  eventId: text().notNull(),
  edition: text().notNull(),
  role: text().notNull(),
  version: integer().notNull(),
  members: text(),
  actorId: text().notNull(),
})

/** Append appearance revisions within the same guarded D1 batch as the feature.
 * @param db Request database
 * @param featureId Persisted feature identity
 * @param projectId Authorized project
 * @param actorId Authenticated editor
 * @param edits Changed roles, including explicit empty arrays
 * @returns Unexecuted checks and writes. A stale role rolls back the entire save.
 */
export function prepareFeaturePeople(
  db: Database,
  featureId: string,
  projectId: string,
  actorId: string,
  edits?: PeopleEdit[],
): BatchItem<'sqlite'>[] {
  return (edits ?? []).flatMap(edit => {
    const { edition, role, version } = edit
    const members = JSON.stringify(edit.members)
    // Recheck current membership, cardinality and profile availability inside the transaction.
    const valid = sql`EXISTS(SELECT 1 FROM peopleTarget t
 JOIN layerPeopleField l ON l.projectId=t.projectId AND l.layerId=t.layerId
 JOIN peopleField p ON p.projectId=l.projectId AND p.role=l.role
 LEFT JOIN currentLineup a ON a.projectId=t.projectId AND a.edition=t.edition AND a.featureId=t.featureId AND a.eventId='' AND a.role=p.role
 WHERE t.projectId=${projectId} AND t.featureId=${featureId} AND t.eventId='' AND t.edition=${edition}
 AND p.role=${role} AND coalesce(a.version,0)=${version} AND (p.multiple OR ${edit.members.length}<=1)
 AND NOT EXISTS(SELECT 1 FROM json_each(${members}) j WHERE NOT EXISTS(
 SELECT 1 FROM person WHERE (projectId=t.projectId OR json_extract(profile,'$.published')=1) AND id=json_extract(j.value,'$.personId'))
 AND NOT (json_extract(j.value,'$.personId') IS NULL AND EXISTS(
 SELECT 1 FROM json_each(a.members) old WHERE json_extract(old.value,'$.personId') IS NULL))))`
    return [
      prepareRevisionCheck(db, valid),
      db.insert(lineup).values({
        projectId,
        featureId,
        edition,
        eventId: '',
        role,
        version: version + 1,
        members,
        actorId,
      }),
    ]
  })
}
