// NODE
import { resolve } from 'node:path'
// LOCAL STORAGE
import { openLocal } from '../cloud/local'

// This process receives only approved cover paths from the scoped local importer.
const state = resolve(process.argv[2])
const runtime = await openLocal<{ ASSET_RAW_DEV: R2Bucket }>({ state })
try {
  const bucket = runtime.env.ASSET_RAW_DEV
  for (const { path, digest, mime } of JSON.parse(await Bun.stdin.text())) {
    const bytes = await Bun.file(path).bytes()
    const hash = (data: Uint8Array) =>
      new Bun.CryptoHasher('sha256').update(data).digest('hex')
    if (hash(bytes) !== digest) throw new Error('Cover source changed')
    const key = 'h/cgczhk/eln/local/' + digest
    if (!(await bucket.head(key))) {
      await bucket.put(key, bytes, {
        onlyIf: { etagDoesNotMatch: '*' },
        httpMetadata: { contentType: mime },
      })
    }
    const object = await bucket.get(key)
    if (!object || hash(new Uint8Array(await object.arrayBuffer())) !== digest)
      throw new Error('Local cover verification failed')
  }
} finally {
  await runtime.dispose()
}
