// BUN
import { expect, it, spyOn } from 'bun:test'
// NODE
import { mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
// CLOUDFLARE
import { d1Target } from './d1'
import { exportDatabase, importDatabase } from './d1-files'

it('confines D1 credentials to the API and verifies uploads before ingest', async () => {
  const root = mkdtempSync(join(tmpdir(), 'hype-transfer-'))
  const target = d1Target('preview')
  const path = join(root, 'backup.sql')
  const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account } = process.env
  const actions: string[] = []
  let mismatch = true
  const http: { fetch: (url: string, init?: RequestInit) => Promise<Response> } =
    globalThis
  const request = spyOn(http, 'fetch').mockImplementation(async (url, init) => {
    const headers = new Headers(init?.headers)
    if (String(url).startsWith('https://transfer.invalid/')) {
      expect(headers.has('Authorization')).toBe(false)
      return new Response('abc', {
        headers: { etag: mismatch ? 'bad' : '"900150983cd24fb0d6963f7d28e17f72"' },
      })
    }
    expect(String(url)).toStartWith(
      `https://api.cloudflare.com/client/v4/accounts/${target.accountId}/d1/database/${target.id}/`,
    )
    expect(headers.get('Authorization')).toBe('Bearer test-only')
    const body = JSON.parse(String(init?.body))
    actions.push(body.action ?? 'export')
    if (body.action === 'ingest')
      return Response.json({
        success: true,
        result: { success: true, status: 'active', at_bookmark: 'next' },
      })
    if (body.action === 'poll') expect(body.current_bookmark).toBe('next')
    if (!body.action)
      expect(body.dump_options).toEqual({
        tables: ['feature'],
        no_schema: true,
        no_data: false,
      })
    return Response.json({
      success: true,
      result:
        body.action === 'init'
          ? { upload_url: 'https://transfer.invalid/put', filename: 'backup' }
          : {
              success: true,
              status: 'complete',
              result: { signed_url: 'https://transfer.invalid/get' },
            },
    })
  })
  try {
    process.env.CLOUDFLARE_API_TOKEN = 'test-only'
    process.env.CLOUDFLARE_ACCOUNT_ID = target.accountId
    await exportDatabase(target, path, ['feature'], true)
    expect(statSync(path).mode & 0o777).toBe(0o600)
    expect(await Bun.file(path).text()).toBe('abc')
    await expect(importDatabase(target, path)).rejects.toThrow('integrity')
    mismatch = false
    await importDatabase(target, path)
    expect(actions).toEqual(['export', 'init', 'init', 'ingest', 'poll'])
  } finally {
    request.mockRestore()
    if (token === undefined) delete process.env.CLOUDFLARE_API_TOKEN
    else process.env.CLOUDFLARE_API_TOKEN = token
    if (account === undefined) delete process.env.CLOUDFLARE_ACCOUNT_ID
    else process.env.CLOUDFLARE_ACCOUNT_ID = account
    rmSync(root, { recursive: true, force: true })
  }
})
