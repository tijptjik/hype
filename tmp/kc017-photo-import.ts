import { readFile, writeFile, appendFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { AwsClient } from 'aws4fetch'
import { drizzle } from 'drizzle-orm/d1'
import { sql } from 'drizzle-orm'
import { readCurrentFeatureRevision } from '../src/lib/db/services/featureLifecycle'
import { saveDirectFeatureUpload } from '../src/lib/db/services/featureLifecycleUpload'

const directory = '/home/io/downloads/kc017-photo-upload'
const mode = process.argv[2] ?? 'inspect'
if (!['inspect', 'apply', 'verify'].includes(mode)) throw new Error('Invalid mode')
const plan = JSON.parse(await readFile(`${directory}/plan.json`, 'utf8'))
const sessionId = '5e856112-1f64-457a-8c64-3170e874688b'
const env: Record<string, string> = {}
for (const filename of ['.dev.vars', '.env.drizzle.prod.local']) {
  for (const line of (await readFile(filename, 'utf8')).split('\n')) {
    const match = line.match(/^([A-Z_0-9]+)=(.*)$/)
    if (match) env[match[1]] = match[2].trim().replace(/^['"]|['"]$/g, '')
  }
}
if (env.CLOUDFLARE_DATABASE_ID !== '7786af0e-3782-47f8-b70d-de645ba836ad')
  throw new Error('Wrong database')
const actorId = env.SUPERADMIN_USERID
if (actorId !== 'qJpgD5f5wBMvvvLFbUOPnFfSpRiUXdaM')
  throw new Error('Configured upload attribution changed')
const endpoint = `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/d1/database/${env.CLOUDFLARE_DATABASE_ID}`
type Query = { sql: string; params: unknown[] }
function sqlLiteral(value: unknown): string {
  if (value === null) return 'NULL'
  if (typeof value === 'string') return "'" + value.replaceAll("'", "''") + "'"
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value === 'boolean') return value ? '1' : '0'
  throw new Error('Unsupported batch parameter')
}
function expandQuery(query: Query): string {
  let index = 0
  const expanded = query.sql.replace(
    /'(?:''|[^'])*'|"(?:""|[^"])*"|`[^`]*`|\[[^\]]*\]|--[^\n]*|\/\*[\s\S]*?\*\/|\?/g,
    token => (token === '?' ? sqlLiteral(query.params[index++]) : token),
  )
  if (index !== query.params.length) throw new Error('Batch parameter count mismatch')
  return expanded
}
async function request(queries: Query | Query[], raw = false) {
  // The REST API accepts one object with semicolon-separated statements per atomic batch.
  const body = Array.isArray(queries)
    ? { sql: queries.map(expandQuery).join(';\n'), params: [] }
    : queries
  const response = await fetch(`${endpoint}/${raw ? 'raw' : 'query'}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.CLOUDFLARE_D1_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120000),
  })
  const data = (await response.json()) as any
  if (!response.ok || !data.success || data.result.some((r: any) => !r.success))
    throw new Error(JSON.stringify(data.errors ?? data.result))
  return data.result
}
function prepare(statement: string, params: unknown[] = []): any {
  const query = { sql: statement, params }
  return {
    query,
    bind: (...values: unknown[]) => prepare(statement, values),
    all: async () => (await request(query))[0],
    raw: async () => (await request(query, true))[0].results.rows,
    first: async () => (await request(query))[0].results[0] ?? null,
    run: async () => {
      throw new Error('Writes must use an atomic batch')
    },
  }
}
let dryBatch: Query[] | undefined
const db = drizzle({
  prepare,
  batch: async (statements: any[]) => {
    const queries = statements.map(s => s.query)
    if (mode !== 'apply') {
      dryBatch = queries
      return queries.map(() => ({ success: true, results: [], meta: { changes: 1 } }))
    }
    await appendFile(
      `${directory}/transactions.jsonl`,
      JSON.stringify({ at: new Date().toISOString(), queries }) + '\n',
    )
    return request(queries)
  },
} as any) as any
const s3 = new AwsClient({
  accessKeyId: env.R2_S3_ACCESS_KEY_ID,
  secretAccessKey: env.R2_S3_SECRET_ACCESS_KEY,
  service: 's3',
  region: 'auto',
})
const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex')
const snapshots: any[] = []
for (const record of plan) {
  const guard = sql`EXISTS(SELECT 1 FROM fieldResearchRecord r JOIN fieldResearchSession s ON s.id=r.sessionId JOIN feature f ON f.id=r.featureId WHERE r.id=${record.id} AND r.featureId=${record.featureId} AND r.captureTitle=${record.captureTitle} AND s.id=${sessionId} AND s.name='URA/KC-017' AND s.isArchived=0 AND s.status='uploading' AND r.archivedAt IS NULL AND f.isArchived=0 AND f.organisationId=s.organisationId AND f.projectId=s.projectId)`
  const before = await readCurrentFeatureRevision(db, {
    featureId: record.featureId,
    guard,
  })
  if (!before || before.retired) throw new Error(`Unavailable record ${record.number}`)
  snapshots.push({ number: record.number, ...before })
  const beforeCount = before.content.gallery.order.length
  console.log(
    `Record ${record.number}: ${beforeCount} existing photos, ${record.files.length} selected`,
  )
  if (mode === 'verify') continue
  for (const photo of mode === 'inspect' ? record.files.slice(0, 1) : record.files) {
    const bytes = new Uint8Array(await readFile(photo.path))
    if (hash(bytes) !== photo.sha256 || bytes.length !== photo.bytes)
      throw new Error('Source photo changed')
    const storageKey = `h/features/${record.featureId}/imports/kc017-20261216/${photo.sha256}`
    const url = `https://${env.CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com/hype-assets-raw-prod/${storageKey}`
    const current = await readCurrentFeatureRevision(db, {
      featureId: record.featureId,
      guard,
    })
    if (!current || current.retired) throw new Error('Record changed')
    if (mode === 'apply') {
      const head = await s3.fetch(url, { method: 'HEAD' })
      if (head.status === 404) {
        const uploaded = await s3.fetch(url, {
          method: 'PUT',
          headers: {
            'Content-Type': 'image/jpeg',
            'If-None-Match': '*',
            'x-amz-meta-sha256': photo.sha256,
          },
          body: bytes,
        })
        if (!uploaded.ok && uploaded.status !== 412)
          throw new Error(`Upload failed: ${uploaded.status} ${await uploaded.text()}`)
      } else if (!head.ok) throw new Error(`Object check failed: ${head.status}`)
      const downloaded = await s3.fetch(url)
      if (
        !downloaded.ok ||
        hash(new Uint8Array(await downloaded.arrayBuffer())) !== photo.sha256
      )
        throw new Error('Stored original verification failed')
    }
    const result = await saveDirectFeatureUpload(db, {
      featureId: record.featureId,
      expectedRevisionId: current.revisionId,
      expectedVersion: current.version,
      actorId,
      origin: 'system',
      reason: `User-requested photo import for ${record.captureTitle}: ${photo.filename}`,
      guard,
      storageNamespace: 'production',
      storageKey,
      mediaType: 'image/jpeg',
      bytes: bytes.buffer,
      hash: photo.sha256,
      intent: 'undefined',
      deriveMetadata: () => ({
        version: Date.now(),
        presentationMode: 'contain',
        uploadedAt: new Date().toISOString(),
        originalFilename: photo.filename,
        originalWidth: photo.width,
        originalHeight: photo.height,
      }),
    })
    if (mode === 'inspect') {
      const insertion = dryBatch?.find(query =>
        query.sql.startsWith('insert into "featureRevision"'),
      )
      if (!insertion) throw new Error('Missing prepared Feature revision')
      const proposed = JSON.parse(insertion.params[4] as string)
      const original = structuredClone(current.content)
      delete proposed.gallery
      delete (original as any).gallery
      if (JSON.stringify(proposed) !== JSON.stringify(original))
        throw new Error('Prepared upload changes non-gallery content')
      await writeFile(
        `${directory}/prepared-${record.number}.json`,
        JSON.stringify(dryBatch, null, 2),
      )
    } else {
      await appendFile(
        `${directory}/receipts.jsonl`,
        JSON.stringify({
          number: record.number,
          recordId: record.id,
          featureId: record.featureId,
          filename: photo.filename,
          sha256: photo.sha256,
          storageKey,
          ...result,
        }) + '\n',
      )
      console.log(
        `Attached ${record.number}/${photo.filename}${result.replayed ? ' (existing receipt)' : ''}`,
      )
    }
  }
  if (mode === 'apply') {
    const after = await readCurrentFeatureRevision(db, {
      featureId: record.featureId,
      guard,
    })
    const expectedKeys = record.files.map(
      (p: any) => `h/features/${record.featureId}/imports/kc017-20261216/${p.sha256}`,
    )
    const verified = await db.all(
      sql`SELECT a.storageKey FROM featureRevisionImage p JOIN imageRevision ir ON ir.id=p.imageRevisionId JOIN imageAssetVersion a ON a.id=ir.assetVersionId WHERE p.featureRevisionId=${after!.revisionId} AND a.storageKey IN (SELECT value FROM json_each(${JSON.stringify(expectedKeys)}))`,
    )
    if (new Set(verified.map((r: any) => r.storageKey)).size !== expectedKeys.length)
      throw new Error('Gallery attachment verification failed')
    const prior = structuredClone(before.content),
      next = structuredClone(after!.content)
    delete (prior as any).gallery
    delete (next as any).gallery
    if (JSON.stringify(prior) !== JSON.stringify(next))
      throw new Error('Non-gallery Feature content changed')
    for (const id of before.content.gallery.order) {
      if (
        JSON.stringify(before.content.gallery.entries[id]) !==
        JSON.stringify(after!.content.gallery.entries[id])
      )
        throw new Error('Existing photo changed')
    }
    console.log(
      `Verified record ${record.number}: ${after!.content.gallery.order.length} total photos`,
    )
  }
}
await writeFile(
  `${directory}/${mode}-snapshots.json`,
  JSON.stringify(snapshots, null, 2),
)
console.log(`${mode} completed for ${plan.length} records`)
