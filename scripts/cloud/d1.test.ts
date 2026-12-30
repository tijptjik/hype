// BUN
import { expect, it } from 'bun:test'
// NODE
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
// CLOUDFLARE
import { d1Target } from './d1'

it('pins the selected database, mode and local persistence without ambient overrides', () => {
  const local = d1Target('local')
  expect(local.args).toEqual([
    '6757bbf2-ac2c-4323-b73a-0a48f0c41d62',
    '--mode',
    'development',
    '--local',
    '--persist-to',
    resolve('.wrangler/state'),
  ])
  expect(d1Target('preview').args).toEqual([
    'f6bae0f9-c072-4ef0-9b75-efcc792d40fb',
    '--mode',
    'preview',
  ])
  expect(d1Target('prod').args).toEqual([
    '7786af0e-3782-47f8-b70d-de645ba836ad',
    '--mode',
    'production',
  ])
  expect(() => d1Target('production')).toThrow()
})

it('applies only checked local files, reuses the ledger and blocks a cascading drop', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'hype-cf-test-'))
  try {
    symlinkSync(resolve('node_modules'), join(cwd, 'node_modules'))
    copyFileSync(
      'cloudflare.resources.local.jsonc',
      join(cwd, 'cloudflare.resources.local.jsonc'),
    )
    const migrations = join(cwd, 'migrations')
    mkdirSync(migrations)
    writeFileSync(
      join(migrations, '0001_create.sql'),
      `
      CREATE TABLE parent(id INTEGER PRIMARY KEY);
      CREATE TABLE child(parentId INTEGER REFERENCES parent(id) ON DELETE CASCADE);
    `,
    )
    const run = async (
      args = [resolve('scripts/dev/check-migration-cascades.ts'), 'local'],
    ) => {
      const child = Bun.spawn(['bun', ...args], {
        cwd,
        env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: undefined },
        stdout: 'pipe',
        stderr: 'pipe',
        stdin: 'ignore',
      })
      const [code, stdout, stderr] = await Promise.all([
        child.exited,
        new Response(child.stdout).text(),
        new Response(child.stderr).text(),
      ])
      return { code, stdout, stderr }
    }
    const first = await run()
    expect(first.code, first.stderr).toBe(0)
    expect(first.stdout).toContain('Applied 1')
    const batch = await run([
      '-e',
      `import {batchD1,d1Target} from '${resolve('scripts/cloud/d1.ts')}';console.log(JSON.stringify(await batchD1(d1Target('local'),['INSERT INTO parent VALUES (7)','SELECT id FROM parent'])))`,
    ])
    expect(batch.code, batch.stderr).toBe(0)
    expect(
      JSON.parse(batch.stdout).map((row: { results: unknown[] }) => row.results),
    ).toEqual([[], [{ id: 7 }]])
    copyFileSync('cloudflare.resources.jsonc', join(cwd, 'cloudflare.resources.jsonc'))
    const files = resolve('scripts/cloud/d1-files.ts')
    writeFileSync(join(cwd, 'seed.sql'), 'INSERT INTO parent VALUES (42);')
    const seeded = await run([files, 'import', 'local', 'seed.sql'])
    expect(seeded.code, seeded.stderr).toBe(0)
    const dumped = await run([files, 'export', 'local', 'backup.sql'])
    expect(dumped.code, dumped.stderr).toBe(0)
    expect(await Bun.file(join(cwd, 'backup.sql')).text()).toContain('VALUES(42)')
    expect((await run()).stdout).toContain('No pending')
    writeFileSync(join(migrations, '0002_drop.sql'), 'DROP TABLE parent;')
    const blocked = await run()
    expect(blocked.code).not.toBe(0)
    expect(blocked.stderr).toContain('Cascade preflight failed')
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
}, 90000)
