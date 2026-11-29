// NODE
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs'
// DOMAIN
import { openSqliteDomain } from '../locations/lib/sqlite-domain'
import { updateLocalLocationAddress } from '../../src/lib/db/services/locationLocal'
import { updateCanonicalLocationDraft } from '../../src/lib/db/services/locationCanonicalDraft'
import { readLocationFacts } from '../../src/lib/locations/factsSnapshot'
import { completeBuildingPartNames } from '../../src/lib/indoor/buildingPartVocabulary'

/** Fill missing fixed translations on editable local building-part drafts.
 * @returns Nothing. Reports changed drafts and missing translations by script.
 * @remarks Preview by default. Apply under a single locked transaction with a backup.
 */
async function main(): Promise<void> {
  const [file, flag] = process.argv.slice(2)
  const path = realpathSync(file)
  if (
    !path.startsWith(realpathSync('.wrangler/state/v3/d1') + '/') ||
    (flag && flag !== '--apply')
  )
    throw new Error('Expected local D1 database and optional --apply')
  const domain = openSqliteDomain(path)
  const counts = { drafts: 0, traditional: 0, simplified: 0 }
  try {
    domain.sqlite.exec('BEGIN IMMEDIATE')
    const rows = domain.sqlite
      .query(`SELECT l.id,l.ownerOrganisationId owner,r.id revisionId,r.contentHash,r.facts
      FROM location l LEFT JOIN locationCanonicalDraft d ON d.locationId=l.id
      JOIN locationRevisionContent r ON r.locationId=l.id
      WHERE l.matchingType='building_part' AND l.state='unresolved' AND l.ssId IS NULL
      AND (d.locationId IS NOT NULL OR (l.ownerOrganisationId IS NOT NULL
        AND NOT EXISTS(SELECT 1 FROM organisationLocationHead o WHERE o.locationId=l.id)
        AND NOT EXISTS(SELECT 1 FROM locationSharedHead s WHERE s.locationId=l.id)))
      AND r.origin='local'
      AND r.version=(SELECT max(version) FROM locationRevision WHERE locationId=l.id)`)
      .all() as {
      id: string
      owner: string | null
      revisionId: string
      contentHash: string
      facts: string
    }[]
    if (flag) {
      mkdirSync('.local/places', { recursive: true })
      const backup = `.local/places/before-part-translations-${Date.now()}.sqlite`
      writeFileSync(backup, domain.sqlite.serialize(), { flag: 'wx' })
      console.log({ backup })
    }
    for (const row of rows) {
      const facts = readLocationFacts(row.facts)
      const names = completeBuildingPartNames(facts.names)
      const added = Object.keys(names).filter(key => names[key] !== facts.names[key])
      if (!added.length) continue
      counts.drafts++
      for (const key of added) {
        if (key.toLowerCase() === 'zh-hant') counts.traditional++
        else counts.simplified++
      }
      if (!flag) continue
      const updated = row.owner
        ? await updateLocalLocationAddress(domain.db, {
            locationId: row.id,
            organisationId: row.owner,
            expectedRevisionId: row.revisionId,
            actorId: 'hype-local-agent-admin',
            names,
            expectedKind: 'building_part',
          })
        : await updateCanonicalLocationDraft(domain.db, {
            locationId: row.id,
            sourceRevisionId: row.revisionId,
            expectedDraftVersion: row.contentHash,
            facts: { ...facts, names },
          })
      if (!updated) throw new Error('Draft changed: ' + row.id)
    }
    domain.sqlite.exec(flag ? 'COMMIT' : 'ROLLBACK')
    console.log(counts)
  } catch (error) {
    domain.sqlite.exec('ROLLBACK')
    throw error
  } finally {
    domain.close()
  }
}
await main()
