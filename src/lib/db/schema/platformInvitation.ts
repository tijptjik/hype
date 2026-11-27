// DRIZZLE
import { sql } from 'drizzle-orm'
import { integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
// DB
import { user } from './user'
import { project } from './project'
import { organisation } from './organisation'
import { hub } from './hub'

/** Private invitation metadata. The claim trigger projects accepted access into ordinary roles. */
export const platformInvitation = sqliteTable(
  'platformInvitation',
  {
    id: text('id').primaryKey(),
    tokenHash: text('tokenHash').notNull().unique(),
    email: text('email').notNull(),
    inviterId: text('inviterId')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    inviterName: text('inviterName').notNull(),
    targetName: text('targetName').notNull(),
    scope: text('scope', {
      enum: ['platform', 'project', 'organisation', 'hub'],
    }).notNull(),
    projectId: text('projectId').references(() => project.id, { onDelete: 'cascade' }),
    organisationId: text('organisationId').references(() => organisation.id, {
      onDelete: 'cascade',
    }),
    hubId: text('hubId').references(() => hub.id, { onDelete: 'cascade' }),
    role: text('role').notNull(),
    capabilities: text('capabilities', { mode: 'json' }).notNull().default({}),
    expiresAt: integer('expiresAt').notNull(),
    messageId: text('messageId'),
    claimedBy: text('claimedBy').references(() => user.id, { onDelete: 'cascade' }),
  },
  t => [
    uniqueIndex('platform_invitation_pending')
      .on(
        t.email,
        t.scope,
        sql`coalesce(${t.projectId},${t.organisationId},${t.hubId},'')`,
      )
      .where(sql`${t.claimedBy} IS NULL`),
  ],
)
