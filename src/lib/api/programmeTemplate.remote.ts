// SVELTE
import { error } from '@sveltejs/kit'
// VALIDATION
import { z } from 'zod'
// API
import { guardedCommand, guardedQuery } from './server/guarded'
import {
  canAccessAdminPanel,
  authorizeProjectUpdateForSubmission,
  authorizeProjectReadForProbe,
} from './services/authz'
// DB
import { probeProjectQuery } from '../db/services/project'
// SITE
import { siteTemplate } from '../server/eventSite/template'
// TYPES
import type { GuardedBaseContext } from './guarded.types'

// TOC • permission and current revision • manager read • compare-and-swap edit
const identity = z.strictObject({
  id: z.string().min(1).max(100),
  meta: z.object({ isAdminRequest: z.literal(true) }),
})

/** Check management rights on the programme's actual project.
 * @param ctx Guarded request
 * @param id Programme identity
 * @returns Current template and revision for managers only
 */
async function managed(ctx: GuardedBaseContext, id: string) {
  const { user, userRoles } = ctx
  if (
    user.isAnonymous ||
    !ctx.isAdminRequest ||
    !canAccessAdminPanel({ superAdmin: user.superAdmin, userRoles })
  )
    return null
  const db = ctx.event.locals.platform?.env.DB
  if (!db) error(503, 'Database unavailable')
  const row = await db
    .prepare(
      "SELECT projectId,revisionId,json_extract(content,'$.micrositeTemplate') choice FROM event WHERE id=? AND type='programme' AND parentId IS NULL AND projectId!='hypeIndex001'",
    )
    .bind(id)
    .first<{ projectId: string; revisionId: string; choice: string | null }>()
  if (!row) return null
  const probe = await probeProjectQuery(ctx.db, { ref: row.projectId, refKey: 'id' })
  if (
    !probe ||
    probe.isArchived ||
    !authorizeProjectReadForProbe({ user, userRoles, probe }).allowed ||
    !authorizeProjectUpdateForSubmission({
      user,
      userRoles,
      resource: probe,
      submittedData: { settings: true },
    }).allowed
  )
    return null
  return { db, row }
}

/** Read a manager's editable template.
 * @param input Programme and admin metadata
 * @returns Current setting or null when unavailable
 */
export const programmeTemplate = guardedQuery(identity, async ({ id }, ctx) => {
  const result = await managed(ctx, id)
  if (!result) return null
  const { row } = result
  return {
    revisionId: row.revisionId,
    choice: siteTemplate(row.projectId, id, row.choice),
  }
})

/** Append a normal revision preserving every other field and all child sessions.
 * @param input Programme, expected revision and selected template
 * @returns New revision ID
 */
export const saveProgrammeTemplate = guardedCommand(
  identity.extend({
    revisionId: z.string().min(1),
    choice: z.enum(['general', 'books']),
  }),
  async ({ id, revisionId, choice }, ctx) => {
    const result = await managed(ctx, id)
    if (!result) error(403, 'Programme management required')
    const { db, row } = result
    if (row.revisionId !== revisionId) error(409, 'Programme changed')
    const next = crypto.randomUUID()
    const change = crypto.randomUUID()
    // A missing expected snapshot produces NULL content, aborting both statements atomically.
    await db.batch([
      db
        .prepare(
          "INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt) VALUES(?,?,'user','Change programme microsite template',strftime('%Y-%m-%dT%H:%M:%fZ','now'))",
        )
        .bind(change, ctx.userId),
      db
        .prepare(`INSERT INTO eventRevision(id,projectId,kind,resourceId,previousRevisionId,changeSetId,content)
 VALUES(?1,?2,'event',?3,?4,?5,(SELECT json_set(content,'$.micrositeTemplate',?6) FROM event WHERE projectId=?2 AND id=?3 AND revisionId=?4 AND type='programme'))`)
        .bind(next, row.projectId, id, revisionId, change, choice),
    ])
    return next
  },
)
