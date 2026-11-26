// @vitest-environment node
import { expect, it } from 'vitest'
import {
  listAssessmentSessions,
  listAssessmentRecords,
  assessRecord,
} from '#lib/db/services/fieldAssessment.js'
import { requireResearchSessionAccess } from '#lib/fieldResearch/access.js'
import { lifecycleFixture } from './fixtures/featureLifecycle'

it('restricts assessment to the configured project field and records all three decisions with revision checks', async () => {
  const f = lifecycleFixture()
  const { sqlite, db } = f
  try {
    sqlite.exec(`ALTER TABLE organisation ADD COLUMN capabilities TEXT DEFAULT '{"assessFieldSessions":{}}';
      ALTER TABLE project ADD COLUMN capabilities TEXT DEFAULT '{"assessFieldSessions":true,"assessmentPropertyId":"shortlist"}';
      ALTER TABLE project ADD COLUMN modifiedAt TEXT DEFAULT 'setup';
      ALTER TABLE project ADD COLUMN code TEXT DEFAULT 'signs';
      CREATE TABLE projectRole(projectId TEXT,userId TEXT,role TEXT,capabilities TEXT);
      CREATE TABLE projectI18n(projectId TEXT, locale TEXT, name TEXT);
      CREATE TABLE layerProperty(layerId TEXT,propertyId TEXT);
      CREATE TABLE fieldResearchSession(id TEXT,name TEXT,projectId TEXT,organisationId TEXT,isArchived INTEGER);
      CREATE TABLE fieldResearchRecord(id TEXT,sessionId TEXT,featureId TEXT,archivedAt TEXT,pin TEXT);
      INSERT INTO layerProperty VALUES('layer','shortlist');
      INSERT INTO fieldResearchSession VALUES('session','Test session','project','org',0),
        ('other','Outside session','other-project','org',0);
      INSERT INTO fieldResearchRecord VALUES('record','session','f',NULL,NULL);
      INSERT INTO property(id,scope,key,projectId,type,dataType,component,audience,isTranslatable,isUserContributable,isDefaultEnabled,createdAt,modifiedAt,dateResolution,timeMaxHour,cardinality,presentation)
      VALUES('shortlist','project','shortlisted','project','classifier','boolean','ToggleField','internal',0,0,1,'now','now','day',24,'one','text');
      INSERT INTO projectRole VALUES('project','assessor','member','{}');
      INSERT INTO project(id,organisationId,isArchived) VALUES('other-project','org',0);`)
    const { content: baseline } = await f.initialize(false)
    const ctx = { db, user: { id: 'assessor' }, userRoles: [] }
    const page = () => listAssessmentRecords(ctx, 'session')
    expect(await listAssessmentSessions(ctx)).toEqual([])
    sqlite.exec(`UPDATE projectRole SET capabilities='{"assessFieldSessions":true}'`)
    expect((await listAssessmentSessions(ctx)).map(row => row.id)).toEqual(['session'])
    await expect(requireResearchSessionAccess(ctx, 'session')).rejects.toMatchObject({
      status: 403,
    })
    const initial = await page()
    expect(initial.records[0].decision).toBeNull()
    const input = {
      id: 'record',
      sessionId: 'session',
      bindingVersion: initial.bindingVersion,
      revisionId: initial.records[0].revisionId,
      version: initial.records[0].version,
      decision: true,
    }
    await expect(
      assessRecord(ctx, { ...input, sessionId: 'other' }),
    ).rejects.toMatchObject({ status: 404 })
    for (const decision of [true, false, null]) {
      const current = (await page()).records[0]
      const revisionId = await assessRecord(ctx, {
        ...input,
        revisionId: current.revisionId,
        version: current.version,
        decision,
      })
      expect((await page()).records[0].decision).toBe(decision)
      const snapshot = sqlite
        .prepare(
          'SELECT r.content,c.actorId FROM featureRevision r JOIN revisionChangeSet c ON c.id=r.changeSetId WHERE r.id=?',
        )
        .get(revisionId)
      if (!snapshot) throw new Error('Missing assessment revision')
      expect(snapshot.actorId).toBe('assessor')
      const content = JSON.parse(String(snapshot.content))
      delete content.properties.shortlist
      expect(content).toEqual(baseline)
    }
    await expect(assessRecord(ctx, input)).rejects.toMatchObject({ status: 409 })
    expect(
      sqlite.prepare("SELECT isPublished FROM feature WHERE id='f'").get(),
    ).toMatchObject({ isPublished: 0 })
    sqlite.exec(
      "UPDATE project SET modifiedAt='rebound',capabilities=json_remove(capabilities,'$.assessmentPropertyId') WHERE id='project'",
    )
    expect((await page()).records[0].canAssess).toBe(false)
    expect((await listAssessmentSessions(ctx)).map(row => row.id)).toEqual(['session'])
    await expect(assessRecord(ctx, input)).rejects.toMatchObject({ status: 404 })
    sqlite.exec(`UPDATE projectRole SET capabilities='{}'`)
    await expect(page()).rejects.toMatchObject({ status: 404 })
    await expect(assessRecord(ctx, input)).rejects.toMatchObject({ status: 404 })
  } finally {
    sqlite.close()
  }
})
