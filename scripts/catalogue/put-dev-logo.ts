// NODE
import { basename } from 'node:path'
// CLOUDFLARE
import { AwsClient } from 'aws4fetch'
import { hypeConfig } from '../cloud/config'

// Preserve immutable cache metadata, which CF 1.4's object put command cannot set.
const { accountId } = hypeConfig('development', { HYPE_LOCAL_R2: '1' })
const {
  R2_S3_ACCESS_KEY_ID: accessKeyId,
  R2_S3_SECRET_ACCESS_KEY: secretAccessKey,
  CLOUDFLARE_ACCOUNT_ID: account,
} = process.env
if (!accessKeyId || !secretAccessKey || account !== accountId)
  throw new Error('Expected development R2 credentials for the configured account')
const [path, ...extra] = process.argv.slice(2)
if (!path || extra.length || !/^[-a-f0-9]{36}\.png$/.test(basename(path)))
  throw new Error('Expected one catalogue logo')
const client = new AwsClient({
  accessKeyId,
  secretAccessKey,
  service: 's3',
  region: 'auto',
})
const response = await client.fetch(
  `https://${accountId}.r2.cloudflarestorage.com/hype-assets-dev/identity-catalogue/${basename(path)}`,
  {
    method: 'PUT',
    redirect: 'error',
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'If-None-Match': '*',
    },
    body: await Bun.file(path).arrayBuffer(),
  },
)
if (!response.ok)
  throw new Error(`Development logo upload failed (HTTP ${response.status})`)
