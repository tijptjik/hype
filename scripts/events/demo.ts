// NODE
import { realpathSync } from 'node:fs'
// DB
import { openLocal } from '../cloud/local'
import { revisions } from '../../src/lib/db/services/event'
// DOMAIN
import { literatureNight } from '../../src/lib/events/literatureNight'
// TYPES
import type { D1Database } from '@cloudflare/workers-types'

// Demo writes are restricted to a temporary persona copy, never the shared mirror.
const state = realpathSync(process.argv[2])
if (!/^\/tmp\/hype-event-[\w-]+\/v3$/.test(state))
  throw new Error('Supply a temporary Event persona directory')
const local = await openLocal<{ DB: D1Database }>({ state })
try {
  const db = local.env.DB
  const project = await db
    .prepare("SELECT id FROM project WHERE code='eln'")
    .first<{ id: string }>()
  if (!project) throw new Error('ELN project missing')
  const venues = process.argv[3]
    ? JSON.parse(await Bun.file(process.argv[3]).text())
    : {}
  const changes = literatureNight(venues).map(({ id, content }) => ({
    kind: 'event' as const,
    resourceId: id,
    previousRevisionId: null,
    content: { ...content, source: null },
  }))
  await db.batch(
    revisions(db, project.id, 'eln-demo', 'Illustrative ELN programme', changes)
      .statements,
  )
  console.info('/events/' + project.id + '?date=2027-02-20')
} finally {
  await local.dispose()
}
