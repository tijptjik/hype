// BUN
import { Database } from 'bun:sqlite'
import { expect, it, spyOn } from 'bun:test'
// NODE
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
// SERVICES
import { divisionRoles } from '../../workers/division-refresh/src/roles'
import { drainLocalJobs, pollDivisions } from './division-queue'

it('runs immediately, serializes checks, recovers from rejection and stops', async () => {
  let calls = 0
  let release!: () => void
  const pending = new Promise<void>(resolve => {
    release = resolve
  })
  const warn = spyOn(console, 'warn').mockImplementation(() => {})
  let stop = () => {}
  try {
    const recovered = new Promise<void>(resolve => {
      stop = pollDivisions(async () => {
        calls++
        if (calls === 1) {
          await pending
          throw new Error('transient')
        }
        stop()
        resolve()
      }, 5)
    })
    expect(calls).toBe(1)
    await Bun.sleep(25)
    expect(calls).toBe(1)
    release()
    await recovered
    await Bun.sleep(25)
    expect(calls).toBe(2)
    expect(warn).toHaveBeenCalledTimes(1)
  } finally {
    stop()
    warn.mockRestore()
  }
})

it('only processes due jobs in a local mirror and retries failed geocoding', async () => {
  const root = mkdtempSync(join(tmpdir(), 'hype-division-'))
  const dir = join(root, 'd1/miniflare-D1DatabaseObject')
  mkdirSync(dir, { recursive: true })
  const db = new Database(
    join(
      dir,
      'd3080fe932e72db09a66987b4bc33e3301f57365daef263894a0551146999c8f.sqlite',
    ),
  )
  const requests: string[] = []
  const server = Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    fetch(req) {
      requests.push(new URL(req.url).pathname)
      if (requests.length === 1) return new Response(null, { status: 503 })
      return Response.json({
        jsonapi: { version: '1.1' },
        meta: { release: { apiReleaseSet: 'local' } },
        data: [
          {
            id: 'test',
            type: 'geocoding-results',
            attributes: { status: 'resolved' },
            relationships: { locality: { data: [{ id: 'hood', type: 'divisions' }] } },
          },
        ],
        included: [
          {
            id: 'hood',
            type: 'divisions',
            attributes: {
              level: 5,
              class: 'neighbourhood',
              hierarchies: { full: [] },
              i18n: {},
            },
          },
        ],
      })
    },
  })
  const env = { SAANSEOI_BASE_URL: server.url.origin, VITE_SAANSEOI_API_KEY: 'fixture' }
  const run = () => drainLocalJobs(root, env)
  try {
    db.exec(`
      CREATE TABLE featureDivisionJob(featureId TEXT PRIMARY KEY,generation INTEGER DEFAULT 1,attempts INTEGER DEFAULT 0,retryAt INTEGER DEFAULT 0,lastError TEXT);
      CREATE TABLE divisionRefresh(id INTEGER PRIMARY KEY,lease TEXT,leaseUntil INTEGER,phase TEXT,appliedRelease TEXT,checkedMonth TEXT,lastError TEXT);
      INSERT INTO divisionRefresh VALUES(1,NULL,0,'idle','local','2020-01',NULL);
      CREATE TABLE feature(id TEXT PRIMARY KEY,geometry TEXT,divisionResolution TEXT,${Object.keys(divisionRoles).join(',')});
      INSERT INTO feature(id,geometry) VALUES('test','{"type":"Point","coordinates":[114,22]}');
      CREATE TABLE divisionDefinition(id TEXT PRIMARY KEY,release TEXT,content TEXT);
      CREATE TABLE featureDivisionMembership(featureId TEXT,divisionId TEXT,selected INTEGER);
      CREATE TABLE featureCountRevision(id INTEGER PRIMARY KEY,revision INTEGER);
      INSERT INTO featureCountRevision VALUES(1,0);
    `)
    // No token or even valid URL is needed on the empty path.
    await drainLocalJobs(root, { SAANSEOI_BASE_URL: 'invalid' })
    db.exec("INSERT INTO featureDivisionJob(featureId) VALUES('test')")
    await expect(
      drainLocalJobs(root, { ...env, SAANSEOI_BASE_URL: 'https://api.saanseoi.hk' }),
    ).rejects.toThrow('Local Atlas')
    await run()
    expect(db.query('SELECT attempts FROM featureDivisionJob').get()).toEqual({
      attempts: 1,
    })
    await run()
    expect(requests).toHaveLength(1)
    db.exec('UPDATE featureDivisionJob SET retryAt=0')
    await run()
    expect(requests).toEqual(['/divisions/v0.2/geocode', '/divisions/v0.2/geocode'])
    expect(db.query('SELECT * FROM featureDivisionJob').get()).toBeNull()
    expect(db.query('SELECT neighbourhoodId FROM feature').get()).toEqual({
      neighbourhoodId: 'hood',
    })
    expect(db.query('SELECT checkedMonth,lease FROM divisionRefresh').get()).toEqual({
      checkedMonth: '2020-01',
      lease: null,
    })
  } finally {
    await server.stop(true)
    db.close()
    rmSync(root, { recursive: true, force: true })
  }
})
