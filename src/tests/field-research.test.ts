// @vitest-environment node
// TESTS
import { afterEach, describe, expect, it, vi } from 'vitest'
// NODE
import { readFileSync } from 'node:fs'
// DRIZZLE
import { createRecorderRecord } from '#lib/db/services/fieldResearchFeature.js'
import { researchConfigurationSchema } from '#lib/fieldResearch/configuration.js'
import { setResearchSessionsArchived } from '#lib/db/services/fieldResearchArchive.js'
// SCHEMA
import { fieldResearchSession } from '#lib/db/schema/fieldResearch.js'
// FIXTURES
import { lifecycleFixture } from './fixtures/featureLifecycle'

import type { Database } from '#lib/types.js'
import { withRemoteMeta } from './remote-function-mock'
const endpointContext = vi.hoisted(() => ({
  db: {} as Database,
  user: { id: 'researcher', superAdmin: true },
  userRoles: [] as { type: 'project'; role: 'maintainer'; projectId: string }[],
}))
vi.mock('#lib/api/server/guarded.js', () => {
  const wrap =
    (type: 'query' | 'command') =>
    (
      schema: { parse: (raw: unknown) => unknown },
      handler: (input: unknown, context: unknown) => unknown,
    ) =>
      withRemoteMeta(
        (raw: unknown) => handler(schema.parse(raw), endpointContext),
        type,
      )
  return { guardedQuery: wrap('query'), guardedCommand: wrap('command') }
})
// The lifecycle fixture includes the real choice definition and option, without project catalogue relations.
vi.mock('#lib/db/services/property.js', () => ({
  listResolvedProjectProperties: async () => [
    {
      id: 'choice',
      type: 'classifier',
      cardinality: 'one',
      values: [{ id: 'option', value: 'Shop' }],
    },
  ],
}))

const stores: ReturnType<typeof lifecycleFixture>[] = []
afterEach(() => {
  vi.useRealTimers()
  endpointContext.user.superAdmin = true
  endpointContext.userRoles = []
  for (const store of stores.splice(0)) store.sqlite.close()
})

/** Build a realistic retained session alongside the accepted Feature revision schema.
 * @param legacyRecords Number of historical receipts to seed before the Feature-link migration.
 * @returns Isolated D1 adapter enforcing the production variable ceiling.
 */
async function fixture(legacyRecords = 0) {
  const f = lifecycleFixture(false, false, 100)
  stores.push(f)
  f.sqlite.exec('DROP TABLE featureOrigin')
  f.sqlite.exec(
    `CREATE TABLE IF NOT EXISTS layerProperty(layerId TEXT,propertyId TEXT,isVisible INTEGER,isUserContributable INTEGER);
     CREATE TABLE IF NOT EXISTS projectProperty(projectId TEXT,propertyId TEXT);
     INSERT INTO projectProperty(projectId,propertyId) VALUES('project','choice');`,
  )
  f.sqlite.exec(readFileSync('migrations/0242_field_research.sql', 'utf8'))
  f.sqlite.exec(
    readFileSync('migrations/0244_field_research_stack_details.sql', 'utf8'),
  )
  f.sqlite.exec(readFileSync('migrations/0246_field_research_archive.sql', 'utf8'))
  f.sqlite.exec(
    readFileSync('migrations/0261_field_research_configuration.sql', 'utf8'),
  )
  f.sqlite.exec(
    `INSERT INTO user(id) VALUES ('researcher'); CREATE TABLE featureIntentPolicy(scopeType TEXT,scopeId TEXT,definition TEXT,namingRules TEXT,version INTEGER);`,
  )
  f.sqlite.exec(readFileSync('migrations/0265_field_research_record.sql', 'utf8'))
  if (legacyRecords) {
    f.sqlite.exec(`INSERT INTO fieldResearchSession(id,name,organisationId,projectId,createdBy,createdAt,updatedAt,status)
      VALUES('legacy','Historical outing','org','project','researcher','now','now','uploading')`)
    const receipt = f.sqlite.prepare(
      "INSERT INTO fieldResearchRecord(id,sessionId) VALUES(?,'legacy')",
    )
    for (let n = 1; n <= legacyRecords; n++) receipt.run(`receipt-${n}`)
  }
  f.sqlite.exec(readFileSync('migrations/0266_field_research_features.sql', 'utf8'))
  f.sqlite.exec('CREATE TABLE IF NOT EXISTS location(id TEXT PRIMARY KEY)')
  f.sqlite.exec(
    readFileSync('migrations/0267_field_research_record_placement.sql', 'utf8'),
  )
  f.sqlite.exec(
    readFileSync('migrations/0276_field_research_record_archive.sql', 'utf8'),
  )
  f.sqlite.exec(
    readFileSync('migrations/0277_field_research_capture_title.sql', 'utf8'),
  )
  f.sqlite.exec(
    readFileSync('migrations/0283_field_research_record_annotation.sql', 'utf8'),
  )
  await f.db.insert(fieldResearchSession).values({
    id: 'session',
    name: 'Internal outing',
    organisationId: 'org',
    projectId: 'project',
    createdBy: 'researcher',
    createdAt: 'now',
    updatedAt: 'now',
    status: 'uploading',
  })
  return f
}

describe('research session archive', () => {
  it('archives and restores large selections without changing progress or captures', async () => {
    const f = await fixture()
    f.sqlite.exec(
      `WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM n WHERE x<120) INSERT INTO fieldResearchSession(id,name,organisationId,projectId,createdBy,createdAt,updatedAt,status) SELECT 'bulk-'||x,'Outing','org','project','researcher','now','now','organising' FROM n`,
    )
    const rows = await f.db.select().from(fieldResearchSession)
    const actor = {
      db: f.db,
      user: { id: 'researcher', superAdmin: true },
      userRoles: [],
    }
    expect(await setResearchSessionsArchived(actor, rows, true)).toBe(true)
    const archived = await f.db.select().from(fieldResearchSession)
    expect(archived).toHaveLength(121)
    expect(
      archived.every(
        row =>
          row.isArchived &&
          row.archivedBy === 'researcher' &&
          row.archivedAt &&
          row.revision === 1,
      ),
    ).toBe(true)
    expect(archived.find(row => row.id === 'session')?.status).toBe('uploading')
    expect(await setResearchSessionsArchived(actor, archived, false)).toBe(true)
    const restored = await f.db.select().from(fieldResearchSession)
    expect(
      restored.every(
        row =>
          !row.isArchived &&
          row.archivedAt === null &&
          row.archivedBy === null &&
          row.revision === 2,
      ),
    ).toBe(true)
  })

  it('rejects stale, missing and unauthorized selections without partial updates', async () => {
    const f = await fixture()
    const actor = {
      db: f.db,
      user: { id: 'researcher', superAdmin: true },
      userRoles: [],
    }
    expect(
      await setResearchSessionsArchived(
        actor,
        [
          { id: 'session', revision: 0 },
          { id: 'missing', revision: 0 },
        ],
        true,
      ),
    ).toBe(false)
    expect(
      await setResearchSessionsArchived(actor, [{ id: 'session', revision: 1 }], true),
    ).toBe(false)
    expect(
      await setResearchSessionsArchived(
        { ...actor, user: { id: 'researcher', superAdmin: false } },
        [{ id: 'session', revision: 0 }],
        true,
      ),
    ).toBe(false)
    const [row] = await f.db.select().from(fieldResearchSession)
    expect(row.isArchived).toBe(false)
    expect(row.revision).toBe(0)
  })
})

it('pages retained records in capture order without dropping unlinked receipts', async () => {
  const f = await fixture(51)
  endpointContext.db = f.db
  const { getResearchRecords } = await import('#lib/api/fieldResearch.remote.js')
  expect(await getResearchRecords({ sessionId: 'session' })).toEqual({
    records: [],
    next: null,
  })
  const input = { sessionId: 'legacy' }
  const first = await getResearchRecords(input)
  expect(first.records).toHaveLength(50)
  expect(first.records[0]).toMatchObject({
    id: 'receipt-51',
    featureId: null,
    title: null,
    recordedAt: null,
  })
  expect(first.next).toEqual(expect.any(Number))
  const last = await getResearchRecords({ ...input, before: first.next ?? undefined })
  expect(last.records.map(record => record.id)).toEqual(['receipt-1'])
  expect(last.next).toBeNull()
  await expect(getResearchRecords({ sessionId: 'missing' })).rejects.toThrow()
})

it('filters and bulk manages receipts within the session and enforces delete authority', async () => {
  const { db, sqlite } = await fixture(125)
  endpointContext.db = db
  const { getResearchRecords, getMatchingResearchRecordIds, updateResearchRecords } =
    await import('#lib/api/fieldResearch.remote.js')
  const input = { sessionId: 'legacy' }
  sqlite.exec(
    "UPDATE fieldResearchRecord SET spatialRealm='exterior' WHERE id='receipt-125'",
  )
  expect(
    await getMatchingResearchRecordIds({
      ...input,
      setting: 'exterior',
      search: 'RECEIPT-12',
    }),
  ).toEqual(['receipt-125'])
  const ids = await getMatchingResearchRecordIds({ ...input, setting: 'unspecified' })
  expect(ids).toHaveLength(124)
  const selection = { ...input, ids, archived: false }
  endpointContext.user.superAdmin = false
  await expect(
    updateResearchRecords({ ...selection, action: 'archive' }),
  ).rejects.toMatchObject({ status: 409 })
  endpointContext.userRoles = [
    { type: 'project', role: 'maintainer', projectId: 'project' },
  ]
  await expect(
    updateResearchRecords({ ...selection, action: 'delete' }),
  ).rejects.toMatchObject({ status: 403 })
  await expect(
    updateResearchRecords({ ...selection, sessionId: 'session', action: 'archive' }),
  ).rejects.toMatchObject({ status: 409 })
  await expect(
    updateResearchRecords({
      ...selection,
      ids: [...ids, 'missing'],
      action: 'archive',
    }),
  ).rejects.toMatchObject({ status: 409 })
  expect((await getResearchRecords(input)).records[0]?.total).toBe(125)
  expect(await updateResearchRecords({ ...selection, action: 'archive' })).toEqual({
    count: 124,
  })
  expect(await getMatchingResearchRecordIds(input)).toEqual(['receipt-125'])
  await expect(getResearchRecords({ ...input, archived: true })).rejects.toMatchObject({
    status: 403,
  })
  endpointContext.user.superAdmin = true
  expect(
    (await getMatchingResearchRecordIds({ ...input, archived: true })).length,
  ).toBe(124)
  await expect(
    updateResearchRecords({ ...selection, action: 'delete' }),
  ).rejects.toMatchObject({ status: 409 })
  expect(
    await updateResearchRecords({ ...selection, archived: true, action: 'restore' }),
  ).toEqual({ count: 124 })
  expect(await updateResearchRecords({ ...selection, action: 'delete' })).toEqual({
    count: 124,
  })
  expect(await getMatchingResearchRecordIds(input)).toEqual(['receipt-125'])
  expect(
    sqlite.prepare('SELECT count(*) n FROM fieldResearchDeletedRecord').get(),
  ).toEqual({ n: 124 })
})

describe('mobile provisional Feature creation', () => {
  it('removes only the selected Recorder gallery pin with contributor and revision checks', async () => {
    const { db, sqlite, initialize } = await fixture()
    const ctx = {
      db,
      user: { id: 'researcher', superAdmin: false },
      userRoles: [{ type: 'project', role: 'maintainer', projectId: 'project' }],
    } as unknown as Parameters<typeof createRecorderRecord>[0]
    const { code, ...config } = researchConfigurationSchema.parse({
      code: 'TEST',
      properties: {},
    })
    sqlite
      .prepare(
        "UPDATE fieldResearchSession SET configuration=?,code=?,layerId='layer',configurationVersion=1",
      )
      .run(JSON.stringify(config), code)
    sqlite.exec(
      "INSERT INTO fieldResearchSessionLayer VALUES('session','layer',1,'{}')",
    )
    await initialize(false)
    sqlite.exec(
      "INSERT INTO fieldResearchRecord(id,sessionId,featureId) VALUES('receipt','session','f')",
    )
    const { readRecorderEditor, deleteRecorderPhoto } = await import(
      '#lib/db/services/recorderEditor.js'
    )
    const record = await readRecorderEditor(ctx, 'receipt')
    const [photo, other] = record.photoRevisions
    const command = {
      id: record.id,
      revisionId: record.revisionId,
      version: record.version,
      photoRevision: photo,
    }
    await expect(
      deleteRecorderPhoto({ ...ctx, userRoles: [] }, command),
    ).rejects.toMatchObject({ status: 404 })
    await expect(
      deleteRecorderPhoto(ctx, { ...command, version: record.version + 1 }),
    ).rejects.toMatchObject({ status: 409 })
    await expect(
      deleteRecorderPhoto(ctx, { ...command, photoRevision: 'absent' }),
    ).rejects.toMatchObject({ status: 404 })
    const updated = await deleteRecorderPhoto(ctx, command)
    expect(updated.photoRevisions).toEqual([other])
    expect(updated.version).toBeGreaterThan(record.version)
    expect(
      sqlite.prepare('SELECT id FROM imageRevision WHERE id=?').get(photo),
    ).toBeTruthy()
    expect((await readRecorderEditor(ctx, 'receipt')).photoRevisions).toEqual([other])
    await expect(deleteRecorderPhoto(ctx, command)).rejects.toMatchObject({
      status: 409,
    })
  })
  it('lets an editor archive, restore and delete a capture while rejecting stale and unauthorized requests', async () => {
    const { sqlite, db } = await fixture()
    const ctx = {
      db,
      user: { id: 'researcher', superAdmin: false },
      userRoles: [{ type: 'project', role: 'maintainer', projectId: 'project' }],
    } as unknown as Parameters<typeof createRecorderRecord>[0]
    const { code, ...config } = researchConfigurationSchema.parse({
      code: 'TEST',
      properties: {},
    })
    sqlite
      .prepare(
        "UPDATE fieldResearchSession SET configuration=?,code=?,layerId='layer',configurationVersion=1",
      )
      .run(JSON.stringify(config), code)
    sqlite.exec(
      "INSERT INTO fieldResearchSessionLayer VALUES('session','layer',1,'{}')",
    )
    await createRecorderRecord(ctx, 'session', 'removable')
    const { readRecorderEditor, manageRecorderRecord, saveRecorderEditor } =
      await import('#lib/db/services/recorderEditor.js')
    const original = await readRecorderEditor(ctx, 'removable')
    const command = {
      id: original.id,
      revisionId: original.revisionId,
      version: original.version,
    }
    await expect(
      manageRecorderRecord({ ...ctx, userRoles: [] }, { ...command, action: 'delete' }),
    ).rejects.toMatchObject({ status: 404 })
    await expect(
      manageRecorderRecord(ctx, {
        ...command,
        version: command.version + 1,
        action: 'delete',
      }),
    ).rejects.toMatchObject({ status: 409 })
    await manageRecorderRecord(ctx, { ...command, action: 'archive' })
    expect(await readRecorderEditor(ctx, original.id)).toMatchObject({
      editable: false,
      manageable: true,
    })
    await expect(saveRecorderEditor(ctx, original)).rejects.toMatchObject({
      status: 404,
    })
    await manageRecorderRecord(ctx, { ...command, action: 'restore' })
    expect((await readRecorderEditor(ctx, original.id)).editable).toBe(true)
    await manageRecorderRecord(ctx, { ...command, action: 'delete' })
    expect(
      sqlite.prepare('SELECT id FROM fieldResearchRecord WHERE id=?').get(original.id),
    ).toBeUndefined()
    expect(
      sqlite
        .prepare('SELECT id FROM fieldResearchDeletedRecord WHERE id=?')
        .get(original.id),
    ).toBeTruthy()
    await expect(readRecorderEditor(ctx, original.id)).rejects.toMatchObject({
      status: 404,
    })
    await expect(
      createRecorderRecord(ctx, 'session', original.id),
    ).rejects.toMatchObject({ status: 409 })
  })
  it('duplicates a renamed capture atomically with its own sequence, revision and timestamp', async () => {
    const { sqlite, db } = await fixture()
    const ctx = { db, user: { id: 'researcher', superAdmin: true }, userRoles: [] }
    const { code, ...config } = researchConfigurationSchema.parse({
      code: 'TEST',
      properties: {},
    })
    sqlite
      .prepare(
        "UPDATE fieldResearchSession SET configuration=?,code=?,layerId='layer',configurationVersion=1",
      )
      .run(JSON.stringify(config), code)
    sqlite.exec(
      "INSERT INTO fieldResearchSessionLayer VALUES('session','layer',1,'{}')",
    )
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-01-01'))
    await createRecorderRecord(ctx, 'session', 'original')
    const { readRecorderEditor, saveRecorderEditor } = await import(
      '#lib/db/services/recorderEditor.js'
    )
    const original = await readRecorderEditor(ctx, 'original')
    const note = {
      id: original.id,
      version: original.version,
      revisionId: original.revisionId,
      modifiedAt: original.modifiedAt,
      status: original.status,
      values: original.values,
      annotationEdit: { previous: '', value: 'Follow up' },
    }
    const annotated = await saveRecorderEditor(ctx, note)
    expect(annotated).toMatchObject({
      revisionId: original.revisionId,
      version: original.version,
      modifiedAt: original.modifiedAt,
      description: original.description,
      annotation: 'Follow up',
    })
    await expect(saveRecorderEditor(ctx, note)).rejects.toMatchObject({ status: 409 })
    const changed = await saveRecorderEditor(ctx, {
      ...original,
      annotationEdit: { previous: 'Follow up', value: 'Survey complete' },
      title: 'Market stall',
      description: 'Blue door',
      status: { ...original.status, isDraft: false },
    })
    vi.setSystemTime(new Date('2026-01-02'))
    const copy = () =>
      createRecorderRecord(
        ctx,
        'session',
        'copy',
        undefined,
        undefined,
        undefined,
        'original',
      )
    await copy()
    await copy()
    const copied = await readRecorderEditor(ctx, 'copy')
    expect(changed.annotation).toBe('Survey complete')
    expect(copied).toMatchObject({
      annotation: '',
      title: changed.title,
      description: changed.description,
      status: changed.status,
      values: changed.values,
      photoRevisions: changed.photoRevisions,
    })
    expect(copied.revisionId).not.toBe(changed.revisionId)
    const rows = sqlite
      .prepare(
        'SELECT r.captureTitle,o.recordedAt FROM fieldResearchRecord r JOIN featureOrigin o ON o.featureId=r.featureId ORDER BY r.rowid',
      )
      .all()
    expect(rows.map(row => row.captureTitle)).toEqual(['TEST-001', 'TEST-002'])
    expect(rows[1].recordedAt).not.toBe(rows[0].recordedAt)
    await expect(
      createRecorderRecord(
        ctx,
        'session',
        'third',
        undefined,
        undefined,
        undefined,
        'absent',
      ),
    ).rejects.toMatchObject({ status: 404 })
    expect(
      sqlite
        .prepare("SELECT recordSequence n FROM fieldResearchSession WHERE id='session'")
        .get()?.n,
    ).toBe(2)
  })
  it('applies session and layer defaults to one unpublished Feature per device request', async () => {
    const { sqlite, db } = await fixture()
    const ctx = { db, user: { id: 'researcher', superAdmin: true }, userRoles: [] }
    const { code, ...config } = researchConfigurationSchema.parse({
      code: 'TEST',
      properties: {},
    })
    sqlite
      .prepare(
        "UPDATE fieldResearchSession SET configuration=?,code=?,layerId='layer',configurationVersion=1",
      )
      .run(JSON.stringify(config), code)
    sqlite.exec(
      `INSERT INTO fieldResearchSessionLayer VALUES('session','layer',1,'{"defaults":{"isIntangible":true}}')`,
    )
    await createRecorderRecord(ctx, 'session', 'capture')
    await createRecorderRecord(ctx, 'session', 'capture')
    const first = sqlite
      .prepare(
        `SELECT f.*,i.title FROM fieldResearchRecord r JOIN feature f ON f.id=r.featureId JOIN featureI18n i ON i.featureId=f.id JOIN featureOrigin o ON o.featureId=f.id AND o.originId=r.sessionId WHERE r.id='capture'`,
      )
      .get()
    expect(first).toMatchObject({
      title: 'TEST-001',
      isDraft: 1,
      isPendingReview: 1,
      isVisitable: 1,
      isIntangible: 1,
      isPublished: 0,
      featureType: 'object',
      layerId: 'layer',
    })
    expect(first?.currentRevisionId).toBeTruthy()
    expect(JSON.parse(String(first?.geometry))).toEqual({
      type: 'GeometryCollection',
      geometries: [],
    })
    sqlite.exec(
      "CREATE TRIGGER fail_receipt BEFORE INSERT ON fieldResearchRecord BEGIN SELECT RAISE(ABORT,'interrupted'); END",
    )
    await expect(createRecorderRecord(ctx, 'session', 'next')).rejects.toThrow()
    expect(
      sqlite
        .prepare("SELECT count(*) n FROM featureOrigin WHERE originId='session'")
        .get()?.n,
    ).toBe(1)
    sqlite.exec('DROP TRIGGER fail_receipt')
    await createRecorderRecord(ctx, 'session', 'next')
    expect(
      sqlite.prepare('SELECT recordSequence FROM fieldResearchSession').get()
        ?.recordSequence,
    ).toBe(2)
    endpointContext.db = db
    const { updateResearchRecords, getResearchRecords, getMatchingResearchRecordIds } =
      await import('#lib/api/fieldResearch.remote.js')
    // Renaming a Feature preserves its capture identifier and both search paths.
    const { readRecorderEditor, saveRecorderEditor } = await import(
      '#lib/db/services/recorderEditor.js'
    )
    const editor = await readRecorderEditor(ctx, 'capture')
    await saveRecorderEditor(ctx, { ...editor, title: 'Market stall', values: {} })
    // Placement-only saves keep the receipt and revision atomic and reject a stale editor.
    const relocation = await readRecorderEditor(ctx, 'capture')
    sqlite.exec(
      "INSERT INTO location(id) VALUES('old-location'); UPDATE fieldResearchRecord SET locationId='old-location',spatialRealm='exterior',pin='{\"realm\":\"exterior\",\"point\":[114,22]}' WHERE id='capture'",
    )
    const cleared = await saveRecorderEditor(ctx, {
      ...relocation,
      values: {},
      placement: { locationId: null, spatialRealm: null, pin: null },
    })
    expect(cleared.modifiedAt).not.toBe(relocation.modifiedAt)
    expect(
      sqlite
        .prepare(
          "SELECT locationId,spatialRealm,pin FROM fieldResearchRecord WHERE id='capture'",
        )
        .get(),
    ).toEqual({ locationId: null, spatialRealm: null, pin: null })
    await expect(
      saveRecorderEditor(ctx, {
        ...relocation,
        values: {},
        placement: { locationId: null, spatialRealm: null, pin: null },
      }),
    ).rejects.toMatchObject({ status: 409 })
    for (const search of ['#001', 'Market stall']) {
      const filters = { sessionId: 'session', search }
      expect(await getMatchingResearchRecordIds(filters)).toEqual(['capture'])
      expect((await getResearchRecords(filters)).records[0]).toMatchObject({
        id: 'capture',
        customTitle: 'Market stall',
        identifierTags: ['#001'],
        address: null,
        thumbnailRevision: null,
      })
    }
    const selection = { sessionId: 'session', ids: ['next'], archived: false }
    const linked = sqlite
      .prepare("SELECT featureId FROM fieldResearchRecord WHERE id='next'")
      .get()
    expect(await updateResearchRecords({ ...selection, action: 'archive' })).toEqual({
      count: 1,
    })
    expect(await createRecorderRecord(ctx, 'session', 'next')).toBe('next')
    expect(
      await updateResearchRecords({ ...selection, archived: true, action: 'delete' }),
    ).toEqual({ count: 1 })
    await expect(createRecorderRecord(ctx, 'session', 'next')).rejects.toMatchObject({
      status: 409,
    })
    expect(
      sqlite
        .prepare('SELECT isArchived FROM feature WHERE id=?')
        .get(String(linked?.featureId)),
    ).toEqual({ isArchived: 0 })
    expect(
      sqlite
        .prepare("SELECT recordSequence FROM fieldResearchSession WHERE id='session'")
        .get()?.recordSequence,
    ).toBe(2)
    sqlite.exec('UPDATE fieldResearchSession SET configurationVersion=0')
    await expect(createRecorderRecord(ctx, 'session', 'old')).rejects.toMatchObject({
      status: 409,
    })
    await expect(
      createRecorderRecord(
        { ...ctx, user: { id: 'other', superAdmin: false } },
        'session',
        'capture',
      ),
    ).rejects.toMatchObject({ status: 403 })
    sqlite.exec("UPDATE fieldResearchSession SET status='completed'")
    await expect(createRecorderRecord(ctx, 'session', 'closed')).rejects.toMatchObject({
      status: 403,
    })
    expect(await createRecorderRecord(ctx, 'session', 'capture')).toBe('capture')
  })
})

it('gates unreadable historical configuration before decoding and previews defaults', async () => {
  const f = await fixture()
  endpointContext.db = f.db
  const api = await import('#lib/api/fieldResearch.remote.js')
  f.sqlite.exec("UPDATE fieldResearchSession SET configuration='{broken',code='OLD'")
  expect(await api.getResearchConfiguration({ sessionId: 'session' })).toMatchObject({
    version: 0,
    settings: null,
  })
  const plan = await api.previewResearchMigration({
    sessionId: 'session',
    revision: 0,
    from: 0,
    to: 1,
  })
  expect(plan.removed).toContain('session.configuration')
  expect(plan.settings.code).toBe('OLD')
  expect(plan.settings.defaults.isDraft).toBe(true)
  f.sqlite.exec('UPDATE fieldResearchSession SET configurationVersion=2')
  expect(await api.getResearchConfiguration({ sessionId: 'session' })).toMatchObject({
    version: 2,
    settings: null,
  })
  await expect(
    api.previewResearchMigration({ sessionId: 'session', revision: 0, from: 2, to: 1 }),
  ).rejects.toMatchObject({ status: 409 })
})

it('retains the original configuration and applies only a reviewed migration', async () => {
  const f = await fixture()
  endpointContext.db = f.db
  const api = await import('#lib/api/fieldResearch.remote.js')
  const raw = JSON.stringify({
    obsoleteFlag: true,
    defaults: { isDraft: false },
    properties: {
      choice: { isVisible: true, isRecordable: true, defaultValue: 'option' },
    },
  })
  f.sqlite
    .prepare(
      "UPDATE fieldResearchSession SET code='SESSION',configuration=?,layerId='layer'",
    )
    .run(raw)
  f.sqlite.exec(
    "INSERT INTO fieldResearchSessionLayer(sessionId,layerId,isDefault) VALUES('session','layer',1)",
  )
  const input = { sessionId: 'session', revision: 0, from: 0, to: 1 as const }
  expect(await api.getResearchConfiguration(input)).toMatchObject({
    version: 0,
    settings: null,
  })
  const plan = await api.previewResearchMigration(input)
  expect(plan.removed).toContain('session.obsoleteFlag')
  expect(plan.defaulted).toContain('session.defaults.isPendingReview')
  await expect(
    api.saveResearchConfiguration({
      ...input,
      schemaVersion: 1,
      settings: plan.settings,
      layers: plan.layers,
    }),
  ).rejects.toMatchObject({ status: 409 })
  await expect(
    api.migrateResearchConfiguration({ ...input, token: 'a'.repeat(64) }),
  ).rejects.toMatchObject({ status: 409 })
  await api.migrateResearchConfiguration({ ...input, token: plan.token })
  await expect(
    api.migrateResearchConfiguration({ ...input, token: plan.token }),
  ).rejects.toMatchObject({ status: 409 })
  expect(
    f.sqlite
      .prepare(
        'SELECT configuration,schemaVersion FROM fieldResearchConfigurationHistory',
      )
      .get(),
  ).toMatchObject({ configuration: raw, schemaVersion: 0 })
  expect(
    await api.getResearchConfiguration({ sessionId: 'session', revision: 1 }),
  ).toMatchObject({
    version: 1,
    settings: { code: 'SESSION', defaults: { isDraft: false } },
  })
  await createRecorderRecord(
    { db: f.db, user: { id: 'researcher', superAdmin: true }, userRoles: [] },
    'session',
    'first',
  )
  const property = f.sqlite
    .prepare(
      "SELECT fp.propertyValueId FROM featureProperty fp JOIN fieldResearchRecord r ON fp.featureId=r.featureId WHERE r.id='first' AND fp.propertyId='choice'",
    )
    .get()
  expect(property?.propertyValueId).toBe('option')
})
